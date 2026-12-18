# Note for 8x

Group Chat Awards 2026 turns a WhatsApp group chat into a year-end awards story. It is live and works end to end in Stripe test mode.

- Live site: https://awards.devendram.com
- Code: https://github.com/dev-en-m/group-chat-awards
- Architecture and privacy rules: [README](../README.md). Decisions: [decisions](decisions.md).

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

- **In the product:** one OpenAI call writes the speeches, 5 moments and a group personality, from coded data only. Winners and numbers come from plain code, not from the model.
- **The sample chat** uses a stored model output, so reviewers can test the full flow without a model call.
- **To build it:** the author built the project with Claude Code in a step-by-step session. The author typed the chat parser, the award rules and the privacy layer, and approved every commit, merge and release.

## Known limits

- Stripe runs in test mode. No real money moves.
- The frontend runs on the Vercel Hobby plan, which is for non-commercial use. A commercial launch needs a paid plan.
- "Download image" is on the desktop layout only. Phones hide the side panel.
- PostHog analytics is not built.
