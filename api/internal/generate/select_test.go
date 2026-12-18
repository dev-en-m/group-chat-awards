package generate

import (
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"
)

func pool(n int) Input {
	in := input()
	in.Candidates = nil
	for i := 0; i < n; i++ {
		in.Candidates = append(in.Candidates, Candidate{ID: i + 100, Author: "Member A", Time: int64(i), Text: fmt.Sprintf("message number %d here", i)})
	}
	return in
}

func ids(list []Candidate) []int {
	out := []int{}
	for _, c := range list {
		out = append(out, c.ID)
	}
	return out
}

func TestPickKeepsTheIdsTheModelChoseInChatOrder(t *testing.T) {
	llm := &fakeLLM{answers: []string{`{"ids":[130,101,101,999,120,110,105,104]}`}}
	g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
	var usage Usage
	got, ok := g.pick(t.Context(), pool(60), &usage)
	if !ok || fmt.Sprint(ids(got.Candidates)) != "[101 104 105 110 120 130]" {
		t.Fatalf("ok = %v, ids = %v", ok, ids(got.Candidates))
	}
	if usage != (Usage{Input: 10, Output: 5}) {
		t.Fatalf("usage = %v", usage)
	}
	if !strings.Contains(llm.prompt, `"keep":40`) || !strings.Contains(llm.prompt, "message number 3 here") {
		t.Fatalf("the prompt must hold the pool and the limit: %s", llm.prompt)
	}
}

func TestPickCapsTheAnswerAtTheLimit(t *testing.T) {
	all := []string{}
	for i := 0; i < 60; i++ {
		all = append(all, fmt.Sprint(i+100))
	}
	g := &Generator{LLM: &fakeLLM{answers: []string{`{"ids":[` + strings.Join(all, ",") + `]}`}}, Mod: fakeMod{}, Timeout: time.Second}
	got, ok := g.pick(t.Context(), pool(60), &Usage{})
	if !ok || len(got.Candidates) != KeepCandidates {
		t.Fatalf("ok = %v, count = %d", ok, len(got.Candidates))
	}
}

func TestPickSpreadsEvenlyWhenTheModelFails(t *testing.T) {
	cases := map[string]*fakeLLM{
		"error":    {errs: []error{errors.New("x"), errors.New("x")}, answers: []string{"", ""}},
		"not json": {answers: []string{"nope", "nope"}},
		"too few":  {answers: []string{`{"ids":[100,101]}`}},
		"unknown":  {answers: []string{`{"ids":[1,2,3,4,5,6]}`}},
		"empty":    {answers: []string{`{"ids":[]}`}},
	}
	for name, llm := range cases {
		g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
		got, ok := g.pick(t.Context(), pool(120), &Usage{})
		if ok || len(got.Candidates) != KeepCandidates || got.Candidates[0].ID != 100 || got.Candidates[1].ID != 103 {
			t.Errorf("%s: ok = %v, count = %d, ids = %v", name, ok, len(got.Candidates), ids(got.Candidates))
		}
	}
}

func TestPickRetriesAfterABadAnswer(t *testing.T) {
	llm := &fakeLLM{answers: []string{"nope", `{"ids":[100,101,102,103,104]}`}}
	g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
	if got, ok := g.pick(t.Context(), pool(60), &Usage{}); !ok || len(got.Candidates) != 5 || llm.calls != 2 {
		t.Fatalf("ok = %v, count = %d, calls = %d", ok, len(got.Candidates), llm.calls)
	}
}

func TestGenerateSelectsFirstWhenThePoolIsWide(t *testing.T) {
	llm := &fakeLLM{answers: []string{`{"ids":[100,101,102,103,104,105]}`, goodAnswer}}
	g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
	out, _ := g.Generate(t.Context(), pool(60))
	if llm.calls != 2 || out.PromptVersion != PromptVersionSelect || out.SelectionFailed {
		t.Fatalf("calls = %d, version = %s, failed = %v", llm.calls, out.PromptVersion, out.SelectionFailed)
	}
	if len(out.Prompted.Candidates) != 6 {
		t.Fatalf("prompted candidates = %d; want the 6 that were chosen", len(out.Prompted.Candidates))
	}
	if out.Usage != (Usage{Input: 20, Output: 10}) {
		t.Fatalf("usage = %v; want both calls added", out.Usage)
	}
	if strings.Contains(llm.prompt, "message number 40 here") || !strings.Contains(llm.prompt, "message number 3 here") {
		t.Fatalf("the speeches prompt must hold only the chosen messages: %s", llm.prompt)
	}
}

func TestGenerateSkipsTheSelectionForASmallPool(t *testing.T) {
	llm := &fakeLLM{answers: []string{goodAnswer}}
	g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
	out, _ := g.Generate(t.Context(), pool(KeepCandidates))
	if llm.calls != 1 || out.PromptVersion != PromptVersion {
		t.Fatalf("calls = %d, version = %s", llm.calls, out.PromptVersion)
	}
}

func TestGenerateReportsAFailedSelection(t *testing.T) {
	llm := &fakeLLM{errs: []error{errors.New("x"), errors.New("x")}, answers: []string{"", "", goodAnswer}}
	g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
	out, _ := g.Generate(t.Context(), pool(60))
	if !out.SelectionFailed || out.PromptVersion != PromptVersionSelect {
		t.Fatalf("failed = %v, version = %s", out.SelectionFailed, out.PromptVersion)
	}
}

func mixed(authors []string, counts []int) Input {
	in := input()
	in.Candidates = nil
	id := 100
	for i, a := range authors {
		for n := 0; n < counts[i]; n++ {
			in.Candidates = append(in.Candidates, Candidate{ID: id, Author: a, Time: int64(id), Text: fmt.Sprintf("message %d from %s", id, a)})
			id++
		}
	}
	return in
}

func perAuthor(list []Candidate) map[string]int {
	out := map[string]int{}
	for _, c := range list {
		out[c.Author]++
	}
	return out
}

func TestPickCapsHowManyMessagesOneAuthorCanHave(t *testing.T) {
	in := input()
	in.Candidates = nil
	for i := 0; i < 60; i++ {
		in.Candidates = append(in.Candidates, Candidate{ID: 100 + i, Author: []string{"Member A", "Member B", "Member C"}[i%3], Text: "some words here"})
	}
	chosen := []string{}
	for i := 0; i < 60; i++ {
		if i%3 == 0 || (i%3 == 1 && i < 30) {
			chosen = append(chosen, fmt.Sprint(100+i))
		}
	}
	g := &Generator{LLM: &fakeLLM{answers: []string{`{"ids":[` + strings.Join(chosen, ",") + `]}`}}, Mod: fakeMod{}, Timeout: time.Second}
	got, ok := g.pick(t.Context(), in, &Usage{})
	counts := perAuthor(got.Candidates)
	if !ok || len(got.Candidates) != len(chosen) || counts["Member A"] > 15 {
		t.Fatalf("ok = %v, count = %d (want %d), per author = %v", ok, len(got.Candidates), len(chosen), counts)
	}
	for i := 1; i < len(got.Candidates); i++ {
		if got.Candidates[i].ID < got.Candidates[i-1].ID {
			t.Fatalf("the result must stay in chat order: %v", ids(got.Candidates))
		}
	}
}

func TestCapRefillsFromTheRestOfThePoolAndSkipsAuthorsAtTheCap(t *testing.T) {
	in := mixed([]string{"Member B", "Member A"}, []int{10, 60})
	all := []string{}
	for i := 0; i < 30; i++ {
		all = append(all, fmt.Sprint(110+i))
	}
	g := &Generator{LLM: &fakeLLM{answers: []string{`{"ids":[` + strings.Join(all, ",") + `]}`}}, Mod: fakeMod{}, Timeout: time.Second}
	got, ok := g.pick(t.Context(), in, &Usage{})
	counts := perAuthor(got.Candidates)
	if !ok || counts["Member A"] != 21 || counts["Member B"] != 9 || len(got.Candidates) != 30 {
		t.Fatalf("ok = %v, per author = %v, count = %d", ok, counts, len(got.Candidates))
	}
}

func TestCapStopsWhenNoAuthorHasRoomLeft(t *testing.T) {
	in := mixed([]string{"Member A", "Member B"}, []int{30, 0})
	got := limitPerAuthor(in.Candidates, in.Candidates[:25])
	if len(got) != 25 {
		t.Fatalf("a chosen list under the cap must stay as it is; count = %d", len(got))
	}
	in = mixed([]string{"Member A", "Member B"}, []int{60, 1})
	got = limitPerAuthor(in.Candidates, in.Candidates[:30])
	if len(got) != 22 {
		t.Fatalf("count = %d; want 21 for A and the 1 message of B", len(got))
	}
}
