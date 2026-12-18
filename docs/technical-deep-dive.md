# Group Chat Awards 2026: technical deep dive

This guide explains how the product works, from the browser to the server. It is for developers who join the project.
Every fact here comes from the code. File paths are real. Open each file while you read.

---

## 1. The 10-point summary

1. **Problem:** friends want a fun year-end "awards" story from their WhatsApp group chat. But a chat is private.
2. **Idea:** the browser reads the chat and counts the awards. The server never gets the file and never gets a real name.
3. **Free part:** 3 awards and a story player. No sign-in needed.
4. **Paid part:** ₹99 in India, $2.99 elsewhere. It unlocks the other awards, model-written speeches, 5 moments, images without a watermark, and one share link.
5. **What the server gets:** "coded data". Names become `Member A`, `Member B`. Text is cleaned. At most 120 short messages.
6. **What the model does:** it writes speeches, picks 5 moments and writes a group personality. It never counts. Plain code counts.
7. **Real names come back in the browser.** The code book (`Member A` → real name) stays in the browser. A share link holds it after the `#` sign, which a browser never sends to a server.
8. **Payment:** Stripe Checkout. A signed, idempotent webhook marks the report as paid.
9. **Quality loop:** Langfuse traces, thumbs scores, a dataset and an eval with a judge model. This is how we chose prompt `speeches-3`.
10. **Delivery:** Go API in one Docker container (server, nginx), Next.js on Vercel, GitHub Actions for tests and deploy.

---

## 2. The big picture

```mermaid
flowchart TB
  subgraph Browser
    F[Chat file .txt or .zip] --> W[Web Worker: parse + count awards]
    W --> S[Story player: 3 free awards]
    W --> P[buildPayload: code names, clean text, pick candidates]
    IDB[(IndexedDB: real chat + awards + names)]
    W --> IDB
  end
  P -- coded data only --> API
  subgraph Server
    API[Go API: chi] --> PG[(Postgres 17)]
    API --> STR[Stripe]
    API --> OAI[OpenAI]
    API --> LF[Langfuse]
    API --> WOS[WorkOS]
  end
  Browser --> VA[Vercel Analytics]
  Browser --> PH[PostHog]
  STR -- webhook --> API
```

**Two trust zones.**
- Browser zone: sees real names and the full chat.
- Server zone: sees only codes.

**Three kinds of data.**

| Data | Where it lives | Has real names? |
|---|---|---|
| Full chat, awards with real names, code book | Browser (memory and IndexedDB) | Yes |
| Coded stats, 120 coded candidates, model result | Postgres | No |
| Prompt and output | OpenAI and Langfuse | No (coded) |

---

## 3. The user journey, step by step

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant A as Go API
  participant S as Stripe
  participant O as OpenAI
  U->>B: Drop chat file
  B->>B: Worker parses, counts awards
  B->>U: 3 free cards
  U->>B: Click "unlock"
  B->>B: Save report in IndexedDB (key "pending")
  B->>A: GET /v1/me
  A-->>B: 401 (not signed in)
  B->>A: Sign in with WorkOS (/auth/login)
  A-->>B: Session cookie (30 days)
  B->>A: POST /v1/reports (coded payload)
  A-->>B: report id
  B->>A: POST /v1/reports/{id}/checkout
  A->>S: Create Checkout session
  S-->>B: Pay page
  S->>A: Webhook checkout.session.completed
  A->>A: One transaction: event, payment, status=paid
  B->>A: Poll GET /v1/reports/{id} until paid
  B->>A: POST /v1/reports/{id}/generate
  A->>O: Select 40 of 120, then write speeches
  A-->>B: Speeches, moments, personality
  B->>B: Put real names back, play paid story
  B->>A: POST /v1/reports/{id}/share
  A-->>B: code
  B->>U: Link /s/CODE#names
```

Report status in the database moves in one direction: `created` → `paid` → `generated`.

---

## 4. Frontend (folder `web/`)

Next.js 16.5.2 (pinned), React, Tailwind, Vitest, Playwright.

### 4.1 Pages (`web/app/`)

| Route | Purpose |
|---|---|
| `/` | Landing page. Sample cards. "Try a sample chat". |
| `/upload` | Drop zone, export steps by device, processing screen. |
| `/awards` | Story player with the free cards and the paywall. |
| `/paywall` | Blurred winners, price. |
| `/consent` | Tells the user what the server gets ("up to 120 messages"). |
| `/overview` | "My reports" for a signed-in user. |
| `/report/[id]` | Paid report. Shows the confirming message, then the paid story. |
| `/s/[code]` | Public share page. Reads real names from the `#` fragment. |
| `/api/country` | Reads `x-vercel-ip-country` to choose the price. |
| `/dev/parse` | A developer test page for the parser. |

### 4.2 The parser (`web/lib/parser/parse.ts`)

- One regex `START` reads the start of every message line. It handles Android 24-hour, Android 12-hour, iPhone, and iPhone 12-hour formats.
- Pass 1 finds where messages start. A line with no timestamp belongs to the message before it.
- Pass 2 decides date order with `dayFirst()`. A first part over 12 must be a day. If no date tells, it picks day first.
- `classify()` marks each message: `text`, `media`, `voice`, `deleted`, `edited`, `system`. Voice is tested before media, because a voice file is also "file attached".
- It runs in a Web Worker (`worker.ts`, `client.ts`), so the page does not freeze. 100,000 messages took 126 ms in the worker.
- Failure reasons are clear: `empty_file`, `not_whatsapp_export`.

### 4.3 The awards (`web/lib/stats/awards.ts`)

All rules are in one object, `RULES`. Eleven pure functions, run by `computeAwards()` in the worker.

| Award | Rule |
|---|---|
| Year in numbers | messages, words, active days, busiest day |
| Top talker | most messages |
| Night owl | most messages from 00:00 to 04:59 |
| Comedian | message counts once if another person laughs within 2 minutes |
| Fastest replier | median gap to the previous message, gaps over 2 hours ignored, needs 10 replies |
| Conversation starter | first message after 6 hours of quiet |
| Ghost | longest silence of a member who was there from about the start to the end (30-day margin), at least 1 day |
| Essay writer | highest average words, needs 50 messages |
| Voice note champion | most voice notes |
| Emoji of the year | top emoji and its top sender |
| Peak hour | 7×24 grid, busiest weekday and hour |

Each function returns `{ ok: true, value }` or `{ ok: false, skip: "friendly reason" }`. A group of 2 skips Comedian and Ghost. The server never counts again.

### 4.4 The privacy layer (`web/lib/privacy/`)

This is the heart of the project. One function leaves the browser: `buildPayload()` in `payload.ts`.

1. `names.ts` → `codeNames()`: most active member is `Member A`. Ties go A to Z. Codes are stable between runs.
2. `clean.ts` → `cleanText()`. Order matters: links → emails → names (longest first, whole words only) → mentions → phones.
3. `candidates.ts` → `selectCandidates()`: three kinds, 40 each (wide pool, up to 120): messages that got the most laughs from others, the first message of the busiest bursts, the longest message of the busiest days. A candidate needs 3 or more words.
4. Text is cleaned first, then cut to 200 characters.
5. `codeValues()` swaps every award string that is a name for its code.

The result `{ members, stats, candidates }` is the whole payload. The code book stays behind.

### 4.5 Report storage in the browser (`web/lib/report/`)

- `current.ts`: the open report in memory, with a store so pages re-render (`useSyncExternalStore`).
- `saved.ts`: IndexedDB (`idb-keyval`). Key `pending` before sign-in. After the server saves it, the copy moves to `report:<serverId>`.
- Why IndexedDB: sign-in and checkout leave our site. The page that comes back has empty memory.
- `submit.ts`: `submitReport()` checks `/v1/me`. A 401 returns `"sign-in"`. Otherwise it builds the payload, posts it and moves the copy.

### 4.6 Story, share and payment

- `story/items.ts` builds the free cards. `story/paid.ts` builds the paid cards with `restoreNames()` on every model text.
- `share/link.ts`: `shareUrl(code, book)` = `SITE_URL/s/<code>#<base64url of the code book>`. `decodeNames()` reads it back on the share page. `restoreDeep()` puts names into any nested object.
- `payment/payment.ts`: `priceLabel()`, `startCheckout()`, and `waitForPaid()` (polls until the status is not `created`).
- `session/` and `Header.tsx`: the header knows if you are signed in. The logo goes to `/overview` when signed in.

### 4.7 Analytics (`web/lib/analytics/`)

- Vercel Analytics counts page views. `cleanUrl.ts` removes the `#` part and the query, and turns `/s/<code>` into `/s/[code]`.
- PostHog gets 14 events: `landing_viewed, sample_started, upload_started, parse_succeeded, parse_failed, free_awards_completed, paywall_viewed, consent_accepted, sign_in_started, signed_in, checkout_started, payment_succeeded, speeches_generated, share_created`.
- `track.ts` has typed props and a guard: only numbers, booleans and fixed words. `posthogClean.ts` is a `before_send` filter. Autocapture, session recording and flags are off. `identify` uses our user id, never the email.
- Without `NEXT_PUBLIC_POSTHOG_KEY`, it does nothing.

---

## 5. Backend (folder `api/`)

Go, chi v5, slog JSON logs, pgx v5, goose migrations, sqlc.

### 5.1 Start-up (`cmd/api/main.go`)

1. `config.Load()` reads the environment.
2. Build a `pgxpool`. Build `Deps` (every handler gets its parts from here, so tests pass fakes).
3. Stripe is wired only if `STRIPE_SECRET_KEY` is set. OpenAI only if `OPENAI_API_KEY`. Langfuse only if both keys are set. Missing parts answer `503` or do nothing.
4. The server stops cleanly on SIGTERM (10-second shutdown).

### 5.2 Routes (`internal/httpapi/router.go`)

Middleware order: `RequestID` → `RealIP` → request logger → `Recoverer` → 60-second `Timeout` → CORS (only our frontend origin, with credentials).

| Route | Handler | Notes |
|---|---|---|
| `GET /healthz` | `health` | checks the database |
| `GET /auth/login`, `/auth/callback`, `POST /auth/logout` | `auth.go` | WorkOS sign-in |
| `POST /webhooks/stripe` | `payments.go` | signature check |
| `GET /s/{code}` | `share.go` | public, `Cache-Control: no-store` |
| `GET /v1/me` | `auth.go` | needs session |
| `GET/POST /v1/reports`, `GET /v1/reports/{id}` | `reports.go` | owner only |
| `POST /v1/reports/{id}/checkout` | `payments.go` | creates Stripe session |
| `POST /v1/reports/{id}/generate` | `generate.go` | the model call |
| `POST /v1/reports/{id}/feedback` | `generate.go` | thumbs score |
| `POST/DELETE /v1/reports/{id}/share` | `share.go` | create, revoke |

### 5.3 Sign-in and session (`internal/auth`, `httpapi/auth.go`)

- `login` makes a random `state`, stores it in a 10-minute cookie with the `return_to`, and redirects to WorkOS.
- `callback` checks the state with `ConstantTimeCompare`, trades the code for the user, upserts the user, and sets the cookie.
- Cookie `awards_session` = `<userId>.<expiry>.<HMAC-SHA256 signature>`. No sessions table: only our server knows the secret. HttpOnly, Secure, SameSite Lax, domain `.awards.devendram.com`, 30 days.
- A second cookie keeps the WorkOS session id, so sign-out can end the WorkOS session too.
- `requireUser` middleware guards everything under `/v1`.
- `return_to` may point only to the frontend or the API (no open redirect).

### 5.4 Reports (`httpapi/reports.go`, `store/reports.go`)

`validate()` is the server's own privacy guard. It refuses:
- fewer than 2 or more than 300 members,
- a member that does not match `^Member [A-Z]{1,2}$`,
- stats that are not a JSON object,
- more than 120 candidates, an unknown author, or text over 200 characters,
- a body over 256 KB (`MaxBytesReader`), and unknown JSON fields (`DisallowUnknownFields`).

`Get` filters by user id. Another user's report gives `404`, the same as a missing one.

### 5.5 Payments (`httpapi/payments.go`, `internal/stripe`, `store/payments.go`)

- Price: `IN` → 9900 paise (₹99), else 299 cents ($2.99). The country comes from the browser's `/api/country` call.
- Checkout refuses a report that is not `created` (`409`).
- Webhook steps:
  1. Read at most 64 KB.
  2. `VerifySignature` (our own code, no Stripe SDK).
  3. Parse the event. Ignore any event that is not a paid checkout.
  4. `RecordPaid` runs **one transaction**: insert into `processed_webhook_events` (a repeat event inserts 0 rows and stops), insert the payment, mark the report paid.
- Unknown report → `200` (no retries for days). Database error → `500` (Stripe retries).

### 5.6 Generating speeches (`httpapi/generate.go`, `internal/generate`)

```mermaid
flowchart TD
  A[POST generate] --> B{status?}
  B -- created --> C[402 pay first]
  B -- generated --> D[Send stored result]
  B -- paid --> E{10 reports today?}
  E -- yes --> F[429]
  E -- no --> G{sample?}
  G -- yes --> H[Check stored sample output, no model call]
  G -- no --> I{candidates > 40?}
  I -- yes --> J[pick: model chooses best 40 + author cap]
  I -- no --> K[skip pick]
  J --> L[generate: speeches, moments, personality]
  K --> L
  L --> M[Check every field, template for bad ones]
  M --> N[Moderation on the finished text]
  N --> O[Save once, trace to Langfuse in background]
```

- **`select.go`** (`speeches-3`): the first call returns ids. `known()` keeps ids that exist. `limitPerAuthor()` caps each author at `ceil(40/authors)+1`, then refills from the rest of the pool. If the call fails or gives fewer than 5 ids, `spread()` takes 40 evenly spaced messages and the trace marks a selection failure.
- **`generator.go`**: system prompt rules (2–3 sentences, one real number from the data, tease kindly, use codes exactly). Strict JSON schema built from the awards that exist. 20-second timeout and 1 retry. Temperature 0.9.
- **`check.go`**: every field is checked alone. A speech must be 1–400 characters. A moment must have a known candidate id, used once, a title up to 60 and a caption up to 240. The personality up to 400. A bad field is replaced by a **template with the real numbers** (`templates.go`) and its name goes into the `fallbacks` list.
- **Moderation:** `omni-moderation-latest` runs on the full text. A flag or an error gives all templates.
- **`Save`** returns `false` if another request already saved. Then the handler sends the stored result. So a double click never writes twice.
- Version label: `speeches-1` (up to 40 candidates, no pick) or `speeches-3` (pick first).

### 5.7 Sharing (`httpapi/share.go`, `store/shares.go`)

- Needs status `generated`. Code = 16 random bytes in base64url. Lifetime 30 days. One link for each report. A new link revokes the old one.
- The browser sends `hiddenCards`. On a public request, `shareView()` turns each hidden award into `{"ok":false,"skip":"hidden"}`, deletes its speech, and removes hidden moments (`moment-<id>`). The hidden card never leaves the server.
- The real names are not in the API at all. They are in the `#` part of the link.

### 5.8 Database (`internal/store/migrations`)

| Table | Columns that matter |
|---|---|
| `users` | `id`, `workos_user_id` (unique), `email` |
| `reports` | `user_id`, `status` (check: created, paid, generated), `is_sample`, `stats` jsonb, `candidates` jsonb, `result` jsonb, `prompt_version`, `model`, time columns |
| `payments` | `report_id`, `stripe_session_id` (unique), `amount`, `currency` |
| `share_links` | `code` (PK), `report_id`, `hidden_cards text[]`, `expires_at`, `revoked_at` |
| `processed_webhook_events` | `stripe_event_id` (PK) |

All times are `bigint` Unix seconds. sqlc turns the `.sql` query files into Go code in `store/db/` (committed).

### 5.9 Telemetry (`internal/telemetry/langfuse.go`)

- Plain HTTP, no SDK. One OpenTelemetry span for each generation, to `/api/public/otel/v1/traces`.
- It holds model, prompt version, fallback list, counts, full prompt and output (coded), token use, user id, session id, and an environment tag (`development` or `production`).
- The trace id is a hash of the report id. A thumbs score (`/feedback`) finds its trace without a new column.
- It runs in the background with a 10-second limit. A failure only logs a warning. A stored sample is not traced.

### 5.10 Eval (`cmd/eval`, `internal/eval`)

- `go run ./cmd/eval -run NAME [-wide] [-judge] [-upload]`.
- Dataset `sample-chats`: 6 chats cut from the sample chat.
- Automatic scores: share of fields written by the model, moderation, latency, tokens, author variety.
- Judge (`gpt-4o`, temperature 0, blind to the prompt version) rates each moment 1–5.
- Result (mean of 3 runs): judge rating 3.40 (v1) vs 3.64 (v3). Input tokens about 2,300 vs 5,000. Same latency. Limits: one judge model, one sample chat, small sample.

---

## 6. Delivery and operations

- **Git flow:** `feature/*` from `develop` → PR into `develop` → release PR `develop` → `main` (merge commit). Never commit to `main`.
- **CI (`ci.yml`)** on every PR: Go `vet`, migrations on a clean Postgres 17, `go test ./...`; web lint, `tsc`, Vitest.
- **Deploy (`deploy.yml`)** on a push to `main` that changes `api/**`: run CI → build image → push to GHCR (`latest` + commit SHA) → SSH to the server → set `IMAGE_TAG` in `.env` → `docker compose pull && up -d` → prune old images.
- **Server:** one container, `mem_limit: 128m`, nginx in front (`api.awards.devendram.com`), shared Postgres, `.env` file for secrets.
- **Frontend:** Vercel builds `main` only. `NEXT_PUBLIC_*` values are fixed at build time, so a change needs a redeploy.
- **Tests:** Go unit tests, DB tests against real Postgres, Vitest, and Playwright smoke tests in a separate project (`npm run test:smoke`).

---

## 7. Design decisions and the reason for each

| Decision | Reason |
|---|---|
| Parse and count in the browser | The chat never leaves the device. No server cost. |
| Code names (`Member A`) | The server and the model never need a real name. |
| Code book in the share link `#` part | A browser never sends the fragment to a server. |
| Model writes text only, code counts | The model cannot get a number wrong. |
| Check every field, templates as fallback | A bad model answer never breaks the page. |
| Signed cookie, no sessions table | Simple. Only the server can sign. |
| Stripe by plain HTTP and own signature check | Fewer dependencies. Shows how the signature works. |
| Webhook in one transaction with an event table | Same event twice = one payment. |
| Two model calls (pick 40, then write) | A wider pool gives better moments for about 2× the input tokens. |
| Per-author cap on the pick | Without it, one chatty author took too many moments. |
| Langfuse by OpenTelemetry, no SDK | Fits Langfuse v4. Fewer dependencies. |
| Keep PostHog default IP storage | We want geo data. Names and text are never sent. |

---

## 8. Known limits and gaps

- **Sample basis is small.** The eval used one sample chat and one judge model.
- **Stripe is in test mode.** The note for 8x says so.
- **Observability gaps** (parked): no uptime alert, panics bypass the JSON log, handler logs have no request id, the share code appears in the request log path, no metrics, no Docker log rotation, no post-deploy health check.
- **Stale text in the repo:** `docs/decisions.md` still says "At most 40 candidate messages" in the Privacy section. The migration comment for `reports.candidates` says "at most 40". The code allows 120. Fix these in a small docs PR.
- **Vercel Analytics referrer:** the script adds the referrer. `beforeSend` cannot change it. A visitor who moves from a share page to another page of ours could leak a share code in the path.
- **Voice notes:** Android exports without media cannot show voice notes.
- **Small groups:** a chat with fewer than 50 messages or fewer than 2 people is "too small".

---

## 9. Check your understanding

Answer each one without looking, then check the file named.

1. What exact data leaves the browser? (`web/lib/privacy/payload.ts`)
2. Why does text cleaning run in this order: links, emails, names, mentions, phones? (`clean.ts`)
3. Where are real names stored? Where are they not stored? (`saved.ts`, migrations)
4. How does a share page show real names with no name in the database? (`share/link.ts`)
5. Stripe sends the same event twice. What happens? (`store/payments.go`)
6. The model returns a speech with no number. What happens? (`generate/check.go`)
7. What if the pick call fails? (`generate/select.go`, `spread`)
8. Why does `generate` return the stored result for a `generated` report? (`httpapi/generate.go`)
9. Why is a report of another user a `404` and not a `403`? (`httpapi/reports.go`)
10. How does a thumbs score find the right trace? (`telemetry/langfuse.go`, `traceID`)
11. Why did the author cap on the pick matter? (`docs/decisions.md`, "Moment candidates")
12. Why does a change to `NEXT_PUBLIC_POSTHOG_KEY` need a redeploy?

---

## 10. A 5-minute reading order

1. `README.md` and `docs/note-for-8x.md`
2. `web/lib/privacy/payload.ts` → `names.ts` → `clean.ts` → `candidates.ts`
3. `web/lib/stats/awards.ts` (read `RULES` and 2 functions)
4. `api/internal/httpapi/router.go` → `reports.go`
5. `api/internal/store/payments.go` (the transaction)
6. `api/internal/generate/select.go` → `generator.go` → `check.go`
7. `api/internal/httpapi/share.go` (`shareView`)
8. `docs/decisions.md`
