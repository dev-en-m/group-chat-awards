package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/dev-en-m/group-chat-awards/api/internal/store/db"
)

var ErrNotFound = errors.New("not found")

type User struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

// Users turns sqlc rows into plain types, so the handlers never see pgtype.
type Users struct{ q *db.Queries }

func NewUsers(pool *pgxpool.Pool) *Users { return &Users{q: db.New(pool)} }

// Upsert runs at every sign-in and returns our own user id.
func (u *Users) Upsert(ctx context.Context, workosUserID, email string) (string, error) {
	row, err := u.q.UpsertUserByWorkOSID(ctx, db.UpsertUserByWorkOSIDParams{WorkosUserID: workosUserID, Email: email})
	if err != nil {
		return "", err
	}
	return row.ID.String(), nil
}

func (u *Users) Get(ctx context.Context, id string) (User, error) {
	var uuid pgtype.UUID
	if err := uuid.Scan(id); err != nil {
		return User{}, ErrNotFound
	}
	row, err := u.q.GetUserByID(ctx, uuid)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrNotFound
	}
	if err != nil {
		return User{}, err
	}
	return User{ID: row.ID.String(), Email: row.Email}, nil
}
