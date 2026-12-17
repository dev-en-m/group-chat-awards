# Group Chat Awards 2026

Upload a WhatsApp group chat and give each friend an award. The full chat never leaves your browser.

## Server setup (once)

Uses [dev-en-m/deployment-kit](https://github.com/dev-en-m/deployment-kit).
1. Domain name record: `api.awards.devendram.com` → the server's static address.
2. Database user and database `group_chat_awards` in the shared Postgres.
3. `/srv/apps/group-chat-awards/` with `docker-compose.yml` (from `infra/docker-compose.server.yml`) and `.env`.
4. `sudo add-site api.awards.devendram.com 3000 <email>`.
5. Repository secrets `SERVER_HOST` and `SERVER_SSH_KEY`.

A merge into `main` that changes `api/` runs the tests, builds the image and deploys it.