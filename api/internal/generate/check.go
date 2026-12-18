package generate

import (
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"unicode/utf8"
)

const (
	PromptVersion  = "speeches-1"
	maxSpeechRunes = 400
	maxTitleRunes  = 60
	maxCaptionRune = 240
	maxPersonality = 400
	momentCount    = 5
)

type Award struct {
	OK    bool           `json:"ok"`
	Value map[string]any `json:"value"`
}

type Candidate struct {
	ID     int    `json:"id"`
	Author string `json:"author"`
	Time   int64  `json:"time"`
	Text   string `json:"text"`
}

type Input struct {
	Members    []string
	Awards     map[string]Award
	Candidates []Candidate
}

type Moment struct {
	CandidateID int    `json:"candidateId"`
	Title       string `json:"title"`
	Caption     string `json:"caption"`
}

type Output struct {
	PromptVersion   string            `json:"promptVersion"`
	Speeches        map[string]string `json:"speeches"`
	Moments         []Moment          `json:"moments"`
	Personality     string            `json:"personality"`
	Usage           Usage             `json:"-"`
	SelectionFailed bool              `json:"-"`
	Prompted        Input             `json:"-"`
}

func okLength(s string, max int) bool {
	n := utf8.RuneCountInString(strings.TrimSpace(s))
	return n > 0 && n <= max
}

func (in Input) awardKeys() []string {
	var keys []string
	for k, a := range in.Awards {
		if a.OK {
			keys = append(keys, k)
		}
	}
	sort.Strings(keys)
	return keys
}

func Check(raw []byte, in Input) (Output, []string) {
	var got struct {
		Speeches    map[string]string `json:"speeches"`
		Moments     []Moment          `json:"moments"`
		Personality string            `json:"personality"`
	}
	if json.Unmarshal(raw, &got) != nil {
		got.Speeches, got.Moments, got.Personality = nil, nil, ""
	}
	out := Output{PromptVersion: PromptVersion, Speeches: map[string]string{}}
	var fallbacks []string

	for _, key := range in.awardKeys() {
		if s := got.Speeches[key]; okLength(s, maxSpeechRunes) {
			out.Speeches[key] = strings.TrimSpace(s)
			continue
		}
		out.Speeches[key] = speechTemplate(key, in.Awards[key].Value)
		fallbacks = append(fallbacks, "speech:"+key)
	}

	byID := map[int]Candidate{}
	for _, c := range in.Candidates {
		byID[c.ID] = c
	}
	used := map[int]bool{}
	for _, m := range got.Moments {
		if len(out.Moments) == momentCount {
			break
		}
		if _, known := byID[m.CandidateID]; known && !used[m.CandidateID] && okLength(m.Title, maxTitleRunes) && okLength(m.Caption, maxCaptionRune) {
			used[m.CandidateID] = true
			out.Moments = append(out.Moments, Moment{m.CandidateID, strings.TrimSpace(m.Title), strings.TrimSpace(m.Caption)})
		}
	}
	for _, c := range in.Candidates {
		if len(out.Moments) == momentCount {
			break
		}
		if !used[c.ID] {
			used[c.ID] = true
			out.Moments = append(out.Moments, momentTemplate(c))
			fallbacks = append(fallbacks, fmt.Sprintf("moment:%d", c.ID))
		}
	}

	if okLength(got.Personality, maxPersonality) {
		out.Personality = strings.TrimSpace(got.Personality)
	} else {
		out.Personality = personalityTemplate(in)
		fallbacks = append(fallbacks, "personality")
	}
	return out, fallbacks
}
