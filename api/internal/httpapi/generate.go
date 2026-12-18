package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
	"github.com/dev-en-m/group-chat-awards/api/internal/store"
	"github.com/dev-en-m/group-chat-awards/api/internal/telemetry"
	"github.com/go-chi/chi/v5"
)

const dailyLimit = 10

type GenerateStore interface {
	Load(ctx context.Context, userID, id string) (store.ForGenerate, error)
	CountToday(ctx context.Context, userID string) (int, error)
	Save(ctx context.Context, userID, id string, result []byte, version, model string) (bool, error)
}

type Generating interface {
	Generate(ctx context.Context, in generate.Input) (generate.Output, []string)
}

type Telemetry interface {
	Generated(ctx context.Context, i telemetry.GenerationInfo) error
	Feedback(ctx context.Context, reportID string, value int) error
}

type generateHandlers struct{ Deps }

func (h *generateHandlers) generate(w http.ResponseWriter, r *http.Request) {
	if h.Generations == nil {
		writeError(w, http.StatusServiceUnavailable, "speeches are not set up")
		return
	}
	userID, id := userIDFrom(r.Context()), chi.URLParam(r, "id")
	row, err := h.Generations.Load(r.Context(), userID, id)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "report not found")
		return
	}
	if err != nil {
		h.Log.Error("generate: load", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	switch row.Status {
	case "created":
		writeError(w, http.StatusPaymentRequired, "pay first")
		return
	case "generated":
		h.sendStored(w, r, userID, id, 0)
		return
	}
	var body struct {
		Result json.RawMessage `json:"result"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, maxReportBytes)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		writeError(w, http.StatusBadRequest, "request is not valid JSON")
		return
	}
	if n, err := h.Generations.CountToday(r.Context(), userID); err == nil && n >= dailyLimit {
		writeError(w, http.StatusTooManyRequests, "daily limit reached, try again tomorrow")
		return
	}
	in, err := inputFrom(row)
	if err != nil {
		h.Log.Error("generate: stored report", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	var out generate.Output
	var fallbacks []string
	model := "stored"
	if row.Sample && len(body.Result) > 0 {
		out, fallbacks = generate.Check(body.Result, in)
	} else {
		if h.Generator == nil {
			writeError(w, http.StatusServiceUnavailable, "speeches are not set up")
			return
		}
		started := time.Now()
		out, fallbacks = h.Generator.Generate(r.Context(), in)
		model = h.ModelName
		h.trace(r.Context(), id, in, out, fallbacks, started, userID, sessionIDFrom(r))
	}
	result, _ := json.Marshal(out)
	saved, err := h.Generations.Save(r.Context(), userID, id, result, out.PromptVersion, model)
	if err != nil {
		h.Log.Error("generate: save", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	if !saved {
		h.sendStored(w, r, userID, id, 0)
		return
	}
	h.Log.Info("generated", "report", id, "fallbacks", fallbacks)
	writeJSON(w, http.StatusOK, map[string]any{"result": out, "fallbacks": len(fallbacks)})
}

func (h *generateHandlers) sendStored(w http.ResponseWriter, r *http.Request, userID, id string, fallbacks int) {
	report, err := h.Reports.Get(r.Context(), userID, id)
	if err != nil {
		h.Log.Error("generate: read result", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"result": report.Result, "fallbacks": fallbacks})
}

func inputFrom(row store.ForGenerate) (generate.Input, error) {
	var stats struct {
		Members []string                  `json:"members"`
		Awards  map[string]generate.Award `json:"awards"`
	}
	var in generate.Input
	if err := json.Unmarshal(row.Stats, &stats); err != nil {
		return in, err
	}
	if err := json.Unmarshal(row.Candidates, &in.Candidates); err != nil {
		return in, err
	}
	in.Members, in.Awards = stats.Members, stats.Awards
	return in, nil
}

func sessionIDFrom(r *http.Request) string {
	c, err := r.Cookie(providerCookie)
	if err != nil {
		return ""
	}
	return c.Value
}

func (h *generateHandlers) trace(ctx context.Context, id string, in generate.Input, out generate.Output, fallbacks []string, started time.Time, userID, sessionID string) {
	if h.Telemetry == nil {
		return
	}
	awards := 0
	for _, a := range in.Awards {
		if a.OK {
			awards++
		}
	}
	output, _ := json.Marshal(out)
	info := telemetry.GenerationInfo{ReportID: id, Model: h.ModelName, PromptVersion: out.PromptVersion, Start: started, End: time.Now(),
		Fallbacks: fallbacks, Members: len(in.Members), Awards: awards, Candidates: len(in.Candidates),
		Input: generate.Messages(out.Prompted), Output: string(output),
		UserID: userID, SessionID: sessionID, InputTokens: out.Usage.Input, OutputTokens: out.Usage.Output, Temperature: generate.Temperature}
	go func(ctx context.Context) {
		ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
		defer cancel()
		if err := h.Telemetry.Generated(ctx, info); err != nil {
			h.Log.Warn("telemetry: generated", "error", err)
		}
	}(context.WithoutCancel(ctx))
}

func (h *generateHandlers) feedback(w http.ResponseWriter, r *http.Request) {
	if h.Generations == nil {
		writeError(w, http.StatusServiceUnavailable, "feedback is not set up")
		return
	}
	var body struct {
		Value int `json:"value"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<10)).Decode(&body); err != nil || (body.Value != 0 && body.Value != 1) {
		writeError(w, http.StatusBadRequest, "value must be 0 or 1")
		return
	}
	id := chi.URLParam(r, "id")
	row, err := h.Generations.Load(r.Context(), userIDFrom(r.Context()), id)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "report not found")
		return
	}
	if err != nil {
		h.Log.Error("feedback: load", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	if row.Status != "generated" {
		writeError(w, http.StatusConflict, "no speeches to rate yet")
		return
	}
	if h.Telemetry != nil {
		go func(ctx context.Context) {
			ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
			defer cancel()
			if err := h.Telemetry.Feedback(ctx, id, body.Value); err != nil {
				h.Log.Warn("telemetry: feedback", "error", err)
			}
		}(context.WithoutCancel(r.Context()))
	}
	w.WriteHeader(http.StatusNoContent)
}
