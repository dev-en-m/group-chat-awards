package httpapi

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/auth"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
	"github.com/dev-en-m/group-chat-awards/api/internal/stripe"
)

type fakePayments struct {
	seen  map[string]bool
	paid  map[string]bool
	calls int
	err   error
}

func (f *fakePayments) RecordPaid(ctx context.Context, eventID string, s store.PaidSession) (bool, error) {
	f.calls++
	if f.err != nil {
		return false, f.err
	}
	if f.seen[eventID] {
		return false, nil
	}
	f.seen[eventID] = true
	f.paid[s.ReportID] = true
	return true, nil
}

type fakeCheckout struct {
	got stripe.Checkout
	err error
}

func (f *fakeCheckout) CreateCheckout(ctx context.Context, p stripe.Checkout) (string, error) {
	f.got = p
	return "https://checkout.stripe.test/s1", f.err
}

const hookSecret = "whsec_test"

type payEnv struct {
	h        http.Handler
	s        *auth.Sessions
	reports  *fakeReports
	payments *fakePayments
	checkout *fakeCheckout
}

func newPayEnv(secret string, withStripe bool) payEnv {
	s := auth.NewSessions("test-secret-that-is-long-enough-32b")
	e := payEnv{s: s, reports: &fakeReports{byID: map[string]owned{}}, payments: &fakePayments{seen: map[string]bool{}, paid: map[string]bool{}}, checkout: &fakeCheckout{}}
	d := Deps{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Reports: e.reports, Sessions: s,
		FrontendOrigin: "https://awards.example", PublicAPIURL: "https://api.awards.example", StripeWebhookSecret: secret}
	if withStripe {
		d.Payments, d.Checkout = e.payments, e.checkout
	}
	e.h = NewRouter(d)
	return e
}

func (e payEnv) addReport(owner, id, status string) {
	e.reports.byID[id] = owned{owner, store.Report{ReportSummary: store.ReportSummary{ID: id, Status: status}}}
}

func hook(e payEnv, secret, body string, at time.Time) *httptest.ResponseRecorder {
	m := hmac.New(sha256.New, []byte(secret))
	fmt.Fprintf(m, "%d.%s", at.Unix(), body)
	req := httptest.NewRequest("POST", "/webhooks/stripe", strings.NewReader(body))
	req.Header.Set("Stripe-Signature", fmt.Sprintf("t=%d,v1=%s", at.Unix(), hex.EncodeToString(m.Sum(nil))))
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, req)
	return rec
}

func completed(eventID, reportID, status string) string {
	return fmt.Sprintf(`{"id":%q,"type":"checkout.session.completed","data":{"object":{"id":"cs_1","client_reference_id":%q,"payment_status":%q,"amount_total":9900,"currency":"inr"}}}`, eventID, reportID, status)
}

func TestWebhookMarksPaidOnce(t *testing.T) {
	e := newPayEnv(hookSecret, true)
	body := completed("evt_1", "r1", "paid")
	for i := 0; i < 3; i++ {
		if rec := hook(e, hookSecret, body, time.Now()); rec.Code != 200 {
			t.Fatalf("delivery %d: status %d; Stripe must always get 200 for a copy", i, rec.Code)
		}
	}
	if !e.payments.paid["r1"] || len(e.payments.seen) != 1 {
		t.Fatalf("paid = %v, seen = %v; want r1 paid once", e.payments.paid, e.payments.seen)
	}
}

func TestWebhookIgnoresOtherEventsInAnyOrder(t *testing.T) {
	e := newPayEnv(hookSecret, true)
	events := []string{
		`{"id":"evt_a","type":"payment_intent.created","data":{"object":{}}}`,
		completed("evt_b", "r1", "unpaid"),
		completed("evt_c", "r1", "paid"),
		`{"id":"evt_d","type":"charge.succeeded","data":{"object":{}}}`,
		completed("evt_c", "r1", "paid"),
	}
	for _, body := range events {
		if rec := hook(e, hookSecret, body, time.Now()); rec.Code != 200 {
			t.Fatalf("status %d for %s", rec.Code, body)
		}
	}
	if e.payments.calls != 2 || !e.payments.paid["r1"] {
		t.Fatalf("calls = %d, paid = %v; want 2 calls (the paid event and its copy) and r1 paid", e.payments.calls, e.payments.paid)
	}
}

func TestWebhookRefusesBadRequests(t *testing.T) {
	e := newPayEnv(hookSecret, true)
	body := completed("evt_1", "r1", "paid")
	cases := map[string]*httptest.ResponseRecorder{
		"wrong secret": hook(e, "whsec_other", body, time.Now()),
		"old stamp":    hook(e, hookSecret, body, time.Now().Add(-time.Hour)),
		"not an event": hook(e, hookSecret, "nope", time.Now()),
	}
	for name, rec := range cases {
		if rec.Code != http.StatusBadRequest {
			t.Errorf("%s: status %d; want 400", name, rec.Code)
		}
	}
	if e.payments.calls != 0 {
		t.Fatalf("calls = %d; a refused request must change nothing", e.payments.calls)
	}
}

func TestWebhookWithoutSecretOrStore(t *testing.T) {
	if rec := hook(newPayEnv("", true), "", completed("evt_1", "r1", "paid"), time.Now()); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("no secret: status %d; want 503", rec.Code)
	}
	if rec := hook(newPayEnv(hookSecret, false), hookSecret, completed("evt_1", "r1", "paid"), time.Now()); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("no store: status %d; want 503", rec.Code)
	}
}

func TestWebhookStoreErrors(t *testing.T) {
	e := newPayEnv(hookSecret, true)
	e.payments.err = errors.New("database down")
	if rec := hook(e, hookSecret, completed("evt_1", "r1", "paid"), time.Now()); rec.Code != http.StatusInternalServerError {
		t.Fatalf("status %d; want 500 so Stripe sends the event again", rec.Code)
	}
	e.payments.err = store.ErrNotFound
	if rec := hook(e, hookSecret, completed("evt_2", "gone", "paid"), time.Now()); rec.Code != 200 {
		t.Fatalf("status %d; an unknown report must not make Stripe retry for days", rec.Code)
	}
}

func checkoutCall(e payEnv, user, id, body string) *httptest.ResponseRecorder {
	return call(e.h, e.s, user, "POST", "/v1/reports/"+id+"/checkout", body)
}

func TestCheckoutPricesByCountry(t *testing.T) {
	cases := []struct {
		body, currency string
		amount         int
	}{
		{`{"country":"IN"}`, "inr", 9900},
		{`{"country":"US"}`, "usd", 299},
		{`{}`, "usd", 299},
	}
	for _, c := range cases {
		e := newPayEnv(hookSecret, true)
		e.addReport("u1", "r1", "created")
		rec := checkoutCall(e, "u1", "r1", c.body)
		if rec.Code != 200 || !strings.Contains(rec.Body.String(), "https://checkout.stripe.test/s1") {
			t.Fatalf("%s: status %d, body %s", c.body, rec.Code, rec.Body)
		}
		g := e.checkout.got
		if g.Currency != c.currency || g.Amount != c.amount || g.ReportID != "r1" ||
			g.SuccessURL != "https://awards.example/report/r1?paid=1" || g.CancelURL != "https://awards.example/report/r1" {
			t.Fatalf("%s: checkout = %+v", c.body, g)
		}
	}
}

func TestCheckoutRefusals(t *testing.T) {
	e := newPayEnv(hookSecret, true)
	e.addReport("u1", "r1", "created")
	e.addReport("u1", "r2", "paid")
	for name, c := range map[string]struct {
		user, id, body string
		want           int
	}{
		"other user":   {"u2", "r1", `{}`, 404},
		"missing":      {"u1", "nope", `{}`, 404},
		"already paid": {"u1", "r2", `{}`, 409},
		"bad body":     {"u1", "r1", `{"x":`, 400},
	} {
		if rec := checkoutCall(e, c.user, c.id, c.body); rec.Code != c.want {
			t.Errorf("%s: status %d; want %d", name, rec.Code, c.want)
		}
	}
}

func TestCheckoutUnavailableAndStripeFailure(t *testing.T) {
	e := newPayEnv(hookSecret, false)
	e.addReport("u1", "r1", "created")
	if rec := checkoutCall(e, "u1", "r1", `{}`); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("no Stripe: status %d; want 503", rec.Code)
	}
	e = newPayEnv(hookSecret, true)
	e.addReport("u1", "r1", "created")
	e.checkout.err = errors.New("stripe down")
	if rec := checkoutCall(e, "u1", "r1", `{}`); rec.Code != http.StatusBadGateway {
		t.Fatalf("Stripe error: status %d; want 502", rec.Code)
	}
}

func TestWebhookRefusesHugeBody(t *testing.T) {
	e := newPayEnv(hookSecret, true)
	if rec := hook(e, hookSecret, strings.Repeat("x", maxWebhookBytes+1), time.Now()); rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status %d; want 413", rec.Code)
	}
}
