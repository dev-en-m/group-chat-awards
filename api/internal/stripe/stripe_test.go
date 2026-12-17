package stripe

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"
)

func sign(secret string, t int64, payload string) string {
	m := hmac.New(sha256.New, []byte(secret))
	fmt.Fprintf(m, "%d.%s", t, payload)
	return fmt.Sprintf("t=%d,v1=%s", t, hex.EncodeToString(m.Sum(nil)))
}

func TestVerifySignature(t *testing.T) {
	now := time.Unix(1781000000, 0)
	payload := `{"id":"evt_1"}`
	good := sign("whsec_test", now.Unix(), payload)
	cases := []struct {
		name, payload, header, secret string
		ok                            bool
	}{
		{"good", payload, good, "whsec_test", true},
		{"wrong secret", payload, good, "whsec_other", false},
		{"changed body", payload + " ", good, "whsec_test", false},
		{"too old", payload, sign("whsec_test", now.Unix()-600, payload), "whsec_test", false},
		{"no header", payload, "", "whsec_test", false},
		{"no secret", payload, good, "", false},
		{"second v1 matches", payload, "t=1781000000,v1=00," + good[len("t=1781000000,"):], "whsec_test", true},
	}
	for _, c := range cases {
		if err := VerifySignature([]byte(c.payload), c.header, c.secret, now); (err == nil) != c.ok {
			t.Errorf("%s: error = %v; want ok = %v", c.name, err, c.ok)
		}
	}
}

func TestCreateCheckout(t *testing.T) {
	var form url.Values
	var auth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		form, _ = url.ParseQuery(string(body))
		auth = r.Header.Get("Authorization")
		w.Write([]byte(`{"id":"cs_test_1","url":"https://checkout.stripe.com/pay/cs_test_1"}`))
	}))
	defer srv.Close()
	c := &Client{Key: "sk_test_x", BaseURL: srv.URL, HTTP: srv.Client()}
	got, err := c.CreateCheckout(t.Context(), Checkout{ReportID: "r1", Currency: "inr", Amount: 9900, SuccessURL: "https://a/s", CancelURL: "https://a/c"})
	if err != nil || got != "https://checkout.stripe.com/pay/cs_test_1" {
		t.Fatalf("url = %q, err = %v", got, err)
	}
	want := map[string]string{
		"mode": "payment", "adaptive_pricing[enabled]": "false", "client_reference_id": "r1", "success_url": "https://a/s", "cancel_url": "https://a/c",
		"line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "inr",
		"line_items[0][price_data][unit_amount]": "9900",
	}
	for k, v := range want {
		if form.Get(k) != v {
			t.Errorf("%s = %q; want %q", k, form.Get(k), v)
		}
	}
	if auth != "Bearer sk_test_x" {
		t.Errorf("Authorization = %q", auth)
	}
}

func TestCreateCheckoutStripeError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error":{"message":"bad"}}`))
	}))
	defer srv.Close()
	c := &Client{Key: "sk_test_x", BaseURL: srv.URL, HTTP: srv.Client()}
	if _, err := c.CreateCheckout(t.Context(), Checkout{}); err == nil {
		t.Fatal("want an error when Stripe answers 400")
	}
}

func TestParseCompleted(t *testing.T) {
	body := `{"id":"evt_9","type":"checkout.session.completed","data":{"object":{"id":"cs_1","client_reference_id":"r1","payment_status":"paid","amount_total":9900,"currency":"inr"}}}`
	e, err := ParseEvent([]byte(body))
	if err != nil || e.ID != "evt_9" || e.Type != "checkout.session.completed" {
		t.Fatalf("event = %+v, err = %v", e, err)
	}
	p, ok := e.Paid()
	if !ok || p.ReportID != "r1" || p.SessionID != "cs_1" || p.Amount != 9900 || p.Currency != "inr" {
		t.Fatalf("paid = %+v, ok = %v", p, ok)
	}
	e2, _ := ParseEvent([]byte(`{"id":"evt_10","type":"checkout.session.completed","data":{"object":{"id":"cs_2","client_reference_id":"r1","payment_status":"unpaid"}}}`))
	if _, ok := e2.Paid(); ok {
		t.Fatal("an unpaid session must not count as paid")
	}
	e3, _ := ParseEvent([]byte(`{"id":"evt_11","type":"payment_intent.created","data":{"object":{}}}`))
	if _, ok := e3.Paid(); ok {
		t.Fatal("another event type must not count as paid")
	}
}

func TestCreateCheckoutBrokenAnswers(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("not json")) }))
	c := &Client{Key: "k", BaseURL: srv.URL, HTTP: srv.Client()}
	if _, err := c.CreateCheckout(t.Context(), Checkout{}); err == nil {
		t.Fatal("want an error for an unreadable answer")
	}
	srv.Close()
	if _, err := c.CreateCheckout(t.Context(), Checkout{}); err == nil {
		t.Fatal("want an error when Stripe cannot be reached")
	}
	bad := &Client{Key: "k", BaseURL: "://bad", HTTP: srv.Client()}
	if _, err := bad.CreateCheckout(t.Context(), Checkout{}); err == nil {
		t.Fatal("want an error for a bad address")
	}
}

func TestNewAndBadEvent(t *testing.T) {
	if c := New("k"); c.BaseURL != "https://api.stripe.com" || c.HTTP == nil {
		t.Fatalf("client = %+v", c)
	}
	if _, err := ParseEvent([]byte("nope")); err == nil {
		t.Fatal("want an error for a bad event")
	}
}
