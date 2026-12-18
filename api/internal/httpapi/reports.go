package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"unicode/utf8"

	"github.com/dev-en-m/group-chat-awards/api/internal/store"
	"github.com/go-chi/chi/v5"
)

type ReportStore interface {
	Create(ctx context.Context, userID string, r store.NewReport) (store.ReportSummary, error)
	Get(ctx context.Context, userID, id string) (store.Report, error)
	List(ctx context.Context, userID string) ([]store.ReportSummary, error)
}

type reportHandlers struct{ Deps }

const (
	maxReportBytes = 256 << 10 // 256 KB: 120 messages of 200 characters plus the statistics fit easily
	maxCandidates  = 120
	maxTextRunes   = 200
)

var memberCode = regexp.MustCompile(`^Member [A-Z]{1,2}$`)

// createReportRequest is the coded payload from the browser (lib/privacy/payload.ts).
type createReportRequest struct {
	Sample     bool            `json:"sample"`
	Members    []string        `json:"members"`
	Stats      json.RawMessage `json:"stats"`
	Candidates []candidate     `json:"candidates"`
}

type candidate struct {
	ID     int    `json:"id"`
	Author string `json:"author"`
	Time   int64  `json:"time"`
	Text   string `json:"text"`
}

// validate is the server's own guard. The browser already coded every name; here we refuse
// anything that does not look like codes, and anything larger than the privacy design allows.
func (r createReportRequest) validate() error {
	if len(r.Members) < 2 || len(r.Members) > 300 {
		return errors.New("members: need 2 to 300 codes")
	}
	known := make(map[string]bool, len(r.Members))
	for _, m := range r.Members {
		if !memberCode.MatchString(m) {
			return fmt.Errorf("members: %q is not a code like Member A", m)
		}
		known[m] = true
	}
	if !bytes.HasPrefix(bytes.TrimSpace(r.Stats), []byte("{")) {
		return errors.New("stats: must be a JSON object")
	}
	if len(r.Candidates) > maxCandidates {
		return fmt.Errorf("candidates: at most %d", maxCandidates)
	}
	for _, c := range r.Candidates {
		if !known[c.Author] {
			return fmt.Errorf("candidates: unknown author %q", c.Author)
		}
		if utf8.RuneCountInString(c.Text) > maxTextRunes {
			return fmt.Errorf("candidates: text over %d characters", maxTextRunes)
		}
	}
	return nil
}

// create saves the coded payload and returns the new report id.
func (h *reportHandlers) create(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxReportBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields() // a field we did not plan for is refused, not stored
	var req createReportRequest
	if err := dec.Decode(&req); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeError(w, http.StatusRequestEntityTooLarge, "report is too large")
			return
		}
		writeError(w, http.StatusBadRequest, "report is not valid JSON")
		return
	}
	if err := req.validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	stats, _ := json.Marshal(map[string]any{"members": req.Members, "awards": req.Stats})
	candidates, _ := json.Marshal(req.Candidates)
	report, err := h.Reports.Create(r.Context(), userIDFrom(r.Context()), store.NewReport{Sample: req.Sample, Stats: stats, Candidates: candidates})
	if err != nil {
		h.Log.Error("create report", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	writeJSON(w, http.StatusCreated, report)
}

// get returns one report, to its owner only. Another user's report answers 404, like a missing one.
func (h *reportHandlers) get(w http.ResponseWriter, r *http.Request) {
	report, err := h.Reports.Get(r.Context(), userIDFrom(r.Context()), chi.URLParam(r, "id"))
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "report not found")
		return
	}
	if err != nil {
		h.Log.Error("get report", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	writeJSON(w, http.StatusOK, report)
}

// list returns the user's reports, newest first, for "Already paid? Sign in".
func (h *reportHandlers) list(w http.ResponseWriter, r *http.Request) {
	reports, err := h.Reports.List(r.Context(), userIDFrom(r.Context()))
	if err != nil {
		h.Log.Error("list reports", "error", err)
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"reports": reports})
}
