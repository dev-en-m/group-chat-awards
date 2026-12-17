"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { StoryPlayer } from "@/components/story/StoryPlayer";
import { ApiError, getShared } from "@/lib/api";
import type { ModelOutput } from "@/lib/ai/types";
import { decodeNames, restoreDeep } from "@/lib/share/link";
import type { Awards } from "@/lib/stats/types";
import type { StoryItem } from "@/lib/story/items";
import { paidStory } from "@/lib/story/paid";

type State =
  | { name: "loading" }
  | { name: "ready"; items: StoryItem[]; awards: Awards }
  | { name: "gone" }
  | { name: "problem" };

export function SharedView({ code }: { code: string }) {
  const [state, setState] = useState<State>({ name: "loading" });

  useEffect(() => {
    const book = decodeNames(window.location.hash.slice(1));
    getShared(code)
      .then((shared) => {
        const report = {
          title: null,
          messages: [],
          awards: shared.awards as Awards,
          hidden: [],
        };
        const items = paidStory(report, shared.result as ModelOutput, {
          toCode: new Map(),
          toName: new Map(),
        })
          .filter((item) => item.type !== "note")
          .map((item) => restoreDeep(item, book));
        setState({ name: "ready", items, awards: report.awards });
      })
      .catch((e) =>
        setState(
          e instanceof ApiError && e.status === 404
            ? { name: "gone" }
            : { name: "problem" },
        ),
      );
  }, [code]);

  const body = {
    margin: 0,
    font: "500 17px/1.5 var(--font-hanken), sans-serif",
    color: "#3A2414",
  } as const;
  return (
    <div
      className="bg"
      style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}
    >
      <Header />
      {state.name === "ready" ? (
        <StoryPlayer
          report={{ title: null, awards: state.awards, hidden: [] }}
          items={state.items}
          readOnly
        />
      ) : (
        <main
          className="page"
          style={{ flex: 1, display: "flex", flexDirection: "column", gap: 22 }}
        >
          {state.name === "loading" && (
            <p role="status" style={body}>
              Opening the awards…
            </p>
          )}
          {state.name === "gone" && (
            <>
              <h1
                className="d title-xl"
                style={{ fontSize: "clamp(40px, 6vw, 72px)" }}
              >
                This link was removed or has expired
              </h1>
              <p style={body}>Ask the person who shared it for a new link.</p>
            </>
          )}
          {state.name === "problem" && (
            <p role="alert" style={body}>
              Something went wrong. Try again.
            </p>
          )}
          {state.name !== "loading" && (
            <Link className="btn" href="/" style={{ alignSelf: "flex-start" }}>
              Make awards for your group
            </Link>
          )}
        </main>
      )}
    </div>
  );
}
