"use client";

import Link from "next/link";
import { MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics/track";
import type { AwardKey } from "@/lib/awards/meta";
import { SITE_DOMAIN } from "@/lib/config";
import { setHidden, type CurrentReport } from "@/lib/report/current";
import { freeStory, lockedTitles, type StoryItem } from "@/lib/story/items";
import { ArrowIcon, BackIcon, EyeOffIcon, LockIcon } from "../icons";
import { CardContent } from "./CardContent";

const fmt = (n: number) => n.toLocaleString("en-US");

// The free story player, copied from the canvas (3.4): tap the right half or press → or Space for the next card,
// the left half or ← to go back. After the last free card comes "That was the free part".
export function StoryPlayer({
  report,
  items: given,
  readOnly = false,
  onHiddenChange,
}: {
  report: Pick<CurrentReport, "title" | "awards" | "hidden"> &
    Partial<CurrentReport>;
  items?: StoryItem[];
  readOnly?: boolean;
  onHiddenChange?: (hidden: string[]) => void;
}) {
  const paid = given !== undefined;
  const items = given ?? freeStory(report as CurrentReport);
  const locked = paid ? [] : lockedTitles(report as CurrentReport);
  const [i, setI] = useState(0);
  const [end, setEnd] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [hidden, setHiddenState] = useState<string[]>(report.hidden);

  const item = items[i];
  const isHidden = hidden.includes(item.id);
  const next = () =>
    i < items.length - 1
      ? setI(i + 1)
      : paid
        ? undefined
        : (track("free_awards_completed", { awards_seen: items.length }), setEnd(true));
  const prev = () => (end ? setEnd(false) : setI(Math.max(0, i - 1)));
  const download = async () => {
    if (!cardRef.current) return;
    setSaving(true);
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(cardRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        filter: (node) =>
          !(node instanceof HTMLElement && node.dataset.noCapture),
      });
      const link = document.createElement("a");
      link.href = url;
      link.download = `${report.title ?? "awards"}-${item.id}.png`.replace(
        /\s+/g,
        "-",
      );
      link.click();
    } finally {
      setSaving(false);
    }
  };
  const toggleHide = () => {
    const nextHidden = isHidden
      ? hidden.filter((id) => id !== item.id)
      : [...hidden, item.id];
    setHiddenState(nextHidden);
    const kept = nextHidden.filter((id) => id !== "note");
    if (onHiddenChange) onHiddenChange(kept);
    else setHidden(kept as AwardKey[]);
  };

  // Keyboard on a computer: → and Space go forward, ← goes back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input, textarea")
      )
        return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        next();
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const light = item.type === "note"; // the note card is cream with dark ink, like the canvas
  const ink = light ? "#0B0B0C" : "#FFF6D6";
  const year = report.awards.yearInNumbers.ok
    ? report.awards.yearInNumbers.value
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <main className="story">
        <aside
          className="story-list"
          aria-label="Awards in this report"
          style={{ gap: 6 }}
        >
          <div className="d" style={{ fontSize: 32 }}>
            {report.title ?? "Your group"}
          </div>
          <div
            style={{
              font: "500 14px/1.4 var(--font-hanken), sans-serif",
              color: "#6B4A2E",
              marginBottom: 12,
            }}
          >
            {report.source === "sample" ? "Sample chat · " : ""}
            {year?.members ?? 0} members · {fmt(year?.messages ?? 0)} messages
          </div>
          {items.map((x, k) => (
            <button
              key={x.id}
              className="row"
              onClick={() => {
                setI(k);
                setEnd(false);
              }}
              style={{
                background: k === i ? "#0B0B0C" : "transparent",
                color: k === i ? "#FFF6D6" : "#0B0B0C",
              }}
            >
              <span
                style={{
                  width: 26,
                  font: "700 12px/1 var(--font-hanken), sans-serif",
                  opacity: 0.7,
                }}
              >
                {x.type === "note" ? "Note" : x.kicker.match(/\d+/)?.[0]}
              </span>
              <span style={{ flex: 1 }}>
                {x.type === "note" ? "A note about your chat" : x.title}
              </span>
              {hidden.includes(x.id) && <EyeOffIcon size={16} />}
            </button>
          ))}
          <div
            style={{
              height: 1,
              background: "rgba(58,36,20,.15)",
              margin: "8px 0",
            }}
          />
          {locked.length > 0 && (
            <div
              style={{
                font: "700 12px/1 var(--font-hanken), sans-serif",
                letterSpacing: ".1em",
                textTransform: "uppercase",
                color: "#6B4A2E",
                padding: "6px 14px",
              }}
            >
              Locked
            </div>
          )}
          {locked.map((t) => (
            <Link
              key={t}
              className="row"
              href="/paywall"
              style={{ color: "#6B4A2E" }}
            >
              <span
                style={{
                  width: 26,
                  display: "inline-flex",
                  justifyContent: "center",
                }}
              >
                <LockIcon />
              </span>
              {t}
            </Link>
          ))}
        </aside>
        <section className="story-stage" aria-label="Award card">
          <button
            className="btn2 story-arrow"
            onClick={prev}
            aria-label="Previous card"
            style={{ width: 52, padding: 0 }}
          >
            <BackIcon />
          </button>
          <div
            ref={cardRef}
            className="story-card"
            style={{ background: light ? "#FFF6D6" : "#0B0B0C", color: ink }}
          >
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                top: 18,
                left: 20,
                right: 68,
                display: "flex",
                gap: 4,
                zIndex: 3,
              }}
            >
              {items.map((x, k) => (
                <div
                  key={x.id}
                  style={{
                    flex: 1,
                    height: 4,
                    borderRadius: 2,
                    background:
                      k <= i
                        ? ink
                        : light
                          ? "rgba(11,11,12,.18)"
                          : "rgba(255,246,214,.22)",
                  }}
                />
              ))}
            </div>
            {!readOnly && (
              <button
                data-no-capture="true"
                onClick={toggleHide}
                aria-label={
                  isHidden ? "Show this card again" : "Hide this card"
                }
                title={isHidden ? "Show this card again" : "Hide this card"}
                style={{
                  position: "absolute",
                  top: 4,
                  right: 12,
                  zIndex: 4,
                  width: 44,
                  height: 44,
                  borderRadius: 999,
                  border: 0,
                  background: "transparent",
                  color: "inherit",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <EyeOffIcon size={20} />
              </button>
            )}
            {/* One entrance animation for each card: it rises and fades in. */}
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              style={{
                position: "absolute",
                inset: 0,
                padding: "52px 32px 56px",
                boxSizing: "border-box",
                display: "flex",
                flexDirection: "column",
                ...(isHidden ? { filter: "grayscale(1) brightness(.45)" } : {}),
              }}
            >
              <div
                style={{
                  font: "600 12px/1.3 var(--font-hanken), sans-serif",
                  letterSpacing: ".12em",
                  textTransform: "uppercase",
                  opacity: 0.72,
                }}
              >
                {item.kicker}
              </div>
              <CardContent item={item} />
            </motion.div>
            <div
              style={{
                position: "absolute",
                left: 32,
                right: 32,
                bottom: 20,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                font: "600 12px/1 var(--font-hanken), sans-serif",
                letterSpacing: ".06em",
                opacity: 0.7,
                zIndex: 1,
              }}
            >
              <span>{paid ? "" : SITE_DOMAIN}</span>
              <span>
                {i + 1} of {items.length}
              </span>
            </div>
            <button
              data-no-capture="true"
              className="zone"
              style={{ left: 0 }}
              onClick={prev}
              aria-label="Previous card"
            />
            <button
              data-no-capture="true"
              className="zone"
              style={{ right: 0 }}
              onClick={next}
              aria-label="Next card"
            />
            {isHidden && (
              <div
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  transform: "translate(-50%,-50%)",
                  zIndex: 5,
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "14px 20px",
                  borderRadius: 999,
                  background: "#0B0B0C",
                  color: "#FFF6D6",
                  font: "600 15px/1 var(--font-hanken), sans-serif",
                  whiteSpace: "nowrap",
                  boxShadow: "0 12px 30px -12px rgba(0,0,0,.6)",
                }}
              >
                <EyeOffIcon />
                Hidden from sharing
              </div>
            )}
            {end && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  zIndex: 6,
                  borderRadius: 32,
                  background: "#0B0B0C",
                  padding: "56px 32px",
                  boxSizing: "border-box",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  gap: 20,
                }}
              >
                <button
                  onClick={prev}
                  aria-label="Back to the last card"
                  style={{
                    position: "absolute",
                    top: 16,
                    left: 16,
                    width: 44,
                    height: 44,
                    borderRadius: 999,
                    border: 0,
                    background: "transparent",
                    color: "#FFF6D6",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <BackIcon />
                </button>
                <div className="d" style={{ fontSize: 64, color: "#FFF6D6" }}>
                  That was the free part
                </div>
                <p
                  style={{
                    margin: 0,
                    font: "400 17px/1.45 var(--font-hanken), sans-serif",
                    color: "#E8D3AE",
                  }}
                >
                  {locked.length} more awards are ready, with speeches and 5
                  moments of the year.
                </p>
                <Link
                  className="btn"
                  href="/paywall"
                  style={{ background: "#FB923C", color: "#0B0B0C" }}
                >
                  See the other awards
                </Link>
              </div>
            )}
          </div>
          <button
            className="btn2 story-arrow"
            onClick={next}
            aria-label="Next card"
            style={{ width: 52, padding: 0 }}
          >
            <ArrowIcon />
          </button>
        </section>{" "}
        <aside className="story-side" style={{ gap: 18 }}>
          <div
            className="glass"
            style={{
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            {!readOnly && (
              <div
                style={{
                  font: "700 12px/1 var(--font-hanken), sans-serif",
                  letterSpacing: ".1em",
                  textTransform: "uppercase",
                  color: "#6B4A2E",
                }}
              >
                This card
              </div>
            )}
            {!readOnly && (
              <button
                onClick={toggleHide}
                className="row"
                style={{
                  background: "#FFF6D6",
                  border: "1px solid rgba(58,36,20,.18)",
                  minHeight: 52,
                  fontWeight: 600,
                }}
              >
                <EyeOffIcon />
                {isHidden ? "Show this card again" : "Hide this card"}
              </button>
            )}
            {paid && !readOnly && (
              <button
                onClick={download}
                disabled={isHidden || saving}
                className="row"
                style={{
                  background: "#FFF6D6",
                  border: "1px solid rgba(58,36,20,.18)",
                  minHeight: 52,
                  fontWeight: 600,
                }}
              >
                {saving
                  ? "Making the image…"
                  : isHidden
                    ? "Hidden cards cannot be downloaded"
                    : "Download image"}
              </button>
            )}
            {!readOnly && (
              <p
                style={{
                  margin: "-4px 4px 0",
                  font: "400 13px/1.4 var(--font-hanken), sans-serif",
                  color: "#6B4A2E",
                }}
              >
                {isHidden
                  ? "Hidden. It will not appear on your share link or in downloads."
                  : "Hidden cards never appear on your share link."}
              </p>
            )}
          </div>
          {!paid && (
            <Link className="btn" href="/paywall" style={{ width: "100%" }}>
              <LockIcon />
              Unlock all awards
            </Link>
          )}
          <div
            className="story-keys"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              font: "500 14px/1.3 var(--font-hanken), sans-serif",
              color: "#3A2414",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="kbd">→</span>
              <span className="kbd">Space</span>Next card
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="kbd">←</span>Back, or tap the left side
            </div>
          </div>
        </aside>
      </main>
    </MotionConfig>
  );
}
