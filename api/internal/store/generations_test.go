package store

import (
	"context"
	"errors"
	"testing"
)

func TestGenerationsLoadCountSave(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	userID, _ := NewUsers(pool).Upsert(ctx, "workos_generation_test", "generation-test@example.com")
	other, _ := NewUsers(pool).Upsert(ctx, "workos_generation_other", "generation-other@example.com")
	r, _ := NewReports(pool).Create(ctx, userID, NewReport{Sample: true, Stats: []byte(`{"members":[]}`), Candidates: []byte(`[]`)})
	t.Cleanup(func() {
		pool.Exec(ctx, "delete from reports where id = $1", r.ID)
		pool.Exec(ctx, "delete from users where workos_user_id in ('workos_generation_test','workos_generation_other')")
	})
	g := NewGenerations(pool)

	row, err := g.Load(ctx, userID, r.ID)
	if err != nil || row.Status != "created" || !row.Sample {
		t.Fatalf("row = %+v, err = %v", row, err)
	}
	if _, err := g.Load(ctx, other, r.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("other user: err = %v; want ErrNotFound", err)
	}
	if _, err := g.Load(ctx, userID, "nope"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("bad id: err = %v", err)
	}
	if saved, _ := g.Save(ctx, userID, r.ID, []byte(`{}`), "v1", "m"); saved {
		t.Fatal("an unpaid report must not accept a result")
	}
	pool.Exec(ctx, "update reports set status = 'paid' where id = $1", r.ID)
	saved, err := g.Save(ctx, userID, r.ID, []byte(`{"personality":"x"}`), "v1", "m")
	if err != nil || !saved {
		t.Fatalf("saved = %v, err = %v", saved, err)
	}
	if again, _ := g.Save(ctx, userID, r.ID, []byte(`{}`), "v1", "m"); again {
		t.Fatal("a second save must change nothing")
	}
	n, err := g.CountToday(ctx, userID)
	if err != nil || n != 1 {
		t.Fatalf("count = %d, err = %v; want 1", n, err)
	}
	if _, err := g.CountToday(ctx, "nope"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("bad user id: err = %v", err)
	}
	if _, err := g.Save(ctx, "nope", r.ID, nil, "", ""); !errors.Is(err, ErrNotFound) {
		t.Fatalf("bad ids on save: err = %v", err)
	}
}
