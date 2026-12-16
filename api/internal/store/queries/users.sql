-- name: UpsertUserByWorkOSID :one
-- Runs on every sign-in. It makes the user the first time and updates the email after that.
INSERT INTO users (workos_user_id, email)
VALUES ($1, $2)
ON CONFLICT (workos_user_id) DO UPDATE SET email = EXCLUDED.email
RETURNING *;

-- name: GetUserByID :one
SELECT * FROM users WHERE id = $1;