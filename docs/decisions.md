# Decisions

Short answers to "why is it like this?".

## Privacy and data
- The browser codes names (`Member A`, most active first). The server and the model never see a real name.
- Text cleaning order: links, emails, names, mentions, phones. Text is cut to 200 characters after cleaning. At most 40 candidate messages.
- All time columns are `bigint` Unix seconds. The browser uses milliseconds and converts before it sends.
- The share link holds the code-to-name map after `#`, so the server never gets it.
- One share link for each report. A new link revokes the old one. A link lasts 30 days.
- The server removes hidden cards before it answers a share request. A hidden award becomes a skipped award.

## Awards
- Ties go to the highest value, then names A to Z.
- Fastest replier needs at least 10 replies and uses the median.
- A group of 2 skips Comedian and Ghost.
- Emoji are counted as grapheme clusters (`Intl.Segmenter`).
- Voice notes are found only in iPhone exports and in Android exports with media.
- A chat with fewer than 50 messages or fewer than 2 people is "too small".

## API
- The HTTP package is `internal/httpapi` (not `internal/http`, to avoid a clash with `net/http`).
- Handlers use a `Deps` struct, so tests pass fakes.
- sqlc output is committed.
- Request time limit is 60 seconds (room for a 20-second model call plus 1 retry).
- No `pool_max_conns` in `DATABASE_URL`, because goose reads the same address and refuses it.
- Sign-in uses a signed cookie with no sessions table. WorkOS also keeps a session, so sign-out ends both.
- `return_to` may point only to the frontend or the API (no open redirect).

## Payments
- Stripe is called with plain HTTP and our own signature check. No SDK.
- The price follows the buyer's country from `x-vercel-ip-country`: `IN` gives ₹99, all else $2.99. Stripe adaptive pricing is off, so the price stays what we set.
- The webhook writes the event id, the payment and the `paid` status in one transaction. A repeated event changes nothing. A late event never moves `generated` back to `paid`.
- An unknown report answers 200 (no retries for days). A database error answers 500 (Stripe retries).
- The Stripe keys are optional at start. Checkout answers 503 until they are set.

## Model
- Provider: OpenAI with a strict JSON schema. The model name comes from `OPENAI_MODEL`.
- The server checks every field alone. A template that holds the real numbers replaces a bad field.
- A moderation check runs on the finished text. A flag or a moderation error gives all templates.
- A user may generate for 10 reports each day (counted in Postgres).
- A sample report sends the stored sample output to the server. The server checks it with the same code and never calls the model.
- Prompt version `speeches-1` is stored with each result.

## Observability
- Langfuse gets traces through its OpenTelemetry endpoint and scores through its scores endpoint, with plain HTTP and no SDK. Langfuse Cloud shut down the old ingestion events for traces on 16 November 2026.
- A trace holds counts, the model name, the prompt version and the fallback list. It also holds the full prompt and the final output, so we can debug a bad speech.
- This makes Langfuse a second company that sees coded chat text, next to OpenAI. The text is already coded, so it holds no real name. Langfuse must be on the privacy page.
- The trace id comes from a hash of the report id, so a thumbs score finds its trace without a new database column.
- Each trace and each score carries an environment tag from `LANGFUSE_ENVIRONMENT`. Local uses `development`. The server uses `production`. Langfuse filters by this tag, so one project is enough.
- A stored sample output is not traced, because no model ran.
- Telemetry runs in the background and never changes the answer. Without keys it does nothing.

## Frontend
- Next.js is pinned to 16.5.2. Vitest is v5 with `@types/node` 22.
- The report is kept in IndexedDB: key `pending` before sign-in, then `report:<id>`.
- Pages stay alive with React `<Activity>`, so flows reset when hidden.
- Image download is made in the browser with `html-to-image`. It has no watermark and is off for hidden cards.

## Delivery
- `main` is for releases only. Only `main` builds on Vercel.
- Playwright smoke tests live in their own project, so they run alone.

## Moment candidates (prompt v3)
- The browser sends a wide pool of up to 120 candidate messages. A first model call picks the best 40. A second call writes the speeches and the 5 moments from those 40. Prompt version `speeches-3`.
- The code keeps at most about one fair share plus 1 from one author (for 8 authors, 6 of the 40). Slots that the cap frees are filled from the rest of the pool. Without the cap, prompt v2 lowered author variety from 0.68 to 0.49.
- If the first call fails or gives fewer than 5 known ids, the server takes 40 messages spaced evenly over the pool, and the trace shows a selection failure.
- A pool of 40 or less skips the first call, and the version stays `speeches-1`. This is how we compare the prompts on one dataset.
- The model now sees about three times more coded chat text. The consent page says "up to 120 messages". The text is coded and cleaned like before.

## How we compared the prompts
- A Langfuse dataset `sample-chats` holds 6 chats cut from the sample chat (300 to 6,230 messages). `go run ./cmd/eval -run NAME [-wide] [-judge]` sends each item through the generator and links the traces to an experiment with OpenTelemetry attributes (Langfuse Cloud removed the dataset-run endpoints in November 2026). The runs use the environment tag `evaluation`.
- Scores for each item: the share of fields written by the model, moderation, latency, tokens, author variety of the moments, and an optional judge rating. The judge is a second model (`gpt-4o`, temperature 0). It rates each moment from 1 to 5 and does not see the prompt version.
- Result, mean of 3 runs: judge rating 3.40 for v1 and 3.64 for v3. v3 uses about 2.2 times the input tokens, with the same latency. One judge model and one sample chat is a small basis, so the gain is small but consistent.

## Page-view analytics
- Vercel Web Analytics counts page views. It uses no third-party cookies. It sees the page URL, referrer, country and region, browser and device. It never sees a chat.
- A share link holds the name map after `#`, and its path holds the share code. The `beforeSend` function (`web/lib/analytics/cleanUrl.ts`) cuts the fragment and the query, and turns `/s/<code>` into `/s/[code]` and `/report/<id>` into `/report/[id]`, before the event leaves the browser. A URL that cannot be read drops the event.
- Checked in development: the payload holds only the cleaned URL (`o` and `dp`). Check it again on the live site after the first deploy.
- Limit: the referrer is added by the script and `beforeSend` cannot change it. A browser removes the `#` part from a referrer, but the path can still hold a code if a visitor moves from a share page to another page of ours.
- The free Hobby plan allows 50,000 events a month.

## Product analytics (PostHog)
- 14 events follow the user journey: `landing_viewed`, `sample_started`, `upload_started`, `parse_succeeded`, `parse_failed`, `free_awards_completed`, `paywall_viewed`, `consent_accepted`, `sign_in_started`, `signed_in`, `checkout_started`, `payment_succeeded`, `speeches_generated`, `share_created`. Vercel Analytics counts page views. PostHog counts the product steps. They do not overlap much.
- The rule is "events and counts only, never names or text". The `track` function (`web/lib/analytics/track.ts`) has typed properties, and a guard drops any property that is not a number, a boolean or one of a fixed list of words (device, failure reason, currency, size bucket). A name or a message cannot get in by mistake.
- PostHog adds `$current_url`, `$pathname` and `$referrer` to every event. The `before_send` hook (`web/lib/analytics/posthogClean.ts`) cleans them with the same rules as Vercel Analytics: no `#` part, no query, `/s/[code]`, `/report/[id]`. A URL that cannot be read is removed.
- Autocapture, session recording, surveys, feature flags and automatic page views are off. The browser keeps the id in local storage. `identify` uses our user id, never the email.
- With no `NEXT_PUBLIC_POSTHOG_KEY`, nothing starts. `NEXT_PUBLIC_POSTHOG_HOST` defaults to `https://us.i.posthog.com`. `NEXT_PUBLIC_POSTHOG_TEST=1` turns off PostHog's bot filter, for the smoke test only.
- `signed_in` fires once for each browser tab session when the session check succeeds, so it also counts users who were already signed in. `payment_succeeded` fires in the browser when the report page sees the paid status. A user who closes the tab first is missed, and the server webhook would be the exact source.
- The optional price flag is not built. It needs more traffic, and it would have to change the amount that Stripe charges.
- We keep the PostHog default, so PostHog stores the visitor IP address on each event, and we get country and city from it. This is a choice. The IP is personal data. The privacy text for visitors must say that PostHog sees it, and a deletion request must reach PostHog too. The project setting "Discard client IP data" would remove it.
- `SMOKE_POSTHOG=1` runs a smoke test with a fake key and host. It checks the events and that no author name, share code, query or `#` part appears.
