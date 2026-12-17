package httpapi

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
	"github.com/dev-en-m/group-chat-awards/api/internal/telemetry"
)

type fakeTelemetry struct {
	generated chan telemetry.GenerationInfo
	feedback  chan [2]any
}

func (f *fakeTelemetry) Generated(ctx context.Context, i telemetry.GenerationInfo) error {
	f.generated <- i
	return nil
}
func (f *fakeTelemetry) Feedback(ctx context.Context, id string, v int) error {
	f.feedback <- [2]any{id, v}
	return nil
}

func newTelemetryEnv() (genEnv, *fakeTelemetry) {
	s := auth.NewSessions("test-secret-that-is-long-enough-32b")
	g := &fakeGen{rows: map[string]store.ForGenerate{}, saved: map[string]string{}, saveOK: true}
	m := &fakeModel{}
	tel := &fakeTelemetry{generated: make(chan telemetry.GenerationInfo, 1), feedback: make(chan [2]any, 1)}
	rep := &fakeReports{byID: map[string]owned{}}
	h := NewRouter(Deps{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Reports: rep, Sessions: s, Generations: g, Generator: m,
		Telemetry: tel, ModelName: "gpt-test", FrontendOrigin: "https://awards.example", PublicAPIURL: "https://api.awards.example"})
	return genEnv{h, s, g, m, rep}, tel
}

func TestGenerateSendsATraceWithThePromptAndTheOutput(t *testing.T) {
	e, tel := newTelemetryEnv()
	e.row("r1", "paid", false)
	if rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/generate", ""); rec.Code != 200 {
		t.Fatalf("status %d", rec.Code)
	}
	select {
	case got := <-tel.generated:
		if got.ReportID != "r1" || got.Model != "gpt-test" || got.Members != 2 || got.Awards != 1 || got.Candidates != 1 || len(got.Fallbacks) != 1 || !strings.Contains(got.Input, `"role":"system"`) || !strings.Contains(got.Input, `candidates`) || !strings.Contains(got.Output, `"personality"`) {
			t.Fatalf("info = %+v", got)
		}
	case <-time.After(time.Second):
		t.Fatal("no trace was sent")
	}
}

func TestTraceCarriesTheUserAndTheSession(t *testing.T) {
	e, tel := newTelemetryEnv()
	e.row("r1", "paid", false)
	req := httptest.NewRequest("POST", "/v1/reports/r1/generate", nil)
	value, _ := e.s.Sign("u1")
	req.AddCookie(&http.Cookie{Name: auth.SessionCookie, Value: value})
	req.AddCookie(&http.Cookie{Name: providerCookie, Value: "session_01"})
	e.h.ServeHTTP(httptest.NewRecorder(), req)
	select {
	case got := <-tel.generated:
		if got.UserID != "u1" || got.SessionID != "session_01" {
			t.Fatalf("info = %+v", got)
		}
	case <-time.After(time.Second):
		t.Fatal("no trace was sent")
	}
}

func TestSampleReportsAreNotTraced(t *testing.T) {
	e, tel := newTelemetryEnv()
	e.row("s1", "paid", true)
	call(e.h, e.s, "u1", "POST", "/v1/reports/s1/generate", `{"result":{"speeches":{},"moments":[],"personality":"p"}}`)
	select {
	case got := <-tel.generated:
		t.Fatalf("a stored sample output must not be traced: %+v", got)
	case <-time.After(100 * time.Millisecond):
	}
}

func TestFeedback(t *testing.T) {
	e, tel := newTelemetryEnv()
	e.row("r1", "generated", false)
	e.row("paid", "paid", false)
	if rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/feedback", `{"value":1}`); rec.Code != http.StatusNoContent {
		t.Fatalf("status %d", rec.Code)
	}
	select {
	case got := <-tel.feedback:
		if got[0] != "r1" || got[1] != 1 {
			t.Fatalf("feedback = %v", got)
		}
	case <-time.After(time.Second):
		t.Fatal("no score was sent")
	}
	for name, c := range map[string]struct {
		user, id, body string
		want           int
	}{
		"other user": {"u2", "r1", `{"value":1}`, 404},
		"not ready":  {"u1", "paid", `{"value":1}`, 409},
		"bad value":  {"u1", "r1", `{"value":7}`, 400},
		"bad body":   {"u1", "r1", `{"value":`, 400},
	} {
		if rec := call(e.h, e.s, c.user, "POST", "/v1/reports/"+c.id+"/feedback", c.body); rec.Code != c.want {
			t.Errorf("%s: status %d; want %d", name, rec.Code, c.want)
		}
	}
}

func TestFeedbackWithoutTelemetryIsAQuietNoOp(t *testing.T) {
	e, _ := newTelemetryEnv()
	e.h = NewRouter(Deps{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Reports: e.rep, Sessions: e.s, Generations: e.gen, FrontendOrigin: "x", PublicAPIURL: "y"})
	e.row("r1", "generated", false)
	if rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/feedback", `{"value":0}`); rec.Code != http.StatusNoContent {
		t.Fatalf("status %d; want 204", rec.Code)
	}
	e.h = NewRouter(Deps{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Reports: e.rep, Sessions: e.s, FrontendOrigin: "x", PublicAPIURL: "y"})
	if rec := call(e.h, e.s, "u1", "POST", "/v1/reports/r1/feedback", `{"value":0}`); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("no store: status %d; want 503", rec.Code)
	}
}
