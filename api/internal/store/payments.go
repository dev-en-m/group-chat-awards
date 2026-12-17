package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/dev-en-m/group-chat-awards/api/internal/store/db"
)

const foreignKeyViolation = "23503"

type PaidSession struct {
	ReportID  string
	SessionID string
	Amount    int
	Currency  string
}

type Payments struct{ pool *pgxpool.Pool }

func NewPayments(pool *pgxpool.Pool) *Payments { return &Payments{pool: pool} }

func (p *Payments) RecordPaid(ctx context.Context, eventID string, s PaidSession) (bool, error) {
	reportID, ok := uuidFrom(s.ReportID)
	if !ok {
		return false, ErrNotFound
	}
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	q := db.New(tx)

	seen, err := q.InsertProcessedEvent(ctx, eventID)
	if err != nil {
		return false, err
	}
	if seen == 0 {
		return false, nil
	}
	if err := q.InsertPayment(ctx, db.InsertPaymentParams{ReportID: reportID, StripeSessionID: s.SessionID, Amount: int32(s.Amount), Currency: s.Currency}); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == foreignKeyViolation {
			return false, ErrNotFound
		}
		return false, err
	}
	changed, err := q.MarkReportPaid(ctx, db.MarkReportPaidParams{ID: reportID, PaidAt: pgtype.Int8{Int64: time.Now().Unix(), Valid: true}})
	if err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return changed == 1, nil
}
