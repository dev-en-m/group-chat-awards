"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import {
  ApiError,
  getMe,
  listReports,
  endSession,
  type ReportSummary,
} from "@/lib/api";
import { loginUrl } from "@/lib/config";

type State =
  | { name: "loading" }
  | { name: "signed-out" }
  | { name: "ready"; email: string; reports: ReportSummary[] }
  | { name: "problem" };

const STATUS = {
  created: "Not paid yet",
  paid: "Paid",
  generated: "Ready",
} as const;
const date = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// "Already paid? Sign in" lands here: the user's reports, newest first.
export default function OverviewPage() {
  const [state, setState] = useState<State>({ name: "loading" });

  useEffect(() => {
    Promise.all([getMe(), listReports()])
      .then(([me, list]) =>
        setState({ name: "ready", email: me.email, reports: list.reports }),
      )
      .catch((e) =>
        setState(
          e instanceof ApiError && e.status === 401
            ? { name: "signed-out" }
            : { name: "problem" },
        ),
      );
  }, []);

  async function out() {
    await endSession();
  }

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
      <Header
        email={state.name === "ready" ? state.email : null}
        onSignOut={out}
      />
      <main
        className="page"
        style={{ flex: 1, display: "flex", flexDirection: "column", gap: 22 }}
      >
        <h1
          className="d title-xl"
          style={{ fontSize: "clamp(52px, 6.5vw, 84px)" }}
        >
          My reports
        </h1>
        {state.name === "loading" && (
          <p role="status" style={body}>
            Loading…
          </p>
        )}
        {state.name === "problem" && (
          <p role="alert" style={body}>
            Something went wrong. Try again.
          </p>
        )}
        {state.name === "signed-out" && (
          <>
            <p style={body}>Sign in to see the reports you saved.</p>
            <a
              className="btn"
              href={loginUrl("/overview")}
              style={{ alignSelf: "flex-start" }}
            >
              Sign in
            </a>
          </>
        )}
        {state.name === "ready" && state.reports.length === 0 && (
          <>
            <p style={body}>No reports yet.</p>
            <Link
              className="btn"
              href="/upload"
              style={{ alignSelf: "flex-start" }}
            >
              Upload a chat
            </Link>
          </>
        )}
        {state.name === "ready" && state.reports.length > 0 && (
          <ul
            className="glass"
            style={{
              maxWidth: 860,
              margin: 0,
              padding: 8,
              listStyle: "none",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {state.reports.map((r) => (
              <li key={r.id}>
                <Link
                  className="row"
                  href={`/report/${r.id}`}
                  style={{ justifyContent: "space-between", flexWrap: "wrap" }}
                >
                  <span style={{ fontWeight: 600 }}>
                    {r.sample ? "Sample chat" : "Your chat"} ·{" "}
                    {date(r.createdAt)}
                  </span>
                  <span style={{ color: "#6B4A2E" }}>{STATUS[r.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
