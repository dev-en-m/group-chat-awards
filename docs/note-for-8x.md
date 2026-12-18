# Note for 8x

Group Chat Awards 2026 turns a WhatsApp group chat into a year-end awards story. It is live and works end to end in Stripe test mode.

- Live site: https://awards.devendram.com
- Code: https://github.com/dev-en-m/group-chat-awards
- Architecture and privacy rules: [README](../README.md). Decisions: [decisions](decisions.md).

## The idea

**What it is.** You export a WhatsApp group chat and drop it in. In under a minute, you get a "Wrapped"-style awards story about your friends: who talks most, who is up at 3 a.m., who replies fastest. Paid users also get funny speeches, 5 moments of the year and a share link.

**Who it is for.** Friend groups, college batches, flatmates, trip groups and family groups. These are people aged 18 to 35 who share year-end recaps on Instagram. India is the first market, because WhatsApp is where Indian groups live.

**Why now.**
- The year ends in 2 weeks. People already expect a year-end recap from Spotify and Instagram, but no app makes one for their group chat.
- Language models can now write a funny speech for about $0.001 a report. That makes a low one-time price possible.
- People do not trust apps with private chats. Here, the browser reads the chat. The server and the model see only coded names, like "Member A". Privacy is the reason a user says yes.

## The user journey

1. **Landing page.** The user sees an example story and one promise: "Your chat never leaves your browser."
2. **Try or upload.** The user tries a sample chat, or exports their own chat. The page shows the export steps for Android and iPhone.
3. **Moment of value, in under a minute.** The browser counts the chat. The user taps through 3 free award cards, like Instagram stories. The numbers are real and the winners are their friends.
4. **Paywall.** The other awards show blurred, with the winners hidden.
5. **Unlock.** A consent page shows exactly what the server gets. Then the user signs in and pays with Stripe Checkout.
6. **Full story.** The user gets all awards with speeches, the 5 moments and images without a watermark.
7. **Share.** The user hides any card they do not want friends to see, then sends one link to the group.

## Monetisation

- **Price:** a one-time payment of ₹99 in India, or $2.99 in other countries. The country sets the price. There is no subscription, because year-end awards happen once a year.
- **Paywall position:** after the 3 free awards. The user has just laughed at their friends and knows more winners exist. The blurred cards make the user curious, and curiosity sells the unlock.
- **Why users pay:** the price is an impulse buy, like 1 coffee. The result is about people they love, and it gives the user something to post to the group. One person pays and the whole group enjoys it.
- **Margin:** the AI costs about $0.001 (about ₹0.10) for each report. That is about 0.04% of the price. Stripe fees are the main cost. The sample chat never calls the model, and each user can make at most 10 reports a day.

## Getting the first 100 paying users

The target is 100 payments between 20 December and 5 January, when people look back on their year. I expect a paywall conversion of 5% or more. At 5%, 100 payments need about 2,000 users who finish the free awards. This is a target, not measured data: payments are in test mode today.

1. **My own groups first (about 10 to 20 payments).** I run the awards on my own college, family and friend groups and post the stories there. Each group that sees a share link has members with their own groups.
2. **Ask early users to share (the main channel).** The share link is the growth loop. It shows the full story and a "Make your own" button. I ask each paying user to send the link to the group. A free sample on the landing page turns those visitors into the next buyers.
3. **Short videos.** I post 10 to 15 Instagram Reels and YouTube Shorts that use the sample chat ("Our group chat awards are out"). There is no real chat on screen. I also ask 5 to 10 small meme and college creators to post their own group's story, and I give them free unlocks.
4. **Communities.** I post in college WhatsApp and Telegram groups, on Reddit (r/india, r/IndianTeenagers, city subreddits) and on X, at year end and on New Year's Eve.
5. **Measure and fix each week.** PostHog shows where users stop: at upload, at the paywall or at sign-in. I fix the worst step first, for example clearer export steps or a lower price test.

## Try it in 5 minutes

1. Open the site and click **Try a sample chat**. You see 3 free awards in under a minute.
2. Continue to the paywall. Sign in (WorkOS) and pay with the Stripe test card `4242 4242 4242 4242`, any future date, any 3 digits.
3. Wait a few seconds. The page says the speeches are ready.
4. Click **Watch all awards**. Hide one card, then create a share link and open it in a private window. The hidden card is missing from the link.

## What to look at

- **Privacy by design.** The browser parses the chat and counts the awards. The server and the model get only coded data (`Member A`), with links, emails and phone numbers removed. The share link keeps the real names after the `#` sign, which a server never receives.
- **Payments.** A signed Stripe webhook is idempotent: the same event twice writes one payment. One database transaction writes the event, the payment and the status.
- **A model that cannot break the page.** The server checks every field of the model answer against a schema. A template with the real numbers replaces a bad field. A moderation check, a 20-second limit and 1 retry guard the call.
- **Observability.** Each model call sends a Langfuse trace (the generation, its model, its time, and a warning event that lists the fields that fell back). A thumbs up or down on the speeches becomes a score on the same trace. A trace also holds the exact prompt that we send to OpenAI and the final output. The prompt holds coded data only: codes like "Member A" and up to 120 messages (the model picks the best 40 first, with a cap for each author), cut to 200 characters. It never holds a real name.
- **Tests.** Go unit tests, database tests against real Postgres in CI, Vitest tests, and Playwright smoke tests in their own profile.

## How AI was used

- **In the product:** a first OpenAI call picks the best 40 of up to 120 messages. A second call writes the speeches, 5 moments and a group personality, from coded data only. Winners and numbers come from plain code, not from the model.
- **The sample chat** uses a stored model output, so reviewers can test the full flow without a model call.
- **To build it:** the author built the project with Claude Code in a step-by-step session. The author typed the chat parser, the award rules and the privacy layer, and approved every commit, merge and release.

## Known limits

- Stripe runs in test mode. No real money moves.
- The frontend runs on the Vercel Hobby plan, which is for non-commercial use. A commercial launch needs a paid plan.
- "Download image" is on the desktop layout only. Phones hide the side panel.
- There are no real users yet, so the conversion numbers above are targets, not data.
