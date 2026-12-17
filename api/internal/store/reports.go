package store

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/dev-en-m/group-chat-awards/api/internal/store/db"
)

// ReportSummary is one line in "my reports". Times are Unix seconds.
type ReportSummary struct {
	ID        string `json:"id"`
	Status    string `json:"status"` // created, paid or generated
	Sample    bool   `json:"sample"`
	CreatedAt int64  `json:"createdAt"`
}

// Report is the full report for its owner: only coded data, never a real name.
type Report struct {
	ReportSummary
	Stats  json.RawMessage `json:"stats"`  // {"members": [...], "awards": {...}}
	Result json.RawMessage `json:"result"` // null until the speeches are written
	PaidAt *int64          `json:"paidAt"` // null until paid
}

type NewReport struct {
	Sample     bool
	Stats      []byte // JSON
	Candidates []byte // JSON
}

type Reports struct{ q *db.Queries }

func NewReports(pool *pgxpool.Pool) *Reports { return &Reports{q: db.New(pool)} }

func uuidFrom(s string) (pgtype.UUID, bool) {
	var u pgtype.UUID
	return u, u.Scan(s) == nil
}

func (r *Reports) Create(ctx context.Context, userID string, n NewReport) (ReportSummary, error) {
	uid, ok := uuidFrom(userID)
	if !ok {
		return ReportSummary{}, ErrNotFound
	}
	row, err := r.q.CreateReport(ctx, db.CreateReportParams{UserID: uid, IsSample: n.Sample, Stats: n.Stats, Candidates: n.Candidates})
	if err != nil {
		return ReportSummary{}, err
	}
	return ReportSummary{ID: row.ID.String(), Status: row.Status, Sample: n.Sample, CreatedAt: row.CreatedAt}, nil
}

// Get returns ErrNotFound for a missing report and for another user's report alike.
func (r *Reports) Get(ctx context.Context, userID, id string) (Report, error) {
	uid, ok1 := uuidFrom(userID)
	rid, ok2 := uuidFrom(id)
	if !ok1 || !ok2 {
		return Report{}, ErrNotFound
	}
	row, err := r.q.GetReportForUser(ctx, db.GetReportForUserParams{ID: rid, UserID: uid})
	if errors.Is(err, pgx.ErrNoRows) {
		return Report{}, ErrNotFound
	}
	if err != nil {
		return Report{}, err
	}
	report := Report{
		ReportSummary: ReportSummary{ID: row.ID.String(), Status: row.Status, Sample: row.IsSample, CreatedAt: row.CreatedAt},
		Stats:         row.Stats,
		Result:        row.Result,
	}
	if row.PaidAt.Valid {
		report.PaidAt = &row.PaidAt.Int64
	}
	return report, nil
}

func (r *Reports) List(ctx context.Context, userID string) ([]ReportSummary, error) {
	uid, ok := uuidFrom(userID)
	if !ok {
		return []ReportSummary{}, nil
	}
	rows, err := r.q.ListReportsForUser(ctx, uid)
	if err != nil {
		return nil, err
	}
	list := make([]ReportSummary, 0, len(rows))
	for _, row := range rows {
		list = append(list, ReportSummary{ID: row.ID.String(), Status: row.Status, Sample: row.IsSample, CreatedAt: row.CreatedAt})
	}
	return list, nil
}
