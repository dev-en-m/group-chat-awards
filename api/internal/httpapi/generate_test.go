package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"testing"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
)

type fakeGen struct {
	rows    map[string]store.ForGenerate
	today   int
	saved   map[string]string
	saveOK  bool
	loadErr error
}

func (f *fakeGen) Load(ctx context.Context, userID, id string) (store.ForGenerate, error) {
	if f.loadErr != nil {
		return store.ForGenerate{}, f.loadErr
	}
	r, ok := f.rows[userID+"/"+id]
	if !ok {
		return store.ForGenerate{}, store.ErrNotFound
	}
	return r, nil
}
func (f *fakeGen) CountToday(ctx context.Context, userID string) (int, error) { return f.today, nil }
func (f *fakeGen) Save(ctx context.Context, userID, id string, result []byte, version, model string) (bool, error) {
	f.saved[id] = string(result)
	return f.saveOK, nil
}

type fakeModel struct{ calls int }

func (f *fakeModel) Generate(ctx context.Context, in generate.Input) (generate.Output, []string) {
	f.calls++
	return generate.Output{PromptVersion: "test", Speeches: map[string]string{"topTalker": "model speech"}, Moments: []generate.Moment{}, Personality: "p"}, []string{"speech:nightOwl"}
}

type genEnv struct {
	h     http.Handler
	s     *auth.Sessions
	gen   *fakeGen
	model *fakeModel
	rep   *fakeReports
}

const genStats = `{"members":["Member A","Member B"],"awards":{"topTalker":{"ok":true,"value":{"ranking":[{"name":"Member A","value":5}],"share":0.5}}}}`
const genCands = `[{"id":1,"author":"Member A","time":1,"text":"hello"}]`

func newGenEnv() genEnv {
	s := auth.NewSessions("test-secret-that-is-long-enough-32b")
	g := &fakeGen{rows: map[string]store.ForGenerate{}, saved: map[string]string{}, saveOK: true}
	m := &fakeModel{}
	rep := &fakeReports{byID: map[string]owned{}}
	h := NewRouter(Deps{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Reports: rep, Sessions: s, Generations: g, Generator: m,
		FrontendOrigin: "https://awards.example", PublicAPIURL: "https://api.awards.example"})
	return genEnv{h, s, g, m, rep}
}

func (e genEnv) row(id, status string, sample bool) {
	e.gen.rows["u1/"+id] = store.ForGenerate{Status: status, Sample: sample, Stats: []byte(genStats), Candidates: []byte(genCands)}
}

func TestGenerateWritesAndSavesForAPaidReport(t *testing.T) {
	e := newGenEnv()
	e.row("r1", "paid", false)
	rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/generate", "")
	if rec.Code != 200 || e.model.calls != 1 || !strings.Contains(e.gen.saved["r1"], "model speech") {
		t.Fatalf("status %d, calls %d, saved %v, body %s", rec.Code, e.model.calls, e.gen.saved, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), `"fallbacks":1`) {
		t.Fatalf("body = %s; want the fallback count", rec.Body)
	}
}

func TestGenerateRefusals(t *testing.T) {
	e := newGenEnv()
	e.row("unpaid", "created", false)
	e.row("limit", "paid", false)
	for name, c := range map[string]struct {
		user, id string
		today    int
		want     int
	}{
		"other user": {"u2", "unpaid", 0, 404},
		"missing":    {"u1", "nope", 0, 404},
		"not paid":   {"u1", "unpaid", 0, 402},
		"daily cap":  {"u1", "limit", dailyLimit, 429},
	} {
		e.gen.today = c.today
		if rec := call(e.h, e.s, c.user, "POST", "/v1/reports/"+c.id+"/generate", ""); rec.Code != c.want {
			t.Errorf("%s: status %d; want %d", name, rec.Code, c.want)
		}
	}
	if e.model.calls != 0 {
		t.Fatalf("model calls = %d; a refused request must not call the model", e.model.calls)
	}
}

func TestGenerateAlreadyDoneReturnsStoredResult(t *testing.T) {
	e := newGenEnv()
	e.row("r1", "generated", false)
	e.rep.byID["r1"] = owned{"u1", store.Report{Result: json.RawMessage(`{"personality":"stored"}`)}}
	rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/generate", "")
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), "stored") || e.model.calls != 0 {
		t.Fatalf("status %d, calls %d, body %s", rec.Code, e.model.calls, rec.Body)
	}
}

func TestGenerateSampleUsesTheStoredOutputWithoutTheModel(t *testing.T) {
	e := newGenEnv()
	e.row("s1", "paid", true)
	body := `{"result":{"speeches":{"topTalker":"Member A sent 5 messages, stored."},"moments":[{"candidateId":1,"title":"Hi","caption":"Hello."}],"personality":"Stored."}}`
	rec := call(e.h, e.s, "u1", "POST", "/v1/reports/s1/generate", body)
	if rec.Code != 200 || e.model.calls != 0 || !strings.Contains(e.gen.saved["s1"], "5 messages, stored") {
		t.Fatalf("status %d, calls %d, saved %v", rec.Code, e.model.calls, e.gen.saved)
	}
	rec = call(e.h, e.s, "u1", "POST", "/v1/reports/s1/generate", `{"result":`)
	if rec.Code != 400 {
		t.Fatalf("bad body: status %d; want 400", rec.Code)
	}
}

func TestGenerateStoreProblems(t *testing.T) {
	e := newGenEnv()
	e.row("r1", "paid", false)
	e.gen.saveOK = false
	e.rep.byID["r1"] = owned{"u1", store.Report{Result: json.RawMessage(`{"personality":"other tab"}`)}}
	if rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/generate", ""); rec.Code != 200 || !strings.Contains(rec.Body.String(), "other tab") {
		t.Fatalf("lost race: status %d, body %s", rec.Code, rec.Body)
	}
	e.gen.loadErr = errors.New("db down")
	if rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/generate", ""); rec.Code != 500 {
		t.Fatalf("db error: status %d; want 500", rec.Code)
	}
	for name, d := range map[string]Deps{
		"no store":     {Reports: e.rep, Sessions: e.s},
		"no generator": {Reports: e.rep, Sessions: e.s, Generations: e.gen},
	} {
		d.Log, d.FrontendOrigin, d.PublicAPIURL = slog.New(slog.NewTextHandler(io.Discard, nil)), "x", "y"
		e.gen.loadErr = nil
		e.gen.rows["u1/r1"] = store.ForGenerate{Status: "paid", Stats: []byte(genStats), Candidates: []byte(genCands)}
		if rec := call(NewRouter(d), e.s, "u1", "POST", "/v1/reports/r1/generate", ""); rec.Code != 503 {
			t.Fatalf("%s: status %d; want 503", name, rec.Code)
		}
	}
}
