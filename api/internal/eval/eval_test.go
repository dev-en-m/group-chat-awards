package eval

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
	"github.com/dev-en-m/group-chat-awards/api/internal/telemetry"
)

func item(name string) Item {
	return Item{Name: name, Messages: 100, Payload: Payload{
		Members: []string{"Member A", "Member B"},
		Stats:   map[string]generate.Award{"topTalker": {OK: true, Value: map[string]any{"count": 5}}},
		Candidates: []generate.Candidate{
			{ID: 1, Author: "Member A", Text: "one two three"},
			{ID: 2, Author: "Member A", Text: "four five six"},
			{ID: 3, Author: "Member B", Text: "seven eight nine"},
		},
		Wide: []generate.Candidate{{ID: 1, Author: "Member A"}, {ID: 2, Author: "Member A"}, {ID: 3, Author: "Member B"}, {ID: 4, Author: "Member B"}},
	}}
}

func TestLoad(t *testing.T) {
	path := filepath.Join(t.TempDir(), "d.json")
	os.WriteFile(path, []byte(`[{"name":"a","messages":3,"payload":{"members":["Member A"],"stats":{},"candidates":[]}}]`), 0o600)
	items, err := Load(path)
	if err != nil || len(items) != 1 || items[0].Name != "a" || items[0].Messages != 3 {
		t.Fatalf("items = %+v, err = %v", items, err)
	}
	if _, err := Load(filepath.Join(t.TempDir(), "missing.json")); err == nil {
		t.Fatal("want an error for a missing file")
	}
	os.WriteFile(path, []byte("{"), 0o600)
	if _, err := Load(path); err == nil {
		t.Fatal("want an error for bad JSON")
	}
}

func TestInputKeepsMembersAwardsAndCandidates(t *testing.T) {
	in := item("a").Input()
	if len(in.Members) != 2 || !in.Awards["topTalker"].OK || len(in.Candidates) != 3 {
		t.Fatalf("input = %+v", in)
	}
}

func TestWideInputUsesTheWidePool(t *testing.T) {
	if n := len(item("a").WideInput().Candidates); n != 4 {
		t.Fatalf("wide candidates = %d", n)
	}
}

func TestMetrics(t *testing.T) {
	in := item("a").Input()
	out := generate.Output{
		Speeches: map[string]string{"topTalker": "x"},
		Moments:  []generate.Moment{{CandidateID: 1}, {CandidateID: 2}, {CandidateID: 3}},
		Usage:    generate.Usage{Input: 900, Output: 300}, SelectionFailed: true,
	}
	m := Metrics(in, out, []string{"speech:topTalker"}, 2500*time.Millisecond)
	want := map[string]float64{"model_field_share": 1 - 1.0/5, "moderated": 0, "latency_seconds": 2.5, "moment_author_variety": 2.0 / 3, "input_tokens": 900, "output_tokens": 300, "selection_failed": 1}
	for k, v := range want {
		if m[k] < v-1e-9 || m[k] > v+1e-9 {
			t.Errorf("%s = %v, want %v", k, m[k], v)
		}
	}
	moderated := Metrics(in, out, []string{"moderation", "speech:topTalker"}, time.Second)
	if moderated["moderated"] != 1 || moderated["model_field_share"] != 0 {
		t.Errorf("moderated = %v", moderated)
	}
	none := Metrics(in, generate.Output{}, nil, time.Second)
	if none["moment_author_variety"] != 0 || none["model_field_share"] != 1 {
		t.Errorf("empty = %v", none)
	}
}

type fakeLab struct {
	datasets, items, scores, traces        int
	failItem, failScore, failTrace, failDS bool
	failID                                 bool
	lastTrace                              telemetry.GenerationInfo
}

func (f *fakeLab) EnsureDataset(ctx context.Context, name, d string) error {
	f.datasets++
	if f.failDS {
		return errors.New("boom")
	}
	return nil
}
func (f *fakeLab) UpsertDatasetItem(ctx context.Context, ds, id string, in, md any) error {
	f.items++
	if f.failItem {
		return errors.New("boom")
	}
	return nil
}
func (f *fakeLab) Generated(ctx context.Context, i telemetry.GenerationInfo) error {
	f.traces++
	f.lastTrace = i
	if f.failTrace {
		return errors.New("boom")
	}
	return nil
}
func (f *fakeLab) DatasetID(ctx context.Context, name string) (string, error) {
	if f.failID {
		return "", errors.New("boom")
	}
	return "d1", nil
}
func (f *fakeLab) Score(ctx context.Context, trace, id, name string, v float64) error {
	f.scores++
	if f.failScore {
		return errors.New("boom")
	}
	return nil
}

var seenCandidates int

func pipe(ctx context.Context, in generate.Input) (generate.Output, []string) {
	seenCandidates = len(in.Candidates)
	return generate.Output{Prompted: in, PromptVersion: "speeches-1", Speeches: map[string]string{"topTalker": "x"}, Moments: []generate.Moment{{CandidateID: 1}}}, nil
}

func runner(lab *fakeLab) *Runner {
	return &Runner{Lab: lab, Pipeline: pipe, Model: "gpt-test", Dataset: "ds", Run: "speeches-1-test"}
}

func TestUploadCreatesTheDatasetAndOneItemEach(t *testing.T) {
	lab := &fakeLab{}
	if err := runner(lab).Upload(t.Context(), []Item{item("a"), item("b")}); err != nil || lab.datasets != 1 || lab.items != 2 {
		t.Fatalf("datasets = %d, items = %d, err = %v", lab.datasets, lab.items, err)
	}
	if err := runner(&fakeLab{failDS: true}).Upload(t.Context(), nil); err == nil {
		t.Fatal("want an error when the dataset fails")
	}
	if err := runner(&fakeLab{failItem: true}).Upload(t.Context(), []Item{item("a")}); err == nil {
		t.Fatal("want an error when an item fails")
	}
}

func TestRunTracesAndScoresEachItem(t *testing.T) {
	lab := &fakeLab{}
	rep, err := runner(lab).Execute(t.Context(), []Item{item("a"), item("b")})
	if err != nil {
		t.Fatal(err)
	}
	if lab.traces != 2 || lab.scores != 2*7 || len(rep) != 2 {
		t.Fatalf("traces = %d, scores = %d, report = %d", lab.traces, lab.scores, len(rep))
	}
	x := lab.lastTrace.Experiment
	if x == nil || x.ID != "speeches-1-test" || x.Name != "speeches-1-test" || x.DatasetID != "d1" || x.ItemID != "b" {
		t.Fatalf("experiment = %+v", x)
	}
	if lab.lastTrace.Model != "gpt-test" || lab.lastTrace.Input == "" || lab.lastTrace.Output == "" {
		t.Fatalf("trace = %+v", lab.lastTrace)
	}
}

func TestWideRunSendsTheWidePool(t *testing.T) {
	r := runner(&fakeLab{})
	r.Wide = true
	if _, err := r.Execute(t.Context(), []Item{item("a")}); err != nil || seenCandidates != 4 {
		t.Fatalf("candidates = %d, err = %v", seenCandidates, err)
	}
	if _, err := runner(&fakeLab{}).Execute(t.Context(), []Item{item("a")}); err != nil || seenCandidates != 3 {
		t.Fatalf("candidates = %d, err = %v", seenCandidates, err)
	}
}

func TestRunErrors(t *testing.T) {
	if _, err := runner(&fakeLab{failTrace: true}).Execute(t.Context(), []Item{item("a")}); err == nil {
		t.Fatal("want an error when the trace fails")
	}
	if _, err := runner(&fakeLab{failID: true}).Execute(t.Context(), []Item{item("a")}); err == nil {
		t.Fatal("want an error when the dataset id is missing")
	}
	if _, err := runner(&fakeLab{failScore: true}).Execute(t.Context(), []Item{item("a")}); err == nil {
		t.Fatal("want an error when a score fails")
	}
}
