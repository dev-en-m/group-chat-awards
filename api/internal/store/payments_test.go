package store

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func testPool(t *testing.T) *pgxpool.Pool {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		t.Skip("DATABASE_URL is not set")
	}
	pool, err := pgxpool.New(context.Background(), url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func TestRecordPaidIsIdempotent(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	users := NewUsers(pool)
	userID, err := users.Upsert(ctx, "workos_payment_test", "payment-test@example.com")
	if err != nil {
		t.Fatal(err)
	}
	reports := NewReports(pool)
	r, err := reports.Create(ctx, userID, NewReport{Stats: []byte(`{}`), Candidates: []byte(`[]`)})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		pool.Exec(ctx, "delete from processed_webhook_events where stripe_event_id like 'evt_test_%'")
		pool.Exec(ctx, "delete from reports where id = $1", r.ID)
	})
	payments := NewPayments(pool)
	paid := PaidSession{ReportID: r.ID, SessionID: "cs_test_" + r.ID, Amount: 9900, Currency: "inr"}

	first, err := payments.RecordPaid(ctx, "evt_test_"+r.ID+"_1", paid)
	if err != nil || !first {
		t.Fatalf("first = %v, err = %v; want true", first, err)
	}
	again, err := payments.RecordPaid(ctx, "evt_test_"+r.ID+"_1", paid)
	if err != nil || again {
		t.Fatalf("same event again = %v, err = %v; want false", again, err)
	}
	other, err := payments.RecordPaid(ctx, "evt_test_"+r.ID+"_2", paid)
	if err != nil || other {
		t.Fatalf("new event, same session = %v, err = %v; want false", other, err)
	}
	var count int
	pool.QueryRow(ctx, "select count(*) from payments where report_id = $1", r.ID).Scan(&count)
	if count != 1 {
		t.Fatalf("payments = %d; want 1", count)
	}
	got, _ := reports.Get(ctx, userID, r.ID)
	if got.Status != "paid" || got.PaidAt == nil {
		t.Fatalf("report = %+v; want paid", got.ReportSummary)
	}
}

func TestRecordPaidKeepsGeneratedStatus(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	userID, _ := NewUsers(pool).Upsert(ctx, "workos_payment_test", "payment-test@example.com")
	r, _ := NewReports(pool).Create(ctx, userID, NewReport{Stats: []byte(`{}`), Candidates: []byte(`[]`)})
	t.Cleanup(func() {
		pool.Exec(ctx, "delete from processed_webhook_events where stripe_event_id like 'evt_test_%'")
		pool.Exec(ctx, "delete from reports where id = $1", r.ID)
	})
	pool.Exec(ctx, "update reports set status = 'generated' where id = $1", r.ID)
	applied, err := NewPayments(pool).RecordPaid(ctx, "evt_test_"+r.ID+"_late", PaidSession{ReportID: r.ID, SessionID: "cs_test_late_" + r.ID, Amount: 299, Currency: "usd"})
	if err != nil || applied {
		t.Fatalf("applied = %v, err = %v; want false", applied, err)
	}
	got, _ := NewReports(pool).Get(ctx, userID, r.ID)
	if got.Status != "generated" {
		t.Fatalf("status = %s; a late event must not move generated back to paid", got.Status)
	}
}

func TestRecordPaidUnknownReport(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	t.Cleanup(func() {
		pool.Exec(ctx, "delete from processed_webhook_events where stripe_event_id = 'evt_test_unknown'")
	})
	if _, err := NewPayments(pool).RecordPaid(ctx, "evt_test_unknown", PaidSession{ReportID: "not-a-uuid", SessionID: "cs_x", Amount: 1, Currency: "usd"}); err == nil {
		t.Fatal("want an error for a bad report id")
	}
	if _, err := NewPayments(pool).RecordPaid(ctx, "evt_test_unknown", PaidSession{ReportID: "00000000-0000-0000-0000-000000000000", SessionID: "cs_x", Amount: 1, Currency: "usd"}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("err = %v; want ErrNotFound for a report that does not exist", err)
	}
}
