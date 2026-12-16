-- +goose Up
CREATE TABLE payments (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id         uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    stripe_session_id text NOT NULL UNIQUE,  -- one payment for each checkout session
    amount            integer NOT NULL,      -- smallest unit: paise or cents
    currency          text NOT NULL,
    created_at        bigint NOT NULL DEFAULT extract(epoch FROM now())::bigint
);

CREATE TABLE share_links (
    code         text PRIMARY KEY,
    report_id    uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    hidden_cards text[] NOT NULL DEFAULT '{}',  -- agreed decision 2
    expires_at   bigint NOT NULL,
    revoked_at   bigint,
    created_at   bigint NOT NULL DEFAULT extract(epoch FROM now())::bigint
);

-- Stripe can send the same event more than once. We note each one, and the second copy changes nothing.
CREATE TABLE processed_webhook_events (
    stripe_event_id text PRIMARY KEY,
    processed_at    bigint NOT NULL DEFAULT extract(epoch FROM now())::bigint
);

-- +goose Down
DROP TABLE processed_webhook_events;
DROP TABLE share_links;
DROP TABLE payments;