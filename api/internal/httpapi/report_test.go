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

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
)

// fakeReports keeps reports in memory, with their owner, like the real table.
type owned struct {
	owner  string
	report store.Report
}

type fakeReports struct{ byID map[string]owned }

func (f *fakeReports) Create(ctx context.Context, userID string, n store.NewReport) (store.ReportSummary, error) {
	s := store.ReportSummary{ID: "report-1", Status: "created", Sample: n.Sample, CreatedAt: 1781000000}
	f.byID[s.ID] = owned{userID, store.Report{ReportSummary: s, Stats: n.Stats}}
	return s, nil
}

func (f *fakeReports) Get(ctx context.Context, userID, id string) (store.Report, error) {
	r, ok := f.byID[id]
	if !ok || r.owner != userID {
		return store.Report{}, store.ErrNotFound
	}
	return r.report, nil
}

func (f *fakeReports) List(ctx context.Context, userID string) ([]store.ReportSummary, error) {
	list := []store.ReportSummary{}
	for _, r := range f.byID {
		if r.owner == userID {
			list = append(list, r.report.ReportSummary)
		}
	}
	return list, nil
}

func reportRouter() (http.Handler, *auth.Sessions, *fakeReports) {
	s := auth.NewSessions("test-secret-that-is-long-enough-32b")
	f := &fakeReports{byID: map[string]owned{}}
	h := NewRouter(Deps{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Reports: f, Sessions: s,
		FrontendOrigin: "https://awards.example", PublicAPIURL: "https://api.awards.example"})
	return h, s, f
}

// call sends a request as the given user (a signed session cookie) and returns the recorder.
func call(h http.Handler, s *auth.Sessions, userID, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	value, _ := s.Sign(userID)
	req.AddCookie(&http.Cookie{Name: auth.SessionCookie, Value: value})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

const goodReport = `{"sample":true,"members":["Member A","Member B"],"stats":{"topTalker":{"ok":true}},
  "candidates":[{"id":12,"author":"Member A","time":1781000000,"text":"Member B is coming to Goa"}]}`

func TestCreateReportSavesCodedPayload(t *testing.T) {
	h, s, f := reportRouter()
	rec := call(h, s, "user-1", "POST", "/v1/reports", goodReport)
	if rec.Code != http.StatusCreated {
		t.Fatalf("status %d, body %s; want 201", rec.Code, rec.Body)
	}
	var stats map[string]json.RawMessage
	json.Unmarshal(f.byID["report-1"].report.Stats, &stats)
	if string(stats["members"]) != `["Member A","Member B"]` || stats["awards"] == nil {
		t.Fatalf("stored stats = %s; want members and awards", f.byID["report-1"].report.Stats)
	}
}

func TestCreateReportAcceptsAWidePool(t *testing.T) {
	h, s, _ := reportRouter()
	pool := strings.TrimSuffix(strings.Repeat(`{"id":1,"author":"Member A","time":1,"text":"hello there friends"},`, 120), ",")
	body := `{"members":["Member A","Member B"],"stats":{},"candidates":[` + pool + `]}`
	if rec := call(h, s, "user-1", "POST", "/v1/reports", body); rec.Code != http.StatusCreated {
		t.Fatalf("status %d, body %s; want 201", rec.Code, rec.Body)
	}
}

func TestCreateReportRefusesBadPayloads(t *testing.T) {
	h, s, _ := reportRouter()
	many := strings.Repeat(`{"id":1,"author":"Member A","time":1,"text":"hi"},`, 121)
	for name, body := range map[string]string{
		"real name":        strings.Replace(goodReport, `"Member B"]`, `"Kabir"]`, 1),
		"unknown author":   strings.Replace(goodReport, `"author":"Member A"`, `"author":"Member Z"`, 1),
		"text too long":    strings.Replace(goodReport, "Member B is coming to Goa", strings.Repeat("x", 201), 1),
		"121 candidates":   `{"members":["Member A","Member B"],"stats":{},"candidates":[` + strings.TrimSuffix(many, ",") + `]}`,
		"unknown field":    strings.Replace(goodReport, `"sample":true`, `"sample":true,"chat":"everything"`, 1),
		"stats not object": strings.Replace(goodReport, `"stats":{"topTalker":{"ok":true}}`, `"stats":[]`, 1),
	} {
		if rec := call(h, s, "user-1", "POST", "/v1/reports", body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: status %d, want 400", name, rec.Code)
		}
	}
	huge := `{"members":["Member A","Member B"],"stats":{"x":"` + strings.Repeat("a", 300<<10) + `"},"candidates":[]}`
	if rec := call(h, s, "user-1", "POST", "/v1/reports", huge); rec.Code != http.StatusRequestEntityTooLarge {
		t.Errorf("too large: status %d, want 413", rec.Code)
	}
}

func TestReportsAreOwnerOnly(t *testing.T) {
	h, s, _ := reportRouter()
	call(h, s, "user-1", "POST", "/v1/reports", goodReport)
	if rec := call(h, s, "user-1", "GET", "/v1/reports/report-1", ""); rec.Code != http.StatusOK {
		t.Fatalf("owner: status %d, want 200", rec.Code)
	}
	if rec := call(h, s, "user-2", "GET", "/v1/reports/report-1", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("other user: status %d, want 404", rec.Code)
	}
	rec := call(h, s, "user-2", "GET", "/v1/reports", "")
	if strings.TrimSpace(rec.Body.String()) != `{"reports":[]}` {
		t.Fatalf("other user's list = %s, want empty", rec.Body)
	}
}

// A 401 must still carry the cross-origin headers, or the browser hides it and shows "Failed to fetch".
func TestCrossOriginHeadersOnUnauthorized(t *testing.T) {
	h, _, _ := reportRouter()
	req := httptest.NewRequest("GET", "/v1/me", nil)
	req.Header.Set("Origin", "https://awards.example")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status %d, want 401", rec.Code)
	}
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "https://awards.example" {
		t.Errorf("Access-Control-Allow-Origin = %q, want the frontend address", got)
	}
	if got := rec.Header().Get("Access-Control-Allow-Credentials"); got != "true" {
		t.Errorf("Access-Control-Allow-Credentials = %q, want true", got)
	}
}
