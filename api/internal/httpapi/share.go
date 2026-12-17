package httpapi

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
	"github.com/go-chi/chi/v5"
)

const (
	shareLifetime  = 30 * 24 * time.Hour
	maxHiddenCards = 40
	maxCardIDRunes = 40
)

type ShareStore interface {
	Create(ctx context.Context, userID, reportID, code string, hidden []string, expires int64) error
	Revoke(ctx context.Context, userID, reportID string) error
	Public(ctx context.Context, code string) (store.SharedReport, error)
}

type shareHandlers struct{ Deps }

func newShareCode() string {
	b := make([]byte, 16)
	rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

func (h *shareHandlers) create(w http.ResponseWriter, r *http.Request) {
	if h.Shares == nil || h.Generations == nil {
		writeError(w, http.StatusServiceUnavailable, "sharing is not set up")
		return
	}
	var body struct {
		HiddenCards []string `json:"hiddenCards"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8<<10)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		writeError(w, http.StatusBadRequest, "request is not valid JSON")
		return
	}
	if len(body.HiddenCards) > maxHiddenCards || slices.ContainsFunc(body.HiddenCards, func(s string) bool { return len(s) > maxCardIDRunes }) {
		writeError(w, http.StatusBadRequest, "hiddenCards is too long")
		return
	}
	userID, id := userIDFrom(r.Context()), chi.URLParam(r, "id")
	row, err := h.Generations.Load(r.Context(), userID, id)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "report not found")
		return
	}
	if err != nil {
		h.Log.Error("share: load", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	if row.Status != "generated" {
		writeError(w, http.StatusConflict, "write the speeches first")
		return
	}
	code, expires := newShareCode(), time.Now().Add(shareLifetime).Unix()
	if err := h.Shares.Create(r.Context(), userID, id, code, body.HiddenCards, expires); err != nil {
		h.Log.Error("share: create", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"code": code, "expiresAt": expires})
}

func (h *shareHandlers) revoke(w http.ResponseWriter, r *http.Request) {
	if h.Shares == nil {
		writeError(w, http.StatusServiceUnavailable, "sharing is not set up")
		return
	}
	if err := h.Shares.Revoke(r.Context(), userIDFrom(r.Context()), chi.URLParam(r, "id")); err != nil && !errors.Is(err, store.ErrNotFound) {
		h.Log.Error("share: revoke", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *shareHandlers) public(w http.ResponseWriter, r *http.Request) {
	if h.Shares == nil {
		writeError(w, http.StatusServiceUnavailable, "sharing is not set up")
		return
	}
	shared, err := h.Shares.Public(r.Context(), chi.URLParam(r, "code"))
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "this link was removed or has expired")
		return
	}
	if err != nil {
		h.Log.Error("share: public", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	view, err := shareView(shared)
	if err != nil {
		h.Log.Error("share: view", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, view)
}

func shareView(s store.SharedReport) (map[string]any, error) {
	var stats struct {
		Awards map[string]json.RawMessage `json:"awards"`
	}
	var result generate.Output
	if err := json.Unmarshal(s.Stats, &stats); err != nil {
		return nil, err
	}
	if err := json.Unmarshal(s.Result, &result); err != nil {
		return nil, err
	}
	for _, id := range s.Hidden {
		if _, ok := stats.Awards[id]; ok {
			stats.Awards[id] = json.RawMessage(`{"ok":false,"skip":"hidden"}`)
			delete(result.Speeches, id)
		}
	}
	moments := []generate.Moment{}
	for _, m := range result.Moments {
		if !slices.Contains(s.Hidden, "moment-"+strconv.Itoa(m.CandidateID)) {
			moments = append(moments, m)
		}
	}
	result.Moments = moments
	return map[string]any{"awards": stats.Awards, "result": result}, nil
}
