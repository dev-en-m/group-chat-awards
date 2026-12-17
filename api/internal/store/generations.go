package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/dev-en-m/group-chat-awards/api/internal/store/db"
)

type ForGenerate struct {
	Status     string
	Sample     bool
	Stats      []byte
	Candidates []byte
}

type Generations struct{ q *db.Queries }

func NewGenerations(pool *pgxpool.Pool) *Generations { return &Generations{q: db.New(pool)} }

func (g *Generations) Load(ctx context.Context, userID, id string) (ForGenerate, error) {
	uid, ok1 := uuidFrom(userID)
	rid, ok2 := uuidFrom(id)
	if !ok1 || !ok2 {
		return ForGenerate{}, ErrNotFound
	}
	row, err := g.q.GetReportForGenerate(ctx, db.GetReportForGenerateParams{ID: rid, UserID: uid})
	if errors.Is(err, pgx.ErrNoRows) {
		return ForGenerate{}, ErrNotFound
	}
	if err != nil {
		return ForGenerate{}, err
	}
	return ForGenerate{Status: row.Status, Sample: row.IsSample, Stats: row.Stats, Candidates: row.Candidates}, nil
}

func (g *Generations) CountToday(ctx context.Context, userID string) (int, error) {
	uid, ok := uuidFrom(userID)
	if !ok {
		return 0, ErrNotFound
	}
	now := time.Now()
	midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location()).Unix()
	n, err := g.q.CountGeneratedSince(ctx, db.CountGeneratedSinceParams{UserID: uid, GeneratedAt: pgtype.Int8{Int64: midnight, Valid: true}})
	return int(n), err
}

func (g *Generations) Save(ctx context.Context, userID, id string, result []byte, version, model string) (bool, error) {
	uid, ok1 := uuidFrom(userID)
	rid, ok2 := uuidFrom(id)
	if !ok1 || !ok2 {
		return false, ErrNotFound
	}
	n, err := g.q.SaveReportResult(ctx, db.SaveReportResultParams{
		ID: rid, UserID: uid, Result: result,
		PromptVersion: pgtype.Text{String: version, Valid: true}, Model: pgtype.Text{String: model, Valid: true},
		GeneratedAt: pgtype.Int8{Int64: time.Now().Unix(), Valid: true},
	})
	return n == 1, err
}
