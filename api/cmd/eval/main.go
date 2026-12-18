package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"sort"
	"time"

	"github.com/dev-en-m/group-chat-awards/api/internal/eval"
	"github.com/dev-en-m/group-chat-awards/api/internal/generate"
	"github.com/dev-en-m/group-chat-awards/api/internal/telemetry"
)

func main() {
	dataset := flag.String("dataset", "cmd/eval/dataset.json", "dataset file")
	name := flag.String("name", "sample-chats", "Langfuse dataset name")
	run := flag.String("run", "", "run name, for example speeches-1-baseline")
	wide := flag.Bool("wide", false, "send the wide candidate pool so that the model picks first")
	judge := flag.Bool("judge", false, "rate the moments with a second model")
	judgeModel := flag.String("judge-model", "gpt-4o", "model that rates the moments")
	upload := flag.Bool("upload", false, "upload the dataset items first")
	flag.Parse()
	key, public, secret := os.Getenv("OPENAI_API_KEY"), os.Getenv("LANGFUSE_PUBLIC_KEY"), os.Getenv("LANGFUSE_SECRET_KEY")
	if *run == "" || key == "" || public == "" || secret == "" {
		fmt.Fprintln(os.Stderr, "need -run, OPENAI_API_KEY, LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY")
		os.Exit(2)
	}
	model := os.Getenv("OPENAI_MODEL")
	if model == "" {
		model = "gpt-4o-mini"
	}
	client := generate.NewOpenAI(key, model)
	gen := &generate.Generator{LLM: client, Mod: client, Timeout: 20 * time.Second}
	r := &eval.Runner{
		Lab: telemetry.New(public, secret, os.Getenv("LANGFUSE_HOST"), "evaluation"), Model: model, Dataset: *name, Run: *run, Wide: *wide,
		Pipeline: func(ctx context.Context, in generate.Input) (generate.Output, []string) { return gen.Generate(ctx, in) },
	}
	if *judge {
		rater := generate.NewOpenAI(key, *judgeModel)
		rater.Temperature = 0
		r.Judge = &eval.Judge{LLM: rater, Timeout: 30 * time.Second}
	}
	items, err := eval.Load(*dataset)
	if err != nil {
		fail(err)
	}
	ctx := context.Background()
	if *upload {
		if err := r.Upload(ctx, items); err != nil {
			fail(err)
		}
	}
	results, err := r.Execute(ctx, items)
	if err != nil {
		fail(err)
	}
	for _, res := range results {
		keys := make([]string, 0, len(res.Metrics))
		for k := range res.Metrics {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		fmt.Printf("%-20s", res.Name)
		for _, k := range keys {
			fmt.Printf(" %s=%.2f", k, res.Metrics[k])
		}
		fmt.Println()
	}
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, err)
	os.Exit(1)
}
