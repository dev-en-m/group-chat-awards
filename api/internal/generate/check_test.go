package generate

import (
	"encoding/json"
	"strings"
	"testing"
)

func input() Input {
	var awards map[string]Award
	json.Unmarshal([]byte(`{
	  "topTalker":{"ok":true,"value":{"ranking":[{"name":"Member A","value":1559}],"share":0.25}},
	  "nightOwl":{"ok":true,"value":{"name":"Member B","count":261,"latest":"04:11"}},
	  "ghost":{"ok":false,"skip":"small group"}
	}`), &awards)
	cands := []Candidate{{ID: 1, Author: "Member A", Text: "Goa is official"}, {ID: 2, Author: "Member B", Text: "Who books the hotel?"}, {ID: 3, Author: "Member C", Text: "I missed the train"}}
	return Input{Members: []string{"Member A", "Member B", "Member C"}, Awards: awards, Candidates: cands}
}

const goodAnswer = `{"speeches":{"topTalker":"Member A talks a lot. 1,559 messages.","nightOwl":"Member B never sleeps."},
 "moments":[{"candidateId":1,"title":"Goa is on","caption":"It was official."},{"candidateId":2,"title":"The hotel","caption":"Nobody booked."},{"candidateId":3,"title":"The train","caption":"Missed it."}],
 "personality":"Loud on Sundays."}`

func TestCheckKeepsAGoodAnswer(t *testing.T) {
	out, fb := Check([]byte(goodAnswer), input())
	if len(fb) != 0 {
		t.Fatalf("fallbacks = %v; want none", fb)
	}
	if out.Speeches["topTalker"] != "Member A talks a lot. 1,559 messages." || len(out.Moments) != 3 || out.Personality != "Loud on Sundays." {
		t.Fatalf("out = %+v", out)
	}
	if _, ok := out.Speeches["ghost"]; ok {
		t.Fatal("a skipped award must not get a speech")
	}
}

func TestCheckReplacesEachBadField(t *testing.T) {
	cases := map[string]string{
		"not json":          `nope`,
		"empty object":      `{}`,
		"empty speech":      `{"speeches":{"topTalker":"  ","nightOwl":"ok"},"moments":[],"personality":"p"}`,
		"too long speech":   `{"speeches":{"topTalker":"` + strings.Repeat("x", 401) + `","nightOwl":"ok"},"moments":[],"personality":"p"}`,
		"unknown candidate": `{"speeches":{},"moments":[{"candidateId":99,"title":"t","caption":"c"}],"personality":"p"}`,
		"duplicate moment":  `{"speeches":{},"moments":[{"candidateId":1,"title":"t","caption":"c"},{"candidateId":1,"title":"t","caption":"c"}],"personality":"p"}`,
		"empty title":       `{"speeches":{},"moments":[{"candidateId":1,"title":"","caption":"c"}],"personality":"p"}`,
		"personality long":  `{"speeches":{},"moments":[],"personality":"` + strings.Repeat("x", 401) + `"}`,
		"wrong type":        `{"speeches":"text","moments":5,"personality":7}`,
	}
	for name, raw := range cases {
		out, _ := Check([]byte(raw), input())
		for _, key := range []string{"topTalker", "nightOwl"} {
			if s := out.Speeches[key]; strings.TrimSpace(s) == "" || len([]rune(s)) > 400 {
				t.Errorf("%s: speech %s = %q; want a usable template", name, key, s)
			}
		}
		if len(out.Moments) != 3 {
			t.Errorf("%s: moments = %d; want all 3 candidates used", name, len(out.Moments))
		}
		seen := map[int]bool{}
		for _, m := range out.Moments {
			if seen[m.CandidateID] || m.Title == "" || m.Caption == "" {
				t.Errorf("%s: bad moment %+v", name, m)
			}
			seen[m.CandidateID] = true
		}
		if p := out.Personality; p == "" || len([]rune(p)) > 400 {
			t.Errorf("%s: personality = %q", name, p)
		}
	}
}

func TestCheckListsOnlyTheFieldsThatFellBack(t *testing.T) {
	_, fb := Check([]byte(`{"speeches":{"topTalker":"fine"},"moments":[{"candidateId":1,"title":"t","caption":"c"},{"candidateId":2,"title":"t","caption":"c"},{"candidateId":3,"title":"t","caption":"c"}],"personality":"p"}`), input())
	if len(fb) != 1 || fb[0] != "speech:nightOwl" {
		t.Fatalf("fallbacks = %v; want [speech:nightOwl]", fb)
	}
}

func TestMomentsAreCappedAtFive(t *testing.T) {
	in := input()
	in.Candidates = nil
	var ms []string
	for i := 1; i <= 7; i++ {
		in.Candidates = append(in.Candidates, Candidate{ID: i, Author: "Member A", Text: "text"})
		ms = append(ms, `{"candidateId":`+string(rune('0'+i))+`,"title":"t","caption":"c"}`)
	}
	out, _ := Check([]byte(`{"speeches":{},"moments":[`+strings.Join(ms, ",")+`],"personality":"p"}`), in)
	if len(out.Moments) != 5 {
		t.Fatalf("moments = %d; want 5", len(out.Moments))
	}
}

func TestTemplatesCoverEveryAward(t *testing.T) {
	in := Input{Members: []string{"Member A", "Member B"}, Awards: map[string]Award{}}
	for key, v := range map[string]string{
		"yearInNumbers":       `{"messages":6228,"words":26720,"activeDays":349,"members":8,"busiestDay":"7 June","busiestDayMessages":45}`,
		"topTalker":           `{"ranking":[{"name":"Member A","value":1559}],"share":0.25}`,
		"nightOwl":            `{"name":"Member B","count":261,"latest":"04:11"}`,
		"comedian":            `{"name":"Member E","count":391,"rate":0.5}`,
		"fastestReplier":      `{"name":"Member A","medianSeconds":32}`,
		"conversationStarter": `{"name":"Member C","count":229}`,
		"ghost":               `{"name":"Member G","days":40,"from":1,"to":2}`,
		"essayWriter":         `{"name":"Member H","averageWords":37,"groupAverageWords":5}`,
		"voiceNoteChampion":   `{"name":"Member F","count":253}`,
		"emojiOfTheYear":      `{"emoji":"😂","count":330,"topSender":"Member D","topSenderCount":127}`,
		"peakHour":            `{"grid":[],"weekday":0,"hour":23,"count":898}`,
		"somethingNew":        `{}`,
	} {
		var val map[string]any
		json.Unmarshal([]byte(v), &val)
		in.Awards[key] = Award{OK: true, Value: val}
	}
	out, fb := Check(nil, in)
	if len(out.Speeches) != 12 || len(fb) < 12 {
		t.Fatalf("speeches = %d, fallbacks = %d", len(out.Speeches), len(fb))
	}
	if !strings.Contains(out.Speeches["topTalker"], "1,559") || !strings.Contains(out.Speeches["nightOwl"], "261") {
		t.Fatalf("templates must hold the real numbers: %q / %q", out.Speeches["topTalker"], out.Speeches["nightOwl"])
	}
}
