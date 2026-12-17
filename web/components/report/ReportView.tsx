"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { PlayIcon } from "@/components/icons";
import {
  ApiError,
  getMe,
  getReport,
  endSession,
  type ServerReport,
} from "@/lib/api";
import { loginUrl } from "@/lib/config";
import { setCurrentReport } from "@/lib/report/current";
import { loadSaved, type SavedReport } from "@/lib/report/saved";

type State =
  | { name: "loading" }
  | {
      name: "ready";
      email: string;
      server: ServerReport;
      local: SavedReport | undefined;
    }
  | { name: "problem"; text: string; signIn?: boolean };

// One saved report. The server copy has codes only; the names come from this browser, if it has them.
export function ReportView({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ name: "loading" });

  useEffect(() => {
    Promise.all([getMe(), getReport(id), loadSaved(id)])
      .then(([me, server, local]) =>
        setState({ name: "ready", email: me.email, server, local }),
      )
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401)
          setState({
            name: "problem",
            text: "Sign in to open this report.",
            signIn: true,
          });
        else if (e instanceof ApiError && e.status === 404)
          setState({ name: "problem", text: "This report was not found." });
        else
          setState({
            name: "problem",
            text: "Something went wrong. Try again.",
          });
      });
  }, [id]);

  async function out() {
    await endSession();
  }

  function watch(local: SavedReport) {
    setCurrentReport(local);
    router.push("/awards");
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
        {state.name === "loading" && (
          <p role="status" style={body}>
            Opening your report…
          </p>
        )}
        {state.name === "problem" && (
          <>
            <p role="alert" style={body}>
              {state.text}
            </p>
            {state.signIn ? (
              <a
                className="btn"
                href={loginUrl(`/report/${id}`)}
                style={{ alignSelf: "flex-start" }}
              >
                Sign in
              </a>
            ) : (
              <Link
                className="btn"
                href="/overview"
                style={{ alignSelf: "flex-start" }}
              >
                My reports
              </Link>
            )}
          </>
        )}
        {state.name === "ready" && (
          <>
            <div
              style={{
                font: "700 12px/1 var(--font-hanken), sans-serif",
                letterSpacing: ".1em",
                textTransform: "uppercase",
                color: "#6B4A2E",
              }}
            >
              Report saved · {state.server.sample ? "sample chat" : "your chat"}
            </div>
            <h1
              className="d title-xl"
              style={{ fontSize: "clamp(52px, 6.5vw, 84px)" }}
            >
              Your awards are waiting
            </h1>
            <section
              className="glass"
              style={{
                maxWidth: 720,
                padding: 24,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <h2 className="d" style={{ margin: 0, fontSize: 28 }}>
                What our server has
              </h2>
              <p style={body}>
                Only codes: {state.server.stats.members.slice(0, 6).join(", ")}
                {state.server.stats.members.length > 6
                  ? ` and ${state.server.stats.members.length - 6} more`
                  : ""}
                .
              </p>
              <p style={body}>
                {state.local
                  ? "The real names are in this browser only."
                  : "The real names are on the device that uploaded the chat, not here."}
              </p>
            </section>
            <p style={body}>Next step: pay ₹99 to unlock all awards.</p>
            {state.local && (
              <button
                className="btn2"
                type="button"
                onClick={() => watch(state.local!)}
                style={{ alignSelf: "flex-start" }}
              >
                <PlayIcon />
                Watch the free awards again
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
}
