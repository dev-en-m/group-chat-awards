"use client";

import { useEffect, useState } from "react";
import { useCountUp } from "@/lib/useCountUp";
import { ArrowIcon } from "../../components/icons";

export type Counts = { messages: number; members: number; days: number };

type Props = {
  counts: Counts | null; // null while the worker is still reading
  linesDone: number; // live, from the worker's progress events
  linesTotal: number;
  large: boolean; // the canvas "very large chat" variant, with a progress bar
  onCancel: () => void;
  onContinue: () => void;
};

const line = (on: boolean) =>
  ({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: 18,
    transition: "opacity .3s",
    opacity: on ? 1 : 0.22,
  }) as const;
const label = { fontSize: "clamp(24px, 4vw, 40px)" } as const;
const fmt = (n: number) => n.toLocaleString("en-US");

// "Reading the chat", copied from the canvas (3.3 and the very large chat variant).
// While the worker reads, the message count follows the real lines. Then the real totals count up,
// line by line, and the button appears. The whole show takes about 2 seconds.
export function Processing({
  counts,
  linesDone,
  linesTotal,
  large,
  onCancel,
  onContinue,
}: Props) {
  const [stage, setStage] = useState(0); // 0 messages, 1 members, 2 days, 3 done
  useEffect(() => {
    if (!counts) return;
    const timers = [700, 1200, 1700].map((ms, i) =>
      setTimeout(() => setStage(i + 1), ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [counts]);

  const counted = useCountUp(counts?.messages ?? 0, 700, counts !== null);
  const messages = counts ? counted : linesDone;
  const members = useCountUp(counts?.members ?? 0, 400, stage >= 1);
  const days = useCountUp(counts?.days ?? 0, 400, stage >= 2);
  const percent = linesTotal
    ? Math.round((counts ? 1 : linesDone / linesTotal) * 100)
    : 0;

  return (
    <main
      className="page"
      aria-live="polite"
      style={{
        flex: 1,
        paddingTop: 40,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 34,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          font: "600 15px/1.3 var(--font-hanken), sans-serif",
          color: "#3A2414",
        }}
      >
        <span
          style={{
            flex: "none",
            width: 12,
            height: 12,
            borderRadius: 999,
            background: "#EA580C",
            animation: "pulse 1s ease-in-out infinite",
          }}
        />
        {large
          ? "Big group. This takes a few seconds, and the page stays usable while we count."
          : "Counting in this browser. Nothing is uploaded."}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={line(true)}>
          <span className="d count-label" style={label}>
            Counting
          </span>
          <span
            className="d giant"
            style={{
              fontSize: "clamp(72px, 14vw, 168px)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {fmt(messages)}
          </span>
          <span className="d" style={label}>
            messages
          </span>
        </div>
        <div style={line(stage >= 1)}>
          <span className="d count-label" style={label}>
            Meeting
          </span>
          <span className="d" style={{ fontSize: "clamp(56px, 10vw, 120px)" }}>
            {members}
          </span>
          <span className="d" style={label}>
            members
          </span>
        </div>
        <div style={line(stage >= 2)}>
          <span className="d count-label" style={label}>
            Across
          </span>
          <span className="d" style={{ fontSize: "clamp(56px, 10vw, 120px)" }}>
            {fmt(days)}
          </span>
          <span className="d" style={label}>
            days
          </span>
        </div>
      </div>
      {large && stage < 3 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            maxWidth: 620,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              font: "600 15px/1 var(--font-hanken), sans-serif",
            }}
          >
            <span>Reading the chat in small parts</span>
            <span>{percent}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Reading progress"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            style={{
              height: 12,
              borderRadius: 999,
              background: "rgba(58,36,20,.15)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                borderRadius: 999,
                background: "#0B0B0C",
                width: `${percent}%`,
              }}
            />
          </div>
          <button
            className="btn2"
            onClick={onCancel}
            style={{ alignSelf: "flex-start", marginTop: 8 }}
          >
            Cancel
          </button>
        </div>
      )}
      {stage >= 3 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 16,
            animation: "rise .4s ease-out",
          }}
        >
          <button className="btn" onClick={onContinue} autoFocus>
            The envelope, please
            <ArrowIcon />
          </button>
        </div>
      )}
    </main>
  );
}
