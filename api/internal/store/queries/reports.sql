-- name: CreateReport :one
INSERT INTO reports (user_id, is_sample, stats, candidates)
VALUES ($1, $2, $3, $4)
RETURNING id, status, created_at;

-- name: GetReportForUser :one
-- The user id is part of the WHERE, so another user's report looks exactly like a missing one.
SELECT id, status, is_sample, stats, result, created_at, paid_at
FROM reports WHERE id = $1 AND user_id = $2;

-- name: ListReportsForUser :many
SELECT id, status, is_sample, created_at FROM reports
WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50;

-- name: GetReportForGenerate :one
SELECT status, is_sample, stats, candidates FROM reports WHERE id = $1 AND user_id = $2;

-- name: CountGeneratedSince :one
SELECT count(*) FROM reports WHERE user_id = $1 AND generated_at >= $2;

-- name: SaveReportResult :execrows
UPDATE reports
SET result = $3, prompt_version = $4, model = $5, status = 'generated', generated_at = $6
WHERE id = $1 AND user_id = $2 AND status = 'paid';
