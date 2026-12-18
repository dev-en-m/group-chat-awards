package eval

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"sort"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
	"github.com/dev-en-m/group-chat-awards/api/internal/telemetry"
)

type Payload struct {
	Members    []string                  `json:"members"`
	Stats      map[string]generate.Award `json:"stats"`
	Candidates []generate.Candidate      `json:"candidates"`
	Wide       []generate.Candidate      `json:"wide,omitempty"`
}

type Item struct {
	Name     string  `json:"name"`
	Messages int     `json:"messages"`
	Payload  Payload `json:"payload"`
}

func (i Item) Input() generate.Input {
	return generate.Input{Members: i.Payload.Members, Awards: i.Payload.Stats, Candidates: i.Payload.Candidates}
}

func (i Item) WideInput() generate.Input {
	in := i.Input()
	in.Candidates = i.Payload.Wide
	return in
}

func Load(path string) ([]Item, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var items []Item
	if err := json.Unmarshal(data, &items); err != nil {
		return nil, err
	}
	return items, nil
}

func Metrics(in generate.Input, out generate.Output, fallbacks []string, took time.Duration) map[string]float64 {
	total := float64(len(out.Speeches) + len(out.Moments) + 1)
	moderated := slices.Contains(fallbacks, "moderation")
	share := 1 - float64(len(fallbacks))/total
	if moderated {
		share = 0
	}
	author := map[int]string{}
	for _, c := range in.Candidates {
		author[c.ID] = c.Author
	}
	distinct := map[string]bool{}
	for _, m := range out.Moments {
		distinct[author[m.CandidateID]] = true
	}
	variety := 0.0
	if len(out.Moments) > 0 {
		variety = float64(len(distinct)) / float64(len(out.Moments))
	}
	flag := 0.0
	if moderated {
		flag = 1
	}
	failed := 0.0
	if out.SelectionFailed {
		failed = 1
	}
	return map[string]float64{
		"input_tokens": float64(out.Usage.Input), "output_tokens": float64(out.Usage.Output), "selection_failed": failed,
		"model_field_share": share, "moderated": flag,
		"latency_seconds": took.Seconds(), "moment_author_variety": variety,
	}
}

type Lab interface {
	EnsureDataset(ctx context.Context, name, description string) error
	UpsertDatasetItem(ctx context.Context, dataset, id string, input, metadata any) error
	Generated(ctx context.Context, i telemetry.GenerationInfo) error
	DatasetID(ctx context.Context, name string) (string, error)
	Score(ctx context.Context, trace, id, name string, value float64) error
}

type Rater interface {
	Rate(ctx context.Context, out generate.Output) (float64, bool)
}

type Runner struct {
	Judge    Rater
	Lab      Lab
	Pipeline func(ctx context.Context, in generate.Input) (generate.Output, []string)
	Model    string
	Dataset  string
	Run      string
	Wide     bool
}

type Result struct {
	Name    string
	Metrics map[string]float64
}

func (r *Runner) Upload(ctx context.Context, items []Item) error {
	if err := r.Lab.EnsureDataset(ctx, r.Dataset, "Coded chats cut from the sample chat"); err != nil {
		return fmt.Errorf("dataset: %w", err)
	}
	for _, it := range items {
		if err := r.Lab.UpsertDatasetItem(ctx, r.Dataset, it.Name, it.Payload, map[string]any{"messages": it.Messages}); err != nil {
			return fmt.Errorf("item %s: %w", it.Name, err)
		}
	}
	return nil
}

func (r *Runner) Execute(ctx context.Context, items []Item) ([]Result, error) {
	datasetID, err := r.Lab.DatasetID(ctx, r.Dataset)
	if err != nil {
		return nil, fmt.Errorf("dataset id: %w", err)
	}
	var results []Result
	for _, it := range items {
		in := it.Input()
		if r.Wide {
			in = it.WideInput()
		}
		started := time.Now()
		out, fallbacks := r.Pipeline(ctx, in)
		took := time.Since(started)
		reportID := "eval-" + r.Run + "-" + it.Name
		output, _ := json.Marshal(out)
		awards := 0
		for _, a := range in.Awards {
			if a.OK {
				awards++
			}
		}
		info := telemetry.GenerationInfo{ReportID: reportID, Model: r.Model, PromptVersion: out.PromptVersion, Start: started, End: started.Add(took),
			Fallbacks: fallbacks, Members: len(in.Members), Awards: awards, Candidates: len(in.Candidates), Input: generate.Messages(out.Prompted), Output: string(output),
			InputTokens: out.Usage.Input, OutputTokens: out.Usage.Output, Temperature: generate.Temperature,
			Experiment: &telemetry.Experiment{ID: r.Run, Name: r.Run, DatasetID: datasetID, ItemID: it.Name}}
		if err := r.Lab.Generated(ctx, info); err != nil {
			return nil, fmt.Errorf("trace %s: %w", it.Name, err)
		}
		trace := telemetry.TraceID(reportID)
		metrics := Metrics(in, out, fallbacks, took)
		if r.Judge != nil {
			if score, ok := r.Judge.Rate(ctx, out); ok {
				metrics["judge_moment_quality"] = score
			}
		}
		names := make([]string, 0, len(metrics))
		for name := range metrics {
			names = append(names, name)
		}
		sort.Strings(names)
		for _, name := range names {
			if err := r.Lab.Score(ctx, trace, reportID+"-"+name, name, metrics[name]); err != nil {
				return nil, fmt.Errorf("score %s %s: %w", it.Name, name, err)
			}
		}
		results = append(results, Result{Name: it.Name, Metrics: metrics})
	}
	return results, nil
}
