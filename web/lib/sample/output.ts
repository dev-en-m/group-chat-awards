import type { ModelOutput } from "../ai/types";

// The stored model output for the sample chat "Goa Trip Gang" (public/sample/goa-trip-gang.txt).
// The sample costs nothing, needs no server call and can never fail. Names are codes, like a real reply;
// the browser puts the real names back. The numbers come from computeAwards() on the sample chat.
export const SAMPLE_OUTPUT: ModelOutput = {
  promptVersion: "sample-1",
  speeches: {
    yearInNumbers:
      "6,228 messages and 26,720 words, and the group was active on 349 days. The busiest day was 7 June, with 45 messages. That is a lot of planning for a trip that keeps not happening.",
    topTalker:
      "Member A sent 1,559 messages, a quarter of everything this group said. Member B came second with 1,029. It was not close.",
    nightOwl:
      "Member B sent 261 messages between midnight and 05:00, the latest at 04:11. For Member B, sleep is a suggestion, not a rule.",
    comedian:
      "391 of Member E's messages got a laugh within 2 minutes. That is more than half of everything Member E sent. Most comedians would love that rate.",
    fastestReplier:
      "Member A replies in 32 seconds, typically. That is faster than the blue ticks. We have 1 question: is there a job in between?",
    conversationStarter:
      "Member C was the first to speak after 6 hours of silence 229 times. Usually with 'good morning'. Always with full confidence.",
    ghost:
      "Member G sent nothing for 40 days, from 2 June to 12 July, then came back with 'hey guys what did I miss'. Everything, Member G. Everything.",
    essayWriter:
      "Member H writes 37 words in an average message. The group average is 5. The group replies to the essays with 'ok'.",
    voiceNoteChampion:
      "Member F sent 253 voice notes this year. At a minute each, that is more than 4 hours of Member F. We recommend 2x speed.",
    emojiOfTheYear:
      "😂 was sent 330 times this year, and Member D sent 127 of them. Mostly after Member D's own jokes.",
    peakHour:
      "Sunday at 23:00 is when this group comes alive: 898 messages in that hour, all year. Monday morning is very sorry.",
  },
  moments: [
    {
      candidateId: 1341,
      title: "Goa is official",
      caption:
        "14 March: Member A made it official. Goa, 14 to 17 May, and everyone pays by Friday.",
    },
    {
      candidateId: 1346,
      title: "The hotel with no roof",
      caption:
        "Member B offered to book the hotel. Member E reminded everyone what happened last time.",
    },
    {
      candidateId: 2428,
      title: "The train left without us",
      caption:
        "14 May, 06:30. All 8 of you missed the train. Your bags did not.",
    },
    {
      candidateId: 3446,
      title: "The ghost returns",
      caption:
        "After 40 days of silence, Member G asked what they missed. Member A had the only possible answer.",
    },
    {
      candidateId: 5259,
      title: "The biryani incident",
      caption:
        "Member D cooked biryani for the first time. The fire alarm is now Member D's biggest fan.",
    },
  ],
  personality:
    "Loud on Sundays, quiet on Monday mornings, and always 3 messages away from a trip that never quite happens. 8 people, 6,228 messages, 1 group that never left.",
};
