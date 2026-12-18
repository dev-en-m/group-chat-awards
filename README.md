# Group Chat Awards 2026

Upload a WhatsApp group chat and get a year-end awards story for your friends. The full chat never leaves your browser.

- Live site: https://awards.devendram.com
- API: https://api.awards.devendram.com
- Free: 3 awards, a sample chat, and a story player.
- Paid (₹99, or $2.99 outside India): the other awards, funny speeches, 5 moments of the year, images without a watermark, and one share link.

## How it works

```mermaid
flowchart LR
  A[Chat file] --> B[Browser: parse and count]
  B --> C[Coded data only]
  C --> D[Go API and Postgres]
  D --> E[Stripe and OpenAI]
  E --> F[Paid story and share link]
```

1. The browser reads the file in a Web Worker, parses it and computes the awards. Nothing is uploaded.
2. The browser replaces every real name with a code (`Member A`, `Member B`, ...). It cleans the message text and picks at most 120 short candidate messages.
3. Only the coded data goes to the API. The code book never leaves the browser.
4. After payment, the API picks the best 40 candidates (at most a fixed number for each author). Then it asks a language model for speeches, 5 moments and a group personality. The server checks every field. A template replaces a bad field.
5. The browser puts the real names back. A share link carries the code-to-name map after the `#` sign, which browsers never send to a server.

## Privacy rules

- The server and the model see only codes, links removed, emails removed, phone numbers removed.
- The server refuses a payload that is not coded (`^Member [A-Z]{1,2}$`), has more than 300 members, more than 120 messages, text over 200 characters, or a body over 256 KB.
- A user reads only their own reports. Another user gets `404`.
- Hidden cards are removed on the server before a share page is sent.
- Analytics events carry counts, flags and fixed words only. Page addresses are cleaned: no `#` part, no query, and share and report ids are replaced. PostHog gets our user id, never an email address.

## Stack

| Part | Choice |
|---|---|
| API | Go, chi, slog, pgx, goose migrations, sqlc |
| Database | Postgres 17 |
| Sign-in | WorkOS, signed session cookie on `.awards.devendram.com` |
| Frontend | Next.js 16 (App Router), React, Tailwind, motion, Vitest, Playwright |
| Payments | Stripe Checkout and a signed, idempotent webhook |
| Model | OpenAI with a strict JSON schema, moderation, a 20-second limit and 1 retry |
| Traces | Langfuse (OpenTelemetry): one generation for each model call with the prompt, the output, token use, user, session and an environment tag. Thumbs are scores. Optional |
| Analytics | Vercel Analytics and PostHog (14 events, no autocapture, no session recording). Optional |
| Hosting | API: Docker image on GHCR, deployed over SSH by GitHub Actions. Frontend: Vercel |

## Quality eval

`api/cmd/eval` runs the prompt over a fixed dataset (`dataset.json`) and checks every output with automatic rules. The flag `-wide` sends the wide candidate pool (prompt `speeches-3`). The flag `-judge` adds a blind model judge. The flag `-upload` sends the dataset items to Langfuse first. The flag `-run NAME` sends the run to Langfuse as an experiment. The prompt version (`speeches-1`, `speeches-3`) is stored on each trace.

```
cd api && go run ./cmd/eval -run speeches-3-check -wide -judge
```

## Run it on your computer

```
docker compose -f infra/docker-compose.local.yml up -d
cp infra/.env.example api/.env
cd api && set -a; source .env; set +a; go run ./cmd/api
cd web && npm install && npm run dev
```

Fill `api/.env` first. WorkOS, Stripe, OpenAI and Langfuse keys are optional for the sample chat. Set `LANGFUSE_ENVIRONMENT=production` on the server. The web app reads `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` at build time. Without the key, PostHog does nothing. For a local Stripe webhook run `stripe listen --events checkout.session.completed --forward-to localhost:8080/webhooks/stripe`.

## Tests

```
cd api && go test ./...
cd web && npm test
cd web && npm run test:smoke
```

The database tests run when `DATABASE_URL` is set. CI runs them against a real Postgres with migrations applied. The smoke tests are a separate Playwright profile and need the web server (and the API for one test) running. One PostHog test runs only when `SMOKE_POSTHOG=1`.

## Server setup (once)

Uses [dev-en-m/deployment-kit](https://github.com/dev-en-m/deployment-kit).
1. Domain name record: `api.awards.devendram.com` → the server's static address.
2. Database user and database `group_chat_awards` in the shared Postgres.
3. `/srv/apps/group-chat-awards/` with `docker-compose.yml` (from `infra/docker-compose.server.yml`) and `.env`.
4. `sudo add-site api.awards.devendram.com 3000 <email>`.
5. Repository secrets `SERVER_HOST` and `SERVER_SSH_KEY`.
6. In Stripe, add the endpoint `https://api.awards.devendram.com/webhooks/stripe` for `checkout.session.completed`, and put its signing secret in the server `.env`.

A merge into `main` that changes `api/` runs the tests, builds the image and deploys it. Branch flow: `feature/*` → `develop` → `main`.

More: [technical deep dive](docs/technical-deep-dive.md), [decisions](docs/decisions.md) and [note for 8x](docs/note-for-8x.md).
