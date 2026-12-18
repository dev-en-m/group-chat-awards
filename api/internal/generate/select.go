package generate

import (
	"context"
	"encoding/json"
	"sort"
)

const (
	KeepCandidates      = 40
	PromptVersionSelect = "speeches-3"
	selectSystem        = `You help choose the best messages of a WhatsApp group chat for a year-end awards show.
From the list, choose the messages that are the funniest, the warmest or the most memorable. At most "keep" messages.
Prefer messages that make sense on their own. Skip greetings, plans and logistics.
Spread the choice over different authors and different times of the year.
Return only ids that are in the list.`
)

var selectSchema = json.RawMessage(`{"type":"object","additionalProperties":false,"required":["ids"],"properties":{"ids":{"type":"array","items":{"type":"integer"}}}}`)

func (g *Generator) pick(ctx context.Context, in Input, usage *Usage) (Input, bool) {
	user, _ := json.Marshal(map[string]any{"keep": KeepCandidates, "candidates": in.Candidates})
	var chosen []Candidate
	for attempt := 0; attempt < 2; attempt++ {
		cctx, cancel := context.WithTimeout(ctx, g.Timeout)
		answer, used, err := g.LLM.Complete(cctx, selectSystem, string(user), selectSchema)
		cancel()
		usage.Input += used.Input
		usage.Output += used.Output
		var body struct {
			IDs []int `json:"ids"`
		}
		if err == nil && json.Unmarshal([]byte(answer), &body) == nil {
			chosen = limitPerAuthor(in.Candidates, known(in.Candidates, body.IDs))
			break
		}
	}
	if len(chosen) < momentCount {
		in.Candidates = spread(in.Candidates)
		return in, false
	}
	in.Candidates = chosen
	return in, true
}

func known(pool []Candidate, ids []int) []Candidate {
	want := map[int]bool{}
	for _, id := range ids {
		want[id] = true
	}
	var out []Candidate
	for _, c := range pool {
		if want[c.ID] && len(out) < KeepCandidates {
			out = append(out, c)
		}
	}
	return out
}

func spread(pool []Candidate) []Candidate {
	out := make([]Candidate, 0, KeepCandidates)
	for i := 0; i < KeepCandidates; i++ {
		out = append(out, pool[i*len(pool)/KeepCandidates])
	}
	return out
}

func authorLimit(pool []Candidate) int {
	authors := map[string]bool{}
	for _, c := range pool {
		authors[c.Author] = true
	}
	return (KeepCandidates+len(authors)-1)/len(authors) + 1
}

func limitPerAuthor(pool, chosen []Candidate) []Candidate {
	limit := authorLimit(pool)
	count := map[string]int{}
	taken := map[int]bool{}
	var kept []Candidate
	for _, c := range chosen {
		if count[c.Author] < limit {
			count[c.Author]++
			taken[c.ID] = true
			kept = append(kept, c)
		}
	}
	need := len(chosen) - len(kept)
	if need == 0 {
		return kept
	}
	var rest []Candidate
	for _, c := range pool {
		if !taken[c.ID] {
			rest = append(rest, c)
		}
	}
	used := make([]bool, len(rest))
	for j := 0; j < need; j++ {
		for k := 0; k < len(rest); k++ {
			i := (j*len(rest)/need + k) % len(rest)
			if !used[i] && count[rest[i].Author] < limit {
				used[i] = true
				count[rest[i].Author]++
				kept = append(kept, rest[i])
				break
			}
		}
	}
	sort.Slice(kept, func(a, b int) bool { return kept[a].ID < kept[b].ID })
	return kept
}
