package stripe

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const signatureTolerance = 5 * time.Minute

type Client struct {
	Key     string
	BaseURL string
	HTTP    *http.Client
}

func New(key string) *Client {
	return &Client{Key: key, BaseURL: "https://api.stripe.com", HTTP: &http.Client{Timeout: 15 * time.Second}}
}

type Checkout struct {
	ReportID   string
	Currency   string
	Amount     int
	SuccessURL string
	CancelURL  string
}

func (c *Client) CreateCheckout(ctx context.Context, p Checkout) (string, error) {
	form := url.Values{
		"mode":                                          {"payment"},
		"adaptive_pricing[enabled]":                     {"false"},
		"client_reference_id":                           {p.ReportID},
		"success_url":                                   {p.SuccessURL},
		"cancel_url":                                    {p.CancelURL},
		"line_items[0][quantity]":                       {"1"},
		"line_items[0][price_data][currency]":           {p.Currency},
		"line_items[0][price_data][unit_amount]":        {strconv.Itoa(p.Amount)},
		"line_items[0][price_data][product_data][name]": {"Group Chat Awards 2026: all awards"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/v1/checkout/sessions", strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+c.Key)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := c.HTTP.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	var out struct {
		URL   string `json:"url"`
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		return "", fmt.Errorf("stripe: unreadable answer (status %d)", res.StatusCode)
	}
	if res.StatusCode != http.StatusOK || out.URL == "" {
		return "", fmt.Errorf("stripe: status %d: %s", res.StatusCode, out.Error.Message)
	}
	return out.URL, nil
}

func VerifySignature(payload []byte, header, secret string, now time.Time) error {
	if secret == "" {
		return errors.New("stripe: no webhook secret")
	}
	var stamp int64
	var sigs []string
	for _, part := range strings.Split(header, ",") {
		k, v, _ := strings.Cut(part, "=")
		switch k {
		case "t":
			stamp, _ = strconv.ParseInt(v, 10, 64)
		case "v1":
			sigs = append(sigs, v)
		}
	}
	if stamp == 0 || len(sigs) == 0 {
		return errors.New("stripe: bad signature header")
	}
	if age := now.Sub(time.Unix(stamp, 0)); age > signatureTolerance || age < -signatureTolerance {
		return errors.New("stripe: signature too old")
	}
	m := hmac.New(sha256.New, []byte(secret))
	fmt.Fprintf(m, "%d.%s", stamp, payload)
	want := m.Sum(nil)
	for _, s := range sigs {
		if got, err := hex.DecodeString(s); err == nil && hmac.Equal(got, want) {
			return nil
		}
	}
	return errors.New("stripe: signature does not match")
}

type Event struct {
	ID   string `json:"id"`
	Type string `json:"type"`
	Data struct {
		Object struct {
			ID                string `json:"id"`
			ClientReferenceID string `json:"client_reference_id"`
			PaymentStatus     string `json:"payment_status"`
			AmountTotal       int    `json:"amount_total"`
			Currency          string `json:"currency"`
		} `json:"object"`
	} `json:"data"`
}

type Paid struct {
	ReportID  string
	SessionID string
	Amount    int
	Currency  string
}

func ParseEvent(body []byte) (Event, error) {
	var e Event
	if err := json.Unmarshal(body, &e); err != nil || e.ID == "" {
		return Event{}, errors.New("stripe: bad event")
	}
	return e, nil
}

func (e Event) Paid() (Paid, bool) {
	o := e.Data.Object
	if e.Type != "checkout.session.completed" || o.PaymentStatus != "paid" || o.ClientReferenceID == "" {
		return Paid{}, false
	}
	return Paid{ReportID: o.ClientReferenceID, SessionID: o.ID, Amount: o.AmountTotal, Currency: o.Currency}, true
}
