package eval

import (
	"context"
	"encoding/json"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
)

const judgeSystem = `You judge moments picked from a WhatsApp group chat for a year-end recap.
You get a list of moments. Each has the author's code, the original message, and a title and a caption written for the recap.
Rate each moment from 1 to 5 on one question: would this make the group laugh or smile when it shows up in the recap?
1 = dull, logistics or a greeting. 3 = mildly amusing. 5 = very funny or touching, and clear without context.
Give one rating for each moment. Use the candidateId from the list.`

var judgeSchema = json.RawMessage(`{"type":"object","additionalProperties":false,"required":["ratings"],"properties":{"ratings":{"type":"array","items":{"type":"object","additionalProperties":false,"required":["candidateId","score"],"properties":{"candidateId":{"type":"integer"},"score":{"type":"integer"}}}}}}`)

type Judge struct {
	LLM     generate.Completer
	Timeout time.Duration
}

func (j *Judge) Rate(ctx context.Context, out generate.Output) (float64, bool) {
	if len(out.Moments) == 0 {
		return 0, false
	}
	text := map[int]generate.Candidate{}
	for _, c := range out.Prompted.Candidates {
		text[c.ID] = c
	}
	type moment struct {
		CandidateID int    `json:"candidateId"`
		Author      string `json:"author"`
		Message     string `json:"message"`
		Title       string `json:"title"`
		Caption     string `json:"caption"`
	}
	moments := []moment{}
	for _, m := range out.Moments {
		c := text[m.CandidateID]
		moments = append(moments, moment{m.CandidateID, c.Author, c.Text, m.Title, m.Caption})
	}
	user, _ := json.Marshal(map[string]any{"moments": moments})
	for attempt := 0; attempt < 2; attempt++ {
		cctx, cancel := context.WithTimeout(ctx, j.Timeout)
		answer, _, err := j.LLM.Complete(cctx, judgeSystem, string(user), judgeSchema)
		cancel()
		if err != nil {
			continue
		}
		if mean, ok := mean(answer, out.Moments); ok {
			return mean, true
		}
	}
	return 0, false
}

func mean(answer string, moments []generate.Moment) (float64, bool) {
	var body struct {
		Ratings []struct {
			CandidateID int `json:"candidateId"`
			Score       int `json:"score"`
		} `json:"ratings"`
	}
	if json.Unmarshal([]byte(answer), &body) != nil || len(body.Ratings) != len(moments) {
		return 0, false
	}
	want := map[int]bool{}
	for _, m := range moments {
		want[m.CandidateID] = true
	}
	total := 0
	for _, r := range body.Ratings {
		if !want[r.CandidateID] || r.Score < 1 || r.Score > 5 {
			return 0, false
		}
		delete(want, r.CandidateID)
		total += r.Score
	}
	return float64(total) / float64(len(moments)), true
}
