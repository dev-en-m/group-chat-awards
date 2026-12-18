"use client";

import Link from "next/link";
import { Header } from "@/components/Header";
import { Track } from "@/components/Track";
import { BackIcon, CheckIcon } from "@/components/icons";
import { LockedCard } from "@/components/paywall/LockedCard";
import { FINAL_TITLE, FREE, ORDER, TITLES } from "@/lib/awards/meta";
import { useCurrentReport } from "@/lib/report/current";

const PERKS = [
  "All 12 awards for every friend",
  "A funny speech for each award",
  "5 moments of the year, from real messages",
  "Image downloads without the watermark",
  "1 share link for the whole group",
];

// The paywall from the canvas. Only awards that this chat really has are shown as locked cards.
export default function PaywallPage() {
  const report = useCurrentReport();
  if (!report) {
    return (
      <div
        className="bg"
        style={{
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Header />
        <main
          className="page"
          style={{ flex: 1, display: "grid", placeItems: "center" }}
        >
          <Link className="btn" href="/">
            No report open. Start again
          </Link>
        </main>
      </div>
    );
  }
  const locked = ORDER.filter((k) => !FREE.includes(k) && report.awards[k].ok);
  const cards = [
    ...locked.map((k) => ({ key: k as string, title: TITLES[k] })),
    { key: "final", title: FINAL_TITLE },
  ];
  const ghost = report.awards.ghost.ok;
  return (
    <div
      className="bg"
      style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}
    >
      <Track event="paywall_viewed" />
      <Header />
      <main className="page split">
        <section className="split-main" style={{ gap: 24 }}>
          <Link
            href="/awards"
            style={{
              alignSelf: "flex-start",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              minHeight: 44,
              font: "600 15px/1 var(--font-hanken), sans-serif",
              textDecoration: "none",
            }}
          >
            <BackIcon />
            Back to the free awards
          </Link>
          <h1 className="d title-xl">
            {ghost ? "Who is the ghost of the group?" : "Who won the rest?"}
          </h1>
          <div className="locked-grid">
            {cards.map((c, i) => (
              <LockedCard
                key={c.key}
                n={FREE.length + 1 + i}
                title={c.title}
                highlight={c.key === "ghost"}
              />
            ))}
          </div>
        </section>
        <aside className="glass split-side" style={{ gap: 22, marginTop: 52 }}>
          <div>
            <div
              style={{
                font: "700 12px/1 var(--font-hanken), sans-serif",
                letterSpacing: ".1em",
                textTransform: "uppercase",
                color: "#6B4A2E",
              }}
            >
              {cards.length} more awards are ready
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 12,
                marginTop: 14,
              }}
            >
              <span
                className="d"
                style={{ fontSize: "clamp(72px, 6vw, 96px)" }}
              >
                ₹99
              </span>
              <span
                style={{
                  font: "500 15px/1.35 var(--font-hanken), sans-serif",
                  color: "#3A2414",
                  whiteSpace: "nowrap",
                }}
              >
                once, for this report
                <br />
                $2.99 outside India
              </span>
            </div>
          </div>
          <ul
            style={{
              margin: 0,
              padding: 0,
              listStyle: "none",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            {PERKS.map((p) => (
              <li
                key={p}
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "flex-start",
                  font: "500 16px/1.4 var(--font-hanken), sans-serif",
                }}
              >
                <span
                  style={{
                    flex: "none",
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    background: "#0B0B0C",
                    color: "#FFF6D6",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <CheckIcon />
                </span>
                {p}
              </li>
            ))}
          </ul>
          <p
            style={{
              margin: 0,
              padding: "14px 16px",
              borderRadius: 16,
              background: "#FFF6D6",
              font: "500 15px/1.45 var(--font-hanken), sans-serif",
              color: "#3A2414",
            }}
          >
            1 person pays. The whole group watches, with the share link.
          </p>
          <Link
            className="btn"
            href="/consent"
            style={{ width: "100%", minHeight: 58, fontSize: 17 }}
          >
            Unlock all awards
          </Link>
          <p
            style={{
              margin: "-8px 0 0",
              textAlign: "center",
              font: "500 13px/1.4 var(--font-hanken), sans-serif",
              color: "#3A2414",
            }}
          >
            You sign in and pay on the next steps. No subscription.
          </p>
        </aside>
      </main>
    </div>
  );
}
