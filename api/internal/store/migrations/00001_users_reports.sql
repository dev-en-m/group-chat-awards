-- +goose Up
CREATE TABLE users (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workos_user_id text NOT NULL UNIQUE,
    email          text NOT NULL,
    created_at     bigint NOT NULL DEFAULT extract(epoch FROM now())::bigint
);

-- One report is one uploaded chat. Only coded data is stored here, never real names.
CREATE TABLE reports (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status         text NOT NULL DEFAULT 'created'
                   CHECK (status IN ('created', 'paid', 'generated')),
    is_sample      boolean NOT NULL DEFAULT false,
    stats          jsonb NOT NULL,   -- coded statistics from the browser
    candidates     jsonb NOT NULL,   -- at most 40 coded messages
    result         jsonb,            -- speeches, moments, personality
    prompt_version text,
    model          text,
    created_at     bigint NOT NULL DEFAULT extract(epoch FROM now())::bigint,
    paid_at        bigint,
    generated_at   bigint
);
-- Serves "my reports, newest first" (decision 3) and the daily limit count (decision 6).
CREATE INDEX reports_user_created_idx ON reports (user_id, created_at DESC);

-- +goose Down
DROP TABLE reports;
DROP TABLE users;
