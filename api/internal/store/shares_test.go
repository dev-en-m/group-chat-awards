package store

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestSharesLifecycle(t *testing.T) {
	ctx := context.Background()
	pool := testPool(t)
	owner, _ := NewUsers(pool).Upsert(ctx, "workos_share_test", "share-test@example.com")
	other, _ := NewUsers(pool).Upsert(ctx, "workos_share_other", "share-other@example.com")
	r, _ := NewReports(pool).Create(ctx, owner, NewReport{Stats: []byte(`{"members":[],"awards":{}}`), Candidates: []byte(`[]`)})
	pool.Exec(ctx, `update reports set status='generated', result='{"personality":"p"}' where id=$1`, r.ID)
	t.Cleanup(func() {
		pool.Exec(ctx, "delete from reports where id = $1", r.ID)
		pool.Exec(ctx, "delete from users where workos_user_id in ('workos_share_test','workos_share_other')")
	})
	s := NewShares(pool)
	future := time.Now().Add(time.Hour).Unix()

	if err := s.Create(ctx, owner, r.ID, "code-one-"+r.ID, []string{"nightOwl"}, future); err != nil {
		t.Fatal(err)
	}
	got, err := s.Public(ctx, "code-one-"+r.ID)
	if err != nil || len(got.Hidden) != 1 || got.Hidden[0] != "nightOwl" || string(got.Result) != `{"personality": "p"}` {
		t.Fatalf("got = %+v, err = %v", got, err)
	}

	if err := s.Create(ctx, owner, r.ID, "code-two-"+r.ID, nil, future); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Public(ctx, "code-one-"+r.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("old link after a new one: err = %v; want ErrNotFound (one link for each report)", err)
	}
	if got, err := s.Public(ctx, "code-two-"+r.ID); err != nil || got.Hidden == nil {
		t.Fatalf("new link: %+v, %v", got, err)
	}

	if err := s.Revoke(ctx, other, r.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Public(ctx, "code-two-"+r.ID); err != nil {
		t.Fatalf("another user must not revoke this link: %v", err)
	}
	if err := s.Revoke(ctx, owner, r.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Public(ctx, "code-two-"+r.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("revoked link: err = %v; want ErrNotFound", err)
	}

	s.Create(ctx, owner, r.ID, "code-old-"+r.ID, nil, time.Now().Add(-time.Hour).Unix())
	if _, err := s.Public(ctx, "code-old-"+r.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expired link: err = %v; want ErrNotFound", err)
	}
	for _, f := range []func() error{
		func() error { return s.Create(ctx, "x", r.ID, "c", nil, 1) },
		func() error { return s.Revoke(ctx, "x", r.ID) },
	} {
		if err := f(); !errors.Is(err, ErrNotFound) {
			t.Fatalf("bad id: err = %v", err)
		}
	}
}
