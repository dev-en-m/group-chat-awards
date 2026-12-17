package telemetry

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

type Langfuse struct {
	Public      string
	Secret      string
	Host        string
	Environment string
	HTTP        *http.Client
}

func New(public, secret, host, environment string) *Langfuse {
	if host == "" {
		host = "https://cloud.langfuse.com"
	}
	if environment == "" {
		environment = "development"
	}
	return &Langfuse{Public: public, Secret: secret, Host: host, Environment: environment, HTTP: &http.Client{Timeout: 5 * time.Second}}
}

type GenerationInfo struct {
	ReportID      string
	Model         string
	PromptVersion string
	Start, End    time.Time
	Fallbacks     []string
	Members       int
	Awards        int
	Candidates    int
	Input, Output string
	UserID        string
	SessionID     string
	InputTokens   int
	OutputTokens  int
	Temperature   float64
	Experiment    *Experiment
}

type Experiment struct{ ID, Name, DatasetID, ItemID string }

func hash(s string, n int) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:n])
}

func traceID(reportID string) string { return hash("trace:"+reportID, 16) }

func str(key, value string) map[string]any {
	return map[string]any{"key": key, "value": map[string]any{"stringValue": value}}
}

func nano(t time.Time) string { return strconv.FormatInt(t.UnixNano(), 10) }

func (l *Langfuse) Generated(ctx context.Context, i GenerationInfo) error {
	level := "DEFAULT"
	if len(i.Fallbacks) > 0 {
		level = "WARNING"
	}
	id := hash("generation:"+i.ReportID, 8)
	usage, _ := json.Marshal(map[string]int{"input": i.InputTokens, "output": i.OutputTokens, "total": i.InputTokens + i.OutputTokens})
	params, _ := json.Marshal(map[string]any{"temperature": i.Temperature})
	attrs := []any{
		str("langfuse.observation.type", "generation"),
		str("langfuse.environment", l.Environment),
		str("langfuse.observation.level", level),
		str("langfuse.observation.model.name", i.Model),
		str("langfuse.observation.model.parameters", string(params)),
		str("langfuse.observation.usage_details", string(usage)),
		str("langfuse.observation.input", i.Input),
		str("langfuse.observation.output", i.Output),
		str("langfuse.observation.metadata.promptVersion", i.PromptVersion),
		str("langfuse.trace.name", "generate-report"),
		str("langfuse.trace.input", i.Input),
		str("langfuse.trace.output", i.Output),
		str("langfuse.trace.tags", `["generate-report"]`),
		str("langfuse.trace.metadata.promptVersion", i.PromptVersion),
		str("langfuse.trace.metadata.members", strconv.Itoa(i.Members)),
		str("langfuse.trace.metadata.awards", strconv.Itoa(i.Awards)),
		str("langfuse.trace.metadata.candidates", strconv.Itoa(i.Candidates)),
		str("langfuse.trace.metadata.fallbackCount", strconv.Itoa(len(i.Fallbacks))),
	}
	if i.UserID != "" {
		attrs = append(attrs, str("user.id", i.UserID))
	}
	if i.SessionID != "" {
		attrs = append(attrs, str("session.id", i.SessionID))
	}
	attrs = append(attrs, i.Experiment.attrs(id)...)
	generation := map[string]any{
		"traceId": traceID(i.ReportID), "spanId": id,
		"name": "generate-report", "kind": 1, "startTimeUnixNano": nano(i.Start), "endTimeUnixNano": nano(i.End),
		"attributes": attrs,
		"events":     []any{},
	}
	if len(i.Fallbacks) > 0 {
		generation["events"] = []any{map[string]any{
			"name": "fallback", "timeUnixNano": nano(i.End),
			"attributes": []any{
				str("fields", fmt.Sprint(i.Fallbacks)),
				str("count", strconv.Itoa(len(i.Fallbacks))),
			},
		}}
	}
	return l.post(ctx, "/api/public/otel/v1/traces", map[string]any{"resourceSpans": []any{map[string]any{
		"resource":   map[string]any{"attributes": []any{str("service.name", "group-chat-awards")}},
		"scopeSpans": []any{map[string]any{"scope": map[string]any{"name": "awards"}, "spans": []any{generation}}},
	}}}, map[string]string{"x-langfuse-ingestion-version": "4"})
}

func TraceID(reportID string) string { return traceID(reportID) }

func (l *Langfuse) Feedback(ctx context.Context, reportID string, value int) error {
	return l.Score(ctx, traceID(reportID), "feedback-"+reportID, "thumbs", float64(value))
}

func (l *Langfuse) Score(ctx context.Context, trace, id, name string, value float64) error {
	return l.post(ctx, "/api/public/scores", map[string]any{
		"id": id, "traceId": trace, "name": name, "value": value, "environment": l.Environment, "dataType": "NUMERIC",
	}, nil)
}

func (l *Langfuse) EnsureDataset(ctx context.Context, name, description string) error {
	return l.post(ctx, "/api/public/v2/datasets", map[string]any{"name": name, "description": description}, nil)
}

func (l *Langfuse) UpsertDatasetItem(ctx context.Context, dataset, id string, input, metadata any) error {
	return l.post(ctx, "/api/public/dataset-items", map[string]any{
		"datasetName": dataset, "id": id, "input": input, "metadata": metadata,
	}, nil)
}

func (l *Langfuse) DatasetID(ctx context.Context, name string) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, l.Host+"/api/public/v2/datasets/"+url.PathEscape(name), nil)
	if err != nil {
		return "", err
	}
	req.SetBasicAuth(l.Public, l.Secret)
	res, err := l.HTTP.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		return "", fmt.Errorf("langfuse: dataset status %d", res.StatusCode)
	}
	var body struct {
		ID string `json:"id"`
	}
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		return "", err
	}
	return body.ID, nil
}

func (e *Experiment) attrs(root string) []any {
	if e == nil {
		return nil
	}
	list := []any{
		str("langfuse.experiment.id", e.ID), str("langfuse.experiment.name", e.Name),
		str("langfuse.experiment.dataset.id", e.DatasetID), str("langfuse.experiment.item.id", e.ItemID),
	}
	if root != "" {
		list = append(list, str("langfuse.experiment.item.root_observation_id", root))
	}
	return list
}

func (l *Langfuse) post(ctx context.Context, path string, body any, headers map[string]string) error {
	data, _ := json.Marshal(body)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, l.Host+path, bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.SetBasicAuth(l.Public, l.Secret)
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	res, err := l.HTTP.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		return fmt.Errorf("langfuse: status %d", res.StatusCode)
	}
	return nil
}
