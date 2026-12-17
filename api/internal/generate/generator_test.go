package generate

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type fakeLLM struct {
	answers []string
	errs    []error
	calls   int
	prompt  string
}

func (f *fakeLLM) Complete(ctx context.Context, system, user string, schema json.RawMessage) (string, Usage, error) {
	i := f.calls
	f.calls++
	f.prompt = system + user
	if i < len(f.errs) && f.errs[i] != nil {
		return "", Usage{}, f.errs[i]
	}
	return f.answers[i], Usage{Input: 10, Output: 5}, nil
}

type fakeMod struct {
	flagged bool
	err     error
}

func (f fakeMod) Flagged(ctx context.Context, text string) (bool, error) { return f.flagged, f.err }

func TestGenerateUsesAGoodAnswer(t *testing.T) {
	llm := &fakeLLM{answers: []string{goodAnswer}}
	g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
	out, fb := g.Generate(t.Context(), input())
	if out.Speeches["topTalker"] != "Member A talks a lot. 1,559 messages." || len(fb) != 0 || llm.calls != 1 {
		t.Fatalf("out = %+v, fb = %v, calls = %d", out, fb, llm.calls)
	}
	if out.Usage != (Usage{Input: 10, Output: 5}) {
		t.Fatalf("usage = %v", out.Usage)
	}
	if strings.Contains(llm.prompt, "Goa is official") == false || strings.Contains(llm.prompt, "ghost") {
		t.Fatalf("the prompt must hold the candidates and skip the awards that were skipped: %s", llm.prompt)
	}
}

func TestGenerateRetriesOnceThenFallsBack(t *testing.T) {
	llm := &fakeLLM{errs: []error{errors.New("timeout"), errors.New("timeout")}, answers: []string{"", ""}}
	g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
	out, fb := g.Generate(t.Context(), input())
	if llm.calls != 2 {
		t.Fatalf("calls = %d; want 1 try and 1 retry", llm.calls)
	}
	if !strings.Contains(out.Speeches["topTalker"], "1,559") || len(fb) == 0 {
		t.Fatalf("want templates; out = %+v, fb = %v", out.Speeches, fb)
	}
}

func TestGenerateRetrySucceeds(t *testing.T) {
	llm := &fakeLLM{errs: []error{errors.New("boom"), nil}, answers: []string{"", goodAnswer}}
	g := &Generator{LLM: llm, Mod: fakeMod{}, Timeout: time.Second}
	if _, fb := g.Generate(t.Context(), input()); len(fb) != 0 || llm.calls != 2 {
		t.Fatalf("fb = %v, calls = %d", fb, llm.calls)
	}
}

func TestGenerateFlaggedTextFallsBack(t *testing.T) {
	g := &Generator{LLM: &fakeLLM{answers: []string{goodAnswer}}, Mod: fakeMod{flagged: true}, Timeout: time.Second}
	out, fb := g.Generate(t.Context(), input())
	if out.Speeches["topTalker"] == "Member A talks a lot. 1,559 messages." || fb[0] != "moderation" {
		t.Fatalf("flagged text must be replaced; out = %+v, fb = %v", out.Speeches, fb)
	}
}

func TestGenerateModerationErrorFallsBack(t *testing.T) {
	g := &Generator{LLM: &fakeLLM{answers: []string{goodAnswer}}, Mod: fakeMod{err: errors.New("down")}, Timeout: time.Second}
	if _, fb := g.Generate(t.Context(), input()); fb[0] != "moderation" {
		t.Fatalf("fb = %v; an unchecked answer must not be shown", fb)
	}
}

func TestOpenAIClient(t *testing.T) {
	var paths []string
	var chatBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		paths = append(paths, r.URL.Path+" "+r.Header.Get("Authorization"))
		body, _ := io.ReadAll(r.Body)
		if strings.HasSuffix(r.URL.Path, "/chat/completions") {
			json.Unmarshal(body, &chatBody)
			w.Write([]byte(`{"choices":[{"message":{"content":"{\"a\":1}"}}],"usage":{"prompt_tokens":7,"completion_tokens":3}}`))
			return
		}
		w.Write([]byte(`{"results":[{"flagged":true}]}`))
	}))
	defer srv.Close()
	c := &OpenAI{Key: "k", BaseURL: srv.URL, HTTP: srv.Client(), Model: "m"}
	got, used, err := c.Complete(t.Context(), "sys", "usr", json.RawMessage(`{"type":"object"}`))
	if err != nil || got != `{"a":1}` {
		t.Fatalf("got = %q, err = %v", got, err)
	}
	if used != (Usage{Input: 7, Output: 3}) {
		t.Fatalf("usage = %v", used)
	}
	rf := chatBody["response_format"].(map[string]any)
	if chatBody["model"] != "m" || rf["type"] != "json_schema" {
		t.Fatalf("body = %v", chatBody)
	}
	flagged, err := c.Flagged(t.Context(), "text")
	if err != nil || !flagged {
		t.Fatalf("flagged = %v, err = %v", flagged, err)
	}
	if paths[0] != "/v1/chat/completions Bearer k" || paths[1] != "/v1/moderations Bearer k" {
		t.Fatalf("paths = %v", paths)
	}
}

func TestOpenAIErrors(t *testing.T) {
	bad := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusTooManyRequests)
		w.Write([]byte(`{"error":{"message":"slow down"}}`))
	}))
	c := &OpenAI{Key: "k", BaseURL: bad.URL, HTTP: bad.Client(), Model: "m"}
	if _, _, err := c.Complete(t.Context(), "s", "u", nil); err == nil {
		t.Fatal("want an error for status 429")
	}
	if _, err := c.Flagged(t.Context(), "x"); err == nil {
		t.Fatal("want an error for status 429")
	}
	bad.Close()
	if _, _, err := c.Complete(t.Context(), "s", "u", nil); err == nil {
		t.Fatal("want an error when the server is gone")
	}
	empty := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(`{"choices":[],"results":[]}`)) }))
	defer empty.Close()
	c2 := &OpenAI{Key: "k", BaseURL: empty.URL, HTTP: empty.Client(), Model: "m"}
	if _, _, err := c2.Complete(t.Context(), "s", "u", nil); err == nil {
		t.Fatal("want an error for no choices")
	}
	if _, err := c2.Flagged(t.Context(), "x"); err == nil {
		t.Fatal("want an error for no results")
	}
	if c3 := NewOpenAI("k", "m"); c3.BaseURL != "https://api.openai.com" {
		t.Fatalf("base = %s", c3.BaseURL)
	}
}

func TestSchemaListsOnlyOkAwards(t *testing.T) {
	var s struct {
		Properties struct {
			Speeches struct {
				Required []string `json:"required"`
			} `json:"speeches"`
		} `json:"properties"`
	}
	json.Unmarshal(schemaFor(input()), &s)
	if strings.Join(s.Properties.Speeches.Required, ",") != "nightOwl,topTalker" {
		t.Fatalf("required = %v", s.Properties.Speeches.Required)
	}
}
