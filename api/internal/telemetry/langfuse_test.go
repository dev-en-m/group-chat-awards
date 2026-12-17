package telemetry

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type seen struct {
	path, auth, version string
	body                map[string]any
}

func fakeLangfuse(t *testing.T, status int) (*Langfuse, *seen) {
	got := &seen{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got.path, got.auth, got.version = r.URL.Path, r.Header.Get("Authorization"), r.Header.Get("x-langfuse-ingestion-version")
		body, _ := io.ReadAll(r.Body)
		json.Unmarshal(body, &got.body)
		w.WriteHeader(status)
	}))
	t.Cleanup(srv.Close)
	return &Langfuse{Public: "pk", Secret: "sk", Host: srv.URL, Environment: "staging", HTTP: srv.Client()}, got
}

func info() GenerationInfo {
	start := time.Unix(1781000000, 0)
	return GenerationInfo{ReportID: "r1", Model: "gpt-test", PromptVersion: "speeches-1", Start: start, End: start.Add(3 * time.Second),
		Fallbacks: []string{"speech:ghost", "moment:4"}, Members: 8, Awards: 11, Candidates: 40}
}

func spans(t *testing.T, body map[string]any) []map[string]any {
	rs := body["resourceSpans"].([]any)[0].(map[string]any)
	list := rs["scopeSpans"].([]any)[0].(map[string]any)["spans"].([]any)
	out := []map[string]any{}
	for _, s := range list {
		out = append(out, s.(map[string]any))
	}
	return out
}

func attrs(span map[string]any) map[string]string {
	m := map[string]string{}
	for _, a := range span["attributes"].([]any) {
		kv := a.(map[string]any)
		m[kv["key"].(string)] = kv["value"].(map[string]any)["stringValue"].(string)
	}
	return m
}

func TestGeneratedSendsATraceWithAGenerationAndAFallbackEvent(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	if err := lf.Generated(t.Context(), info()); err != nil {
		t.Fatal(err)
	}
	if got.path != "/api/public/otel/v1/traces" || got.version != "4" || !strings.HasPrefix(got.auth, "Basic ") {
		t.Fatalf("path = %s, version = %s, auth = %s", got.path, got.version, got.auth)
	}
	s := spans(t, got.body)
	if len(s) != 2 || s[0]["traceId"] != s[1]["traceId"] || len(s[0]["traceId"].(string)) != 32 || s[1]["parentSpanId"] != s[0]["spanId"] {
		t.Fatalf("spans = %v", s)
	}
	gen := attrs(s[1])
	if gen["langfuse.observation.type"] != "generation" || gen["gen_ai.request.model"] != "gpt-test" || gen["langfuse.observation.level"] != "WARNING" {
		t.Fatalf("generation attributes = %v", gen)
	}
	events := s[1]["events"].([]any)
	if len(events) != 1 || events[0].(map[string]any)["name"] != "fallback" {
		t.Fatalf("events = %v", events)
	}
	if attrs(s[0])["langfuse.trace.name"] != "generate-report" {
		t.Fatalf("root attributes = %v", attrs(s[0]))
	}
}

func TestGeneratedWithoutFallbacksHasNoWarning(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	i := info()
	i.Fallbacks = nil
	lf.Generated(t.Context(), i)
	gen := spans(t, got.body)[1]
	if attrs(gen)["langfuse.observation.level"] != "DEFAULT" || len(gen["events"].([]any)) != 0 {
		t.Fatalf("generation = %v", gen)
	}
}

func TestGenerationCarriesThePromptAndTheOutput(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	in := info()
	in.Input, in.Output = `[{"role":"user","content":"hello"}]`, `{"personality":"warm"}`
	lf.Generated(t.Context(), in)
	gen := attrs(spans(t, got.body)[1])
	if gen["langfuse.observation.input"] != in.Input || gen["langfuse.observation.output"] != in.Output {
		t.Errorf("input and output must be on the generation: %v", gen)
	}
	root := attrs(spans(t, got.body)[0])
	if root["langfuse.trace.input"] != in.Input || root["langfuse.trace.output"] != in.Output {
		t.Errorf("input and output must be on the trace: %v", root)
	}
}

func TestEnvironmentTagIsOnEverySpanAndOnTheScore(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	lf.Generated(t.Context(), info())
	for _, sp := range spans(t, got.body) {
		if attrs(sp)["langfuse.environment"] != "staging" {
			t.Errorf("span %v has no environment tag", sp["name"])
		}
	}
	lf.Feedback(t.Context(), "r1", 1)
	if got.body["environment"] != "staging" {
		t.Errorf("score has no environment: %v", got.body)
	}
}

func TestFeedbackSendsAScoreOnTheSameTrace(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	if err := lf.Feedback(t.Context(), "r1", 1); err != nil {
		t.Fatal(err)
	}
	if got.path != "/api/public/scores" || got.body["traceId"] != traceID("r1") || got.body["name"] != "thumbs" || got.body["value"] != float64(1) || got.body["id"] != "feedback-r1" {
		t.Fatalf("path = %s, body = %v", got.path, got.body)
	}
	lf.Generated(t.Context(), info())
	if spans(t, got.body)[0]["traceId"] != traceID("r1") {
		t.Fatal("the trace and the score must share one trace id")
	}
}

func TestErrors(t *testing.T) {
	lf, _ := fakeLangfuse(t, 401)
	if err := lf.Feedback(t.Context(), "r1", 0); err == nil {
		t.Fatal("want an error for status 401")
	}
	bad := &Langfuse{Public: "a", Secret: "b", Host: "http://127.0.0.1:1", HTTP: &http.Client{Timeout: time.Second}}
	if err := bad.Feedback(t.Context(), "r1", 0); err == nil {
		t.Fatal("want an error when Langfuse cannot be reached")
	}
	worse := &Langfuse{Host: "://bad", HTTP: http.DefaultClient}
	if err := worse.Feedback(t.Context(), "r1", 0); err == nil {
		t.Fatal("want an error for a bad address")
	}
	if l := New("a", "b", "", ""); l.Host != "https://cloud.langfuse.com" || l.Environment != "development" {
		t.Fatalf("host = %s, environment = %s", l.Host, l.Environment)
	}
}
