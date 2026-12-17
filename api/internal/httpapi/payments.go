package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/store"
	"github.com/dev-en-m/group-chat-awards/api/internal/stripe"
	"github.com/go-chi/chi/v5"
)

type PaymentStore interface {
	RecordPaid(ctx context.Context, eventID string, s store.PaidSession) (bool, error)
}

type CheckoutCreator interface {
	CreateCheckout(ctx context.Context, p stripe.Checkout) (string, error)
}

type paymentHandlers struct{ Deps }

const maxWebhookBytes = 64 << 10

type price struct {
	currency string
	amount   int
}

var (
	priceIndia = price{"inr", 9900}
	priceOther = price{"usd", 299}
)

func (h *paymentHandlers) checkout(w http.ResponseWriter, r *http.Request) {
	if h.Checkout == nil {
		writeError(w, http.StatusServiceUnavailable, "payments are not set up")
		return
	}
	var body struct {
		Country string `json:"country"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<10)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		writeError(w, http.StatusBadRequest, "request is not valid JSON")
		return
	}
	id := chi.URLParam(r, "id")
	report, err := h.Reports.Get(r.Context(), userIDFrom(r.Context()), id)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "report not found")
		return
	}
	if err != nil {
		h.Log.Error("checkout: get report", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	if report.Status != "created" {
		writeError(w, http.StatusConflict, "report is already paid")
		return
	}
	p := priceOther
	if body.Country == "IN" {
		p = priceIndia
	}
	url, err := h.Checkout.CreateCheckout(r.Context(), stripe.Checkout{
		ReportID: id, Currency: p.currency, Amount: p.amount,
		SuccessURL: h.FrontendOrigin + "/report/" + id + "?paid=1",
		CancelURL:  h.FrontendOrigin + "/report/" + id,
	})
	if err != nil {
		h.Log.Error("checkout: stripe", "error", err)
		writeError(w, http.StatusBadGateway, "payment provider error")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"url": url})
}

func (h *paymentHandlers) webhook(w http.ResponseWriter, r *http.Request) {
	if h.StripeWebhookSecret == "" || h.Payments == nil {
		writeError(w, http.StatusServiceUnavailable, "payments are not set up")
		return
	}
	payload, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxWebhookBytes))
	if err != nil {
		writeError(w, http.StatusRequestEntityTooLarge, "event is too large")
		return
	}
	if err := stripe.VerifySignature(payload, r.Header.Get("Stripe-Signature"), h.StripeWebhookSecret, time.Now()); err != nil {
		writeError(w, http.StatusBadRequest, "bad signature")
		return
	}
	event, err := stripe.ParseEvent(payload)
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad event")
		return
	}
	paid, ok := event.Paid()
	if !ok {
		w.WriteHeader(http.StatusOK)
		return
	}
	applied, err := h.Payments.RecordPaid(r.Context(), event.ID, store.PaidSession{ReportID: paid.ReportID, SessionID: paid.SessionID, Amount: paid.Amount, Currency: paid.Currency})
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		h.Log.Error("webhook: record paid", "event", event.ID, "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	h.Log.Info("webhook", "event", event.ID, "report", paid.ReportID, "applied", applied)
	w.WriteHeader(http.StatusOK)
}
