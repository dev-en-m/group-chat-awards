package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/dev-en-m/group-chat-awards/api/internal/store/db"
)

type SharedReport struct {
	Stats  []byte
	Result []byte
	Hidden []string
}

type Shares struct{ pool *pgxpool.Pool }

func NewShares(pool *pgxpool.Pool) *Shares { return &Shares{pool: pool} }

func (s *Shares) Create(ctx context.Context, userID, reportID, code string, hidden []string, expires int64) error {
	uid, ok1 := uuidFrom(userID)
	rid, ok2 := uuidFrom(reportID)
	if !ok1 || !ok2 {
		return ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	q := db.New(tx)
	now := pgInt8(time.Now().Unix())
	if err := q.RevokeShareLinks(ctx, db.RevokeShareLinksParams{ReportID: rid, RevokedAt: now, UserID: uid}); err != nil {
		return err
	}
	if hidden == nil {
		hidden = []string{}
	}
	if err := q.InsertShareLink(ctx, db.InsertShareLinkParams{Code: code, ReportID: rid, HiddenCards: hidden, ExpiresAt: expires}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *Shares) Revoke(ctx context.Context, userID, reportID string) error {
	uid, ok1 := uuidFrom(userID)
	rid, ok2 := uuidFrom(reportID)
	if !ok1 || !ok2 {
		return ErrNotFound
	}
	return db.New(s.pool).RevokeShareLinks(ctx, db.RevokeShareLinksParams{ReportID: rid, RevokedAt: pgInt8(time.Now().Unix()), UserID: uid})
}

func (s *Shares) Public(ctx context.Context, code string) (SharedReport, error) {
	row, err := db.New(s.pool).GetSharedReport(ctx, db.GetSharedReportParams{Code: code, ExpiresAt: time.Now().Unix()})
	if errors.Is(err, pgx.ErrNoRows) {
		return SharedReport{}, ErrNotFound
	}
	if err != nil {
		return SharedReport{}, err
	}
	return SharedReport{Stats: row.Stats, Result: row.Result, Hidden: row.HiddenCards}, nil
}
