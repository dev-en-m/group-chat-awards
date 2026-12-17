package generate

import (
	"fmt"
	"strings"
)

func num(v map[string]any, key string) string {
	f, ok := v[key].(float64)
	if !ok {
		return "many"
	}
	s := fmt.Sprintf("%.0f", f)
	for i := len(s) - 3; i > 0 && s[i-1] != '-'; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s
}

func text(v map[string]any, key, or string) string {
	if s, ok := v[key].(string); ok && s != "" {
		return s
	}
	return or
}

func speechTemplate(key string, v map[string]any) string {
	name := text(v, "name", "Someone")
	switch key {
	case "yearInNumbers":
		return fmt.Sprintf("%s messages and %s words, on %s days. The busiest day was %s, with %s messages.", num(v, "messages"), num(v, "words"), num(v, "activeDays"), text(v, "busiestDay", "one big day"), num(v, "busiestDayMessages"))
	case "topTalker":
		top := "Someone"
		if r, ok := v["ranking"].([]any); ok && len(r) > 0 {
			if first, ok := r[0].(map[string]any); ok {
				top = text(first, "name", top)
				return fmt.Sprintf("%s sent %s messages. Nobody else came close.", top, num(first, "value"))
			}
		}
		return top + " talked the most. Nobody else came close."
	case "nightOwl":
		return fmt.Sprintf("%s sent %s messages between midnight and 05:00, the latest at %s. Sleep is a suggestion.", name, num(v, "count"), text(v, "latest", "very late"))
	case "comedian":
		return fmt.Sprintf("%s made the group laugh %s times within 2 minutes. Good timing.", name, num(v, "count"))
	case "fastestReplier":
		return fmt.Sprintf("%s replies in %s seconds, typically. Faster than the blue ticks.", name, num(v, "medianSeconds"))
	case "conversationStarter":
		return fmt.Sprintf("%s spoke first after 6 hours of silence %s times. Someone has to.", name, num(v, "count"))
	case "ghost":
		return fmt.Sprintf("%s was silent for %s days, then came back like nothing happened.", name, num(v, "days"))
	case "essayWriter":
		return fmt.Sprintf("%s writes %s words in an average message. The group average is %s.", name, num(v, "averageWords"), num(v, "groupAverageWords"))
	case "voiceNoteChampion":
		return fmt.Sprintf("%s sent %s voice notes this year. We recommend 2x speed.", name, num(v, "count"))
	case "emojiOfTheYear":
		return fmt.Sprintf("%s was sent %s times this year, and %s sent %s of them.", text(v, "emoji", "One emoji"), num(v, "count"), text(v, "topSender", "someone"), num(v, "topSenderCount"))
	case "peakHour":
		return fmt.Sprintf("The group comes alive at %s:00, with %s messages in that hour all year.", num(v, "hour"), num(v, "count"))
	}
	return "This award is yours. The numbers do not lie."
}

func momentTemplate(c Candidate) Moment {
	quote := strings.TrimSpace(c.Text)
	if r := []rune(quote); len(r) > 120 {
		quote = string(r[:120]) + "…"
	}
	return Moment{CandidateID: c.ID, Title: "A moment worth keeping", Caption: fmt.Sprintf("%s wrote: %q", c.Author, quote)}
}

func personalityTemplate(in Input) string {
	return fmt.Sprintf("%d people, 1 group chat, and a year of messages that nobody wants to scroll back through.", len(in.Members))
}
