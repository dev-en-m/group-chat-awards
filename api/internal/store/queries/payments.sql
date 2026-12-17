-- name: InsertProcessedEvent :execrows
INSERT INTO processed_webhook_events (stripe_event_id) VALUES ($1)
ON CONFLICT (stripe_event_id) DO NOTHING;

-- name: InsertPayment :exec
INSERT INTO payments (report_id, stripe_session_id, amount, currency)
VALUES ($1, $2, $3, $4)
ON CONFLICT (stripe_session_id) DO NOTHING;

-- name: MarkReportPaid :execrows
UPDATE reports SET status = 'paid', paid_at = $2
WHERE id = $1 AND status = 'created';
