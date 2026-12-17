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
	if len(s) != 1 || len(s[0]["traceId"].(string)) != 32 || s[0]["parentSpanId"] != nil {
		t.Fatalf("want one root span: %v", s)
	}
	gen := attrs(s[0])
	if gen["langfuse.observation.type"] != "generation" || gen["langfuse.observation.model.name"] != "gpt-test" || gen["langfuse.observation.level"] != "WARNING" || gen["langfuse.trace.name"] != "generate-report" {
		t.Fatalf("generation attributes = %v", gen)
	}
	events := s[0]["events"].([]any)
	if len(events) != 1 || events[0].(map[string]any)["name"] != "fallback" {
		t.Fatalf("events = %v", events)
	}
}

func TestUserAndSessionAreSentOnlyWhenKnown(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	in := info()
	in.UserID, in.SessionID = "u1", "s1"
	lf.Generated(t.Context(), in)
	gen := attrs(spans(t, got.body)[0])
	if gen["user.id"] != "u1" || gen["session.id"] != "s1" {
		t.Fatalf("attributes = %v", gen)
	}
	lf.Generated(t.Context(), info())
	gen = attrs(spans(t, got.body)[0])
	if _, ok := gen["user.id"]; ok {
		t.Fatalf("no user id expected: %v", gen)
	}
	if _, ok := gen["session.id"]; ok {
		t.Fatalf("no session id expected: %v", gen)
	}
}

func TestGenerationCarriesUsageSoLangfuseCanPriceIt(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	in := info()
	in.InputTokens, in.OutputTokens, in.Temperature = 1200, 300, 0.9
	lf.Generated(t.Context(), in)
	gen := attrs(spans(t, got.body)[0])
	if gen["langfuse.observation.usage_details"] != `{"input":1200,"output":300,"total":1500}` || gen["langfuse.observation.model.parameters"] != `{"temperature":0.9}` || gen["langfuse.trace.tags"] != `["generate-report"]` {
		t.Fatalf("attributes = %v", gen)
	}
}

func TestGeneratedWithoutFallbacksHasNoWarning(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	i := info()
	i.Fallbacks = nil
	lf.Generated(t.Context(), i)
	gen := spans(t, got.body)[0]
	if attrs(gen)["langfuse.observation.level"] != "DEFAULT" || len(gen["events"].([]any)) != 0 {
		t.Fatalf("generation = %v", gen)
	}
}

func TestGenerationCarriesThePromptAndTheOutput(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	in := info()
	in.Input, in.Output = `[{"role":"user","content":"hello"}]`, `{"personality":"warm"}`
	lf.Generated(t.Context(), in)
	gen := attrs(spans(t, got.body)[0])
	if gen["langfuse.observation.input"] != in.Input || gen["langfuse.observation.output"] != in.Output || gen["langfuse.trace.input"] != in.Input || gen["langfuse.trace.output"] != in.Output {
		t.Errorf("input and output must be on the generation and the trace: %v", gen)
	}
}

func TestEnvironmentTagIsOnTheSpanAndOnTheScore(t *testing.T) {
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

func TestDatasetCalls(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	if err := lf.EnsureDataset(t.Context(), "ds", "about"); err != nil {
		t.Fatal(err)
	}
	if got.path != "/api/public/v2/datasets" || got.body["name"] != "ds" || got.body["description"] != "about" {
		t.Fatalf("dataset call: %s %v", got.path, got.body)
	}
	if err := lf.UpsertDatasetItem(t.Context(), "ds", "item-1", map[string]any{"a": 1}, map[string]any{"messages": 5}); err != nil {
		t.Fatal(err)
	}
	if got.path != "/api/public/dataset-items" || got.body["datasetName"] != "ds" || got.body["id"] != "item-1" || got.body["input"] == nil || got.body["metadata"] == nil {
		t.Fatalf("item call: %s %v", got.path, got.body)
	}
}

func TestScoreUsesTheGivenNameAndId(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	if err := lf.Score(t.Context(), TraceID("r1"), "run-1-item-1-latency", "latency_seconds", 2.5); err != nil {
		t.Fatal(err)
	}
	if got.path != "/api/public/scores" || got.body["name"] != "latency_seconds" || got.body["value"] != 2.5 || got.body["id"] != "run-1-item-1-latency" || got.body["environment"] != "staging" {
		t.Fatalf("score call: %s %v", got.path, got.body)
	}
}

func TestExperimentAttributesLinkTheTraceToADatasetItem(t *testing.T) {
	lf, got := fakeLangfuse(t, 200)
	in := info()
	in.Experiment = &Experiment{ID: "run-1", Name: "run-1", DatasetID: "d1", ItemID: "item-1"}
	lf.Generated(t.Context(), in)
	list := spans(t, got.body)
	for _, sp := range list {
		a := attrs(sp)
		if a["langfuse.experiment.id"] != "run-1" || a["langfuse.experiment.name"] != "run-1" || a["langfuse.experiment.dataset.id"] != "d1" || a["langfuse.experiment.item.id"] != "item-1" {
			t.Errorf("span %v: %v", sp["name"], a)
		}
	}
	if attrs(list[0])["langfuse.experiment.item.root_observation_id"] != list[0]["spanId"] {
		t.Errorf("root observation id must be the span id: %v", attrs(list[0]))
	}
	lf.Generated(t.Context(), info())
	if _, ok := attrs(spans(t, got.body)[0])["langfuse.experiment.id"]; ok {
		t.Error("a normal trace must have no experiment attributes")
	}
}

func TestDatasetID(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/public/v2/datasets/ds" || !strings.HasPrefix(r.Header.Get("Authorization"), "Basic ") {
			w.WriteHeader(404)
			return
		}
		w.Write([]byte(`{"id":"d1","name":"ds"}`))
	}))
	defer srv.Close()
	lf := &Langfuse{Public: "a", Secret: "b", Host: srv.URL, HTTP: srv.Client()}
	if id, err := lf.DatasetID(t.Context(), "ds"); err != nil || id != "d1" {
		t.Fatalf("id = %q, err = %v", id, err)
	}
	if _, err := lf.DatasetID(t.Context(), "other"); err == nil {
		t.Fatal("want an error for status 404")
	}
	if _, err := (&Langfuse{Host: "://bad", HTTP: http.DefaultClient}).DatasetID(t.Context(), "ds"); err == nil {
		t.Fatal("want an error for a bad address")
	}
	if _, err := (&Langfuse{Host: "http://127.0.0.1:1", HTTP: &http.Client{Timeout: time.Second}}).DatasetID(t.Context(), "ds"); err == nil {
		t.Fatal("want an error when Langfuse cannot be reached")
	}
	bad := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("not json")) }))
	defer bad.Close()
	if _, err := (&Langfuse{Host: bad.URL, HTTP: bad.Client()}).DatasetID(t.Context(), "ds"); err == nil {
		t.Fatal("want an error for a body that is not JSON")
	}
}
