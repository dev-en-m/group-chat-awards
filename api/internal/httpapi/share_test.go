package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
)

type fakeShares struct {
	created map[string][]string
	revoked []string
	public  map[string]store.SharedReport
}

func (f *fakeShares) Create(ctx context.Context, userID, reportID, code string, hidden []string, expires int64) error {
	f.created[code] = hidden
	return nil
}
func (f *fakeShares) Revoke(ctx context.Context, userID, reportID string) error {
	f.revoked = append(f.revoked, reportID)
	return nil
}
func (f *fakeShares) Public(ctx context.Context, code string) (store.SharedReport, error) {
	r, ok := f.public[code]
	if !ok {
		return store.SharedReport{}, store.ErrNotFound
	}
	return r, nil
}

const sharedStats = `{"members":["Member A","Member B"],"awards":{
 "topTalker":{"ok":true,"value":{"ranking":[{"name":"Member A","value":5}]}},
 "nightOwl":{"ok":true,"value":{"name":"Member B","count":3}}}}`
const sharedResult = `{"promptVersion":"v","speeches":{"topTalker":"A talks","nightOwl":"B sleeps"},
 "moments":[{"candidateId":1,"title":"one","caption":"c1"},{"candidateId":2,"title":"two","caption":"c2"}],"personality":"p"}`

type shareEnv struct {
	h      http.Handler
	s      *auth.Sessions
	shares *fakeShares
	gen    *fakeGen
}

func newShareEnv() shareEnv {
	s := auth.NewSessions("test-secret-that-is-long-enough-32b")
	sh := &fakeShares{created: map[string][]string{}, public: map[string]store.SharedReport{}}
	g := &fakeGen{rows: map[string]store.ForGenerate{}, saved: map[string]string{}}
	h := NewRouter(Deps{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Reports: &fakeReports{byID: map[string]owned{}}, Sessions: s,
		Shares: sh, Generations: g, FrontendOrigin: "https://awards.example", PublicAPIURL: "https://api.awards.example"})
	return shareEnv{h, s, sh, g}
}

func TestCreateShareLink(t *testing.T) {
	e := newShareEnv()
	e.gen.rows["u1/r1"] = store.ForGenerate{Status: "generated"}
	rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/share", `{"hiddenCards":["nightOwl","moment-2"]}`)
	if rec.Code != 200 {
		t.Fatalf("status %d, body %s", rec.Code, rec.Body)
	}
	var out struct {
		Code      string `json:"code"`
		ExpiresAt int64  `json:"expiresAt"`
	}
	json.Unmarshal(rec.Body.Bytes(), &out)
	if len(out.Code) < 20 || out.ExpiresAt < time.Now().Add(29*24*time.Hour).Unix() {
		t.Fatalf("out = %+v", out)
	}
	if got := e.shares.created[out.Code]; strings.Join(got, ",") != "nightOwl,moment-2" {
		t.Fatalf("hidden = %v", got)
	}
}

func TestCreateShareRefusals(t *testing.T) {
	e := newShareEnv()
	e.gen.rows["u1/paid"] = store.ForGenerate{Status: "paid"}
	e.gen.rows["u1/ok"] = store.ForGenerate{Status: "generated"}
	for name, c := range map[string]struct {
		user, id, body string
		want           int
	}{
		"other user":    {"u2", "ok", `{}`, 404},
		"missing":       {"u1", "nope", `{}`, 404},
		"no speeches":   {"u1", "paid", `{}`, 409},
		"bad body":      {"u1", "ok", `{"hiddenCards":`, 400},
		"too many hide": {"u1", "ok", `{"hiddenCards":["` + strings.Repeat("a", 100) + `"]}`, 400},
	} {
		if rec := call(e.h, e.s, c.user, "POST", "/v1/reports/"+c.id+"/share", c.body); rec.Code != c.want {
			t.Errorf("%s: status %d; want %d", name, rec.Code, c.want)
		}
	}
	if len(e.shares.created) != 0 {
		t.Fatal("a refused request must not create a link")
	}
}

func TestRevokeShareLink(t *testing.T) {
	e := newShareEnv()
	if rec := call(e.h, e.s, "u1", "DELETE", "/v1/reports/r1/share", ""); rec.Code != http.StatusNoContent || len(e.shares.revoked) != 1 {
		t.Fatalf("status %d, revoked %v", rec.Code, e.shares.revoked)
	}
}

func publicGet(e shareEnv, code string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, httptest.NewRequest("GET", "/s/"+code, nil))
	return rec
}

func TestPublicShareHidesWhatTheOwnerHid(t *testing.T) {
	e := newShareEnv()
	e.shares.public["abc"] = store.SharedReport{Stats: []byte(sharedStats), Result: []byte(sharedResult), Hidden: []string{"nightOwl", "moment-2"}}
	rec := publicGet(e, "abc")
	if rec.Code != 200 {
		t.Fatalf("status %d, body %s", rec.Code, rec.Body)
	}
	body := rec.Body.String()
	for _, secret := range []string{"B sleeps", "two", "c2", `"count":3`} {
		if strings.Contains(body, secret) {
			t.Errorf("body holds hidden content %q: %s", secret, body)
		}
	}
	for _, shown := range []string{"A talks", "c1", "Member A"} {
		if !strings.Contains(body, shown) {
			t.Errorf("body is missing %q: %s", shown, body)
		}
	}
	if !strings.Contains(body, `"nightOwl":{"ok":false`) {
		t.Errorf("a hidden award must become a skipped award: %s", body)
	}
}

func TestPublicShareNeedsNoSignInAndAnswers404ForUnknownLinks(t *testing.T) {
	e := newShareEnv()
	e.shares.public["abc"] = store.SharedReport{Stats: []byte(sharedStats), Result: []byte(sharedResult)}
	if rec := publicGet(e, "abc"); rec.Code != 200 {
		t.Fatalf("no cookie: status %d; want 200", rec.Code)
	}
	if rec := publicGet(e, "gone"); rec.Code != 404 {
		t.Fatalf("unknown: status %d; want 404", rec.Code)
	}
	e.shares.public["bad"] = store.SharedReport{Stats: []byte("nope"), Result: []byte("nope")}
	if rec := publicGet(e, "bad"); rec.Code != 500 {
		t.Fatalf("broken data: status %d; want 500", rec.Code)
	}
}
