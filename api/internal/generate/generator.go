package generate

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
)

type Completer interface {
	Complete(ctx context.Context, system, user string, schema json.RawMessage) (string, Usage, error)
}

const Temperature = 0.9

type Usage struct{ Input, Output int }

type Moderator interface {
	Flagged(ctx context.Context, text string) (bool, error)
}

type Generator struct {
	LLM     Completer
	Mod     Moderator
	Timeout time.Duration
}

const system = `You write short, funny, warm year-end awards for a WhatsApp group chat.
Rules: 2 to 3 short sentences for each speech. Every speech MUST contain at least one real number from that award's data, written with commas like 1,559. Never invent facts.
Tease the winner kindly, never be cruel. No insults, no slurs, no sexual content, no talk about bodies, health or money.
People are called by their codes, like "Member A". Use those codes exactly.
Pick 5 moments of the year from the candidate messages and give each a short title and a one-line caption. Use each candidateId once.
Write one short paragraph about the personality of the whole group.`

func Messages(in Input) string {
	data, _ := json.Marshal([]map[string]string{{"role": "system", "content": system}, {"role": "user", "content": prompt(in)}})
	return string(data)
}

func prompt(in Input) string {
	awards := map[string]any{}
	for _, k := range in.awardKeys() {
		awards[k] = in.Awards[k].Value
	}
	data, _ := json.Marshal(map[string]any{"members": in.Members, "awards": awards, "candidates": in.Candidates})
	return string(data)
}

func schemaFor(in Input) json.RawMessage {
	str := map[string]any{"type": "string"}
	props := map[string]any{}
	keys := in.awardKeys()
	for _, k := range keys {
		props[k] = str
	}
	schema := map[string]any{
		"type": "object", "additionalProperties": false,
		"required": []string{"speeches", "moments", "personality"},
		"properties": map[string]any{
			"speeches": map[string]any{"type": "object", "additionalProperties": false, "required": keys, "properties": props},
			"moments": map[string]any{"type": "array", "items": map[string]any{
				"type": "object", "additionalProperties": false, "required": []string{"candidateId", "title", "caption"},
				"properties": map[string]any{"candidateId": map[string]any{"type": "integer"}, "title": str, "caption": str},
			}},
			"personality": str,
		},
	}
	out, _ := json.Marshal(schema)
	return out
}

func (g *Generator) Generate(ctx context.Context, in Input) (Output, []string) {
	var usage Usage
	version, failed := PromptVersion, false
	if len(in.Candidates) > KeepCandidates {
		var ok bool
		in, ok = g.pick(ctx, in, &usage)
		version, failed = PromptVersionSelect, !ok
	}
	out, fallbacks := g.generate(ctx, in, &usage)
	out.Usage, out.PromptVersion, out.SelectionFailed, out.Prompted = usage, version, failed, in
	return out, fallbacks
}

func (g *Generator) generate(ctx context.Context, in Input, usage *Usage) (Output, []string) {
	var raw string
	for attempt := 0; attempt < 2; attempt++ {
		cctx, cancel := context.WithTimeout(ctx, g.Timeout)
		answer, used, err := g.LLM.Complete(cctx, system, prompt(in), schemaFor(in))
		cancel()
		usage.Input += used.Input
		usage.Output += used.Output
		if err == nil {
			raw = answer
			break
		}
	}
	out, fallbacks := Check([]byte(raw), in)
	if len(fallbacks) == len(in.awardKeys())+countMoments(in)+1 {
		return out, fallbacks
	}
	flagged, err := g.Mod.Flagged(ctx, allText(out))
	if err != nil || flagged {
		plain, _ := Check(nil, in)
		return plain, append([]string{"moderation"}, fallbacks...)
	}
	return out, fallbacks
}

func countMoments(in Input) int {
	if len(in.Candidates) > momentCount {
		return momentCount
	}
	return len(in.Candidates)
}

func allText(o Output) string {
	parts := []string{o.Personality}
	for _, s := range o.Speeches {
		parts = append(parts, s)
	}
	for _, m := range o.Moments {
		parts = append(parts, m.Title, m.Caption)
	}
	return strings.Join(parts, "\n")
}

type OpenAI struct {
	Key         string
	BaseURL     string
	Model       string
	HTTP        *http.Client
	Temperature float64
}

func NewOpenAI(key, model string) *OpenAI {
	return &OpenAI{Key: key, Model: model, BaseURL: "https://api.openai.com", HTTP: &http.Client{}, Temperature: Temperature}
}

func (o *OpenAI) post(ctx context.Context, path string, body, out any) error {
	data, _ := json.Marshal(body)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.BaseURL+path, bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+o.Key)
	req.Header.Set("Content-Type", "application/json")
	res, err := o.HTTP.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("openai: status %d", res.StatusCode)
	}
	return json.NewDecoder(res.Body).Decode(out)
}

func (o *OpenAI) Complete(ctx context.Context, system, user string, schema json.RawMessage) (string, Usage, error) {
	var res struct {
		Usage struct {
			Prompt     int `json:"prompt_tokens"`
			Completion int `json:"completion_tokens"`
		} `json:"usage"`
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	err := o.post(ctx, "/v1/chat/completions", map[string]any{
		"model":       o.Model,
		"temperature": o.Temperature,
		"messages":    []map[string]string{{"role": "system", "content": system}, {"role": "user", "content": user}},
		"response_format": map[string]any{"type": "json_schema", "json_schema": map[string]any{
			"name": "awards", "strict": true, "schema": schema,
		}},
	}, &res)
	used := Usage{Input: res.Usage.Prompt, Output: res.Usage.Completion}
	if err != nil {
		return "", used, err
	}
	if len(res.Choices) == 0 {
		return "", used, errors.New("openai: no answer")
	}
	return res.Choices[0].Message.Content, used, nil
}

func (o *OpenAI) Flagged(ctx context.Context, text string) (bool, error) {
	var res struct {
		Results []struct {
			Flagged bool `json:"flagged"`
		} `json:"results"`
	}
	if err := o.post(ctx, "/v1/moderations", map[string]any{"model": "omni-moderation-latest", "input": text}, &res); err != nil {
		return false, err
	}
	if len(res.Results) == 0 {
		return false, errors.New("openai: no moderation result")
	}
	return res.Results[0].Flagged, nil
}
