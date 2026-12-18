"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Header } from "@/components/Header";
import { ArrowIcon } from "@/components/icons";
import { CodeBookPanel } from "@/components/paywall/CodeBookPanel";
import { track } from "@/lib/analytics/track";
import { loginUrl } from "@/lib/config";
import {
  getCurrentReport,
  setCurrentReport,
  useCurrentReport,
} from "@/lib/report/current";
import { loadPending, savePending, strip } from "@/lib/report/saved";
import { submitReport } from "@/lib/report/submit";

const RETURN = "/consent?continue=1"; // where sign-in brings the user back
const noSubscribe = () => () => {};
// True on the page that sign-in sends back. The server render does not know the address, so it says false.
const useResuming = () =>
  useSyncExternalStore(
    noSubscribe,
    () => window.location.search.includes("continue=1"),
    () => false,
  );

export default function ConsentPage() {
  const report = useCurrentReport();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const resumed = useRef(false);
  const resuming = useResuming();

  async function send(fromSignIn: boolean) {
    setBusy(true);
    setProblem(null);
    try {
      const saved = getCurrentReport();
      if (!saved) throw new Error("No report open. Upload the chat again.");
      const result = await submitReport(strip(saved));
      if (result === "sign-in") {
        if (fromSignIn) throw new Error("Sign-in did not finish. Try again.");
        track("sign_in_started");
        window.location.assign(loginUrl(RETURN)); // the report is already in IndexedDB
        return;
      }
      router.replace(`/report/${result.id}`);
    } catch (e) {
      setProblem(
        e instanceof Error ? e.message : "Something went wrong. Try again.",
      );
      setBusy(false);
    }
  }

  async function agree() {
    track("consent_accepted");
    const current = getCurrentReport();
    if (current) await savePending(current); // first save, then leave for sign-in
    await send(false);
  }

  // Back from sign-in: memory is empty, so the report comes back from IndexedDB, then goes out.
  useEffect(() => {
    if (resumed.current || !resuming) return;
    resumed.current = true;
    (async () => {
      const pending = await loadPending();
      if (!pending)
        return setProblem(
          "This report is not in this browser any more. Upload the chat again.",
        );
      setCurrentReport(pending);
      await send(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resuming]);

  const kicker = {
    font: "700 12px/1 var(--font-hanken), sans-serif",
    letterSpacing: ".1em",
    textTransform: "uppercase",
    color: "#6B4A2E",
  } as const;
  const card = {
    padding: 20,
    borderRadius: 22,
    background: "#0B0B0C",
    color: "#FFF6D6",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  } as const;
  const mono = {
    padding: 12,
    borderRadius: 12,
    background: "rgba(255,246,214,.1)",
    font: "500 14px/1.4 ui-monospace, Menlo, monospace",
  } as const;
  const body = (size: number) => ({
    margin: 0,
    font: `500 ${size}px/1.5 var(--font-hanken), sans-serif`,
    color: "#3A2414",
  });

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
          style={{
            flex: 1,
            display: "grid",
            placeItems: "center",
            textAlign: "center",
            gap: 16,
          }}
        >
          <p role="status" style={body(18)}>
            {problem ??
              (resuming
                ? "Opening your report…"
                : "No report open in this browser.")}
          </p>
          <Link className="btn2" href="/">
            Start again
          </Link>
        </main>
      </div>
    );
  }
  return (
    <div
      className="bg"
      style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}
    >
      <Header />
      <main
        className="page split"
        style={{ alignItems: "center", alignContent: "center" }}
      >
        <section className="split-main">
          <div style={kicker}>Before we write your speeches</div>
          <h1
            className="d title-xl"
            style={{ fontSize: "clamp(52px, 6.5vw, 84px)" }}
          >
            Names stay here. Codes go out.
          </h1>
          <p style={{ ...body(18), maxWidth: 560 }}>
            To write the speeches, we send a small, coded part of your chat to
            our server. This is the first time anything leaves your browser. The
            full chat never does.
          </p>
          <div className="two-cards">
            <div style={card}>
              <div className="d" style={{ fontSize: 26, color: "#FB923C" }}>
                1. Statistics
              </div>
              <p
                style={{
                  margin: 0,
                  font: "400 15px/1.45 var(--font-hanken), sans-serif",
                }}
              >
                Every name is a code.
              </p>
              <div style={mono}>
                Member A · 3,412 messages
                <br />
                Member B · 1,118 after 00:00
              </div>
            </div>
            <div style={card}>
              <div className="d" style={{ fontSize: 26, color: "#FB923C" }}>
                2. Up to 120 messages
              </div>
              <p
                style={{
                  margin: 0,
                  font: "400 15px/1.45 var(--font-hanken), sans-serif",
                }}
              >
                Short ones, also coded. The model reads them to pick your best moments.
              </p>
              <div style={mono}>Member E: ok Goa in March. final.</div>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 12,
              alignItems: "center",
            }}
          >
            <button
              className="btn"
              type="button"
              onClick={agree}
              disabled={busy}
              style={{ minHeight: 58, fontSize: 17, opacity: busy ? 0.7 : 1 }}
            >
              {busy ? "Saving your report…" : "Agree and continue"}
              {!busy && <ArrowIcon />}
            </button>
            <Link className="btn2" href="/paywall">
              Not now
            </Link>
          </div>
          {problem && (
            <p
              role="alert"
              style={{ ...body(15), fontWeight: 600, color: "#9A3412" }}
            >
              {problem}
            </p>
          )}
          <p style={body(14)}>
            Next, you sign in and pay ₹99 on a secure page. Then we write your
            speeches.
          </p>
        </section>
        <CodeBookPanel messages={report.messages} />
      </main>
    </div>
  );
}
