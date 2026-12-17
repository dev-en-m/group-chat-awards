-- name: RevokeShareLinks :exec
UPDATE share_links SET revoked_at = $2
WHERE report_id = $1 AND revoked_at IS NULL
  AND report_id IN (SELECT id FROM reports WHERE id = $1 AND user_id = $3);

-- name: InsertShareLink :exec
INSERT INTO share_links (code, report_id, hidden_cards, expires_at) VALUES ($1, $2, $3, $4);

-- name: GetSharedReport :one
SELECT r.stats, r.result, s.hidden_cards
FROM share_links s JOIN reports r ON r.id = s.report_id
WHERE s.code = $1 AND s.revoked_at IS NULL AND s.expires_at > $2;
