package eval

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
)

type fakeJudgeLLM struct {
	answers []string
	errs    []error
	calls   int
	system  string
	user    string
}

func (f *fakeJudgeLLM) Complete(ctx context.Context, system, user string, schema json.RawMessage) (string, generate.Usage, error) {
	i := f.calls
	f.calls++
	f.system, f.user = system, user
	if i < len(f.errs) && f.errs[i] != nil {
		return "", generate.Usage{}, f.errs[i]
	}
	return f.answers[i], generate.Usage{}, nil
}

func judged() generate.Output {
	return generate.Output{
		PromptVersion: "speeches-3",
		Prompted: generate.Input{Candidates: []generate.Candidate{
			{ID: 7, Author: "Member A", Text: "the goa plan is official"},
			{ID: 9, Author: "Member B", Text: "who ate my biryani"},
		}},
		Moments: []generate.Moment{{CandidateID: 7, Title: "It is official", Caption: "Goa."}, {CandidateID: 9, Title: "Biryani", Caption: "Gone."}},
	}
}

func TestJudgeAveragesTheRatingsAndNeverSeesThePromptVersion(t *testing.T) {
	llm := &fakeJudgeLLM{answers: []string{`{"ratings":[{"candidateId":7,"score":4},{"candidateId":9,"score":2}]}`}}
	got, ok := (&Judge{LLM: llm}).Rate(t.Context(), judged())
	if !ok || got != 3 {
		t.Fatalf("got = %v, ok = %v", got, ok)
	}
	if strings.Contains(llm.user, "speeches-3") || strings.Contains(llm.system, "speeches") {
		t.Fatalf("the judge must be blind to the prompt version: %s", llm.user)
	}
	if !strings.Contains(llm.user, "who ate my biryani") || !strings.Contains(llm.user, "Biryani") || !strings.Contains(llm.user, "Member B") {
		t.Fatalf("the judge must see the message, the title and the author: %s", llm.user)
	}
}

func TestJudgeRetriesAndThenGivesUp(t *testing.T) {
	good := `{"ratings":[{"candidateId":7,"score":5},{"candidateId":9,"score":5}]}`
	cases := map[string]*fakeJudgeLLM{
		"error then good":    {errs: []error{errors.New("x"), nil}, answers: []string{"", good}},
		"not json then good": {answers: []string{"nope", good}},
		"score too high":     {answers: []string{`{"ratings":[{"candidateId":7,"score":6},{"candidateId":9,"score":5}]}`, good}},
		"score too low":      {answers: []string{`{"ratings":[{"candidateId":7,"score":0},{"candidateId":9,"score":5}]}`, good}},
		"missing a moment":   {answers: []string{`{"ratings":[{"candidateId":7,"score":5}]}`, good}},
		"unknown id":         {answers: []string{`{"ratings":[{"candidateId":7,"score":5},{"candidateId":8,"score":5}]}`, good}},
		"same id twice":      {answers: []string{`{"ratings":[{"candidateId":7,"score":5},{"candidateId":7,"score":5}]}`, good}},
	}
	for name, llm := range cases {
		if got, ok := (&Judge{LLM: llm}).Rate(t.Context(), judged()); !ok || got != 5 || llm.calls != 2 {
			t.Errorf("%s: got = %v, ok = %v, calls = %d", name, got, ok, llm.calls)
		}
	}
	bad := &fakeJudgeLLM{answers: []string{"nope", "nope"}}
	if _, ok := (&Judge{LLM: bad}).Rate(t.Context(), judged()); ok || bad.calls != 2 {
		t.Fatalf("ok = %v, calls = %d; want a give-up after 2 tries", ok, bad.calls)
	}
	if _, ok := (&Judge{LLM: bad}).Rate(t.Context(), generate.Output{}); ok {
		t.Fatal("no moments means no rating")
	}
}

type fakeRater struct {
	score float64
	ok    bool
}

func (f fakeRater) Rate(ctx context.Context, out generate.Output) (float64, bool) {
	return f.score, f.ok
}

func TestRunnerAddsTheJudgeScoreWhenTheJudgeAnswers(t *testing.T) {
	lab := &fakeLab{}
	r := runner(lab)
	r.Judge = fakeRater{score: 3.5, ok: true}
	res, err := r.Execute(t.Context(), []Item{item("a")})
	if err != nil || res[0].Metrics["judge_moment_quality"] != 3.5 || lab.scores != 8 {
		t.Fatalf("err = %v, metrics = %v, scores = %d", err, res[0].Metrics, lab.scores)
	}
	r.Judge = fakeRater{ok: false}
	res, _ = r.Execute(t.Context(), []Item{item("a")})
	if _, has := res[0].Metrics["judge_moment_quality"]; has {
		t.Fatal("a failed judge must add no score")
	}
}
