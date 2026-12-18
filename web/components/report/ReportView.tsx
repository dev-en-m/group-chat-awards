"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { currencyFor, recallCurrency, rememberCurrency, track } from "@/lib/analytics/track";
import { PlayIcon } from "@/components/icons";
import { StoryPlayer } from "@/components/story/StoryPlayer";
import type { ModelOutput } from "@/lib/ai/types";
import { codeNames } from "@/lib/privacy/names";
import { paidStory } from "@/lib/story/paid";
import type { Awards } from "@/lib/stats/types";
import {
  ApiError,
  getMe,
  getReport,
  generateReport,
  createShare,
  revokeShare,
  sendFeedback,
  type ServerReport,
} from "@/lib/api";
import { loginUrl } from "@/lib/config";
import {
  getCountry,
  priceLabel,
  startCheckout,
  waitForPaid,
} from "@/lib/payment/payment";
import { SAMPLE_OUTPUT } from "@/lib/sample/output";
import { setCurrentReport } from "@/lib/report/current";
import { loadSaved, saveHidden, type SavedReport } from "@/lib/report/saved";
import { shareUrl } from "@/lib/share/link";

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
  const [country, setCountry] = useState<string | null>(null);
  const [paying, setPaying] = useState<"idle" | "busy" | "failed">("idle");
  const [late, setLate] = useState(false);
  const [watching, setWatching] = useState(false);
  const [hiddenIds, setHiddenIds] = useState<string[] | null>(null);
  const [link, setLink] = useState<"none" | "busy" | "failed" | string>("none");
  const [copied, setCopied] = useState(false);
  const [rated, setRated] = useState<"none" | "sent">("none");
  const returned = useSearchParams().get("paid") === "1";

  useEffect(() => {
    getCountry().then(setCountry);
  }, []);

  const waiting = !returned ? "idle" : late ? "late" : "waiting";
  const status = state.name === "ready" ? state.server.status : null;
  useEffect(() => {
    if (!returned || status !== "created") return;
    const stop = new AbortController();
    waitForPaid(() => getReport(id), {
      tries: 30,
      delayMs: 2000,
      signal: stop.signal,
    })
      .then(async (done) => {
        if (stop.signal.aborted) return;
        if (!done) return setLate(true);
        track("payment_succeeded", { currency: recallCurrency(window.sessionStorage) });
        const server = await getReport(id);
        setState((old) => (old.name === "ready" ? { ...old, server } : old));
      })
      .catch(() => setLate(true));
    return () => stop.abort();
  }, [returned, status, id]);

  const isSample = state.name === "ready" && state.server.sample;
  const [writing, setWriting] = useState<"idle" | "failed">("idle");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (status !== "paid") return;
    let current = true;
    generateReport(id, isSample ? SAMPLE_OUTPUT : undefined)
      .then((made) => {
        track("speeches_generated", { fallbacks: made.fallbacks });
        return getReport(id);
      })
      .then((server) => {
        if (current)
          setState((old) => (old.name === "ready" ? { ...old, server } : old));
      })
      .catch(() => current && setWriting("failed"));
    return () => {
      current = false;
    };
  }, [status, id, attempt, isSample]);

  const hiddenNow =
    hiddenIds ?? (state.name === "ready" ? (state.local?.hidden ?? []) : []);

  async function makeLink() {
    if (state.name !== "ready") return;
    setLink("busy");
    try {
      const { code } = await createShare(id, hiddenNow);
      const messages = state.local?.messages ?? [];
      const book = codeNames(
        messages
          .filter((m) => m.author && m.type !== "system")
          .map((m) => m.author!),
      );
      track("share_created");
      setLink(shareUrl(code, book));
      setCopied(false);
    } catch {
      setLink("failed");
    }
  }

  async function removeLink() {
    await revokeShare(id);
    setLink("none");
  }

  async function pay() {
    setPaying("busy");
    try {
      const currency = currencyFor(country);
      rememberCurrency(window.sessionStorage, currency);
      track("checkout_started", { currency });
      window.location.assign(await startCheckout(id, country));
    } catch {
      setPaying("failed");
    }
  }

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

  function watch(local: SavedReport) {
    setCurrentReport(local);
    router.push("/awards");
  }

  const body = {
    margin: 0,
    font: "500 17px/1.5 var(--font-hanken), sans-serif",
    color: "#3A2414",
  } as const;
  if (watching && state.name === "ready" && state.server.result) {
    const { local, server } = state;
    const messages = local?.messages ?? [];
    const book = codeNames(
      messages
        .filter((m) => m.author && m.type !== "system")
        .map((m) => m.author!),
    );
    const report = {
      title: local?.title ?? null,
      messages,
      awards: local?.awards ?? (server.stats.awards as Awards),
      hidden: [],
    };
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
        <button
          className="btn2"
          type="button"
          onClick={() => setWatching(false)}
          style={{ position: "fixed", left: 16, bottom: 16, zIndex: 20 }}
        >
          Back to my report
        </button>
        <StoryPlayer
          report={{ ...report, hidden: hiddenNow as typeof report.hidden }}
          items={paidStory(report, server.result as ModelOutput, book)}
          onHiddenChange={(ids) => {
            setHiddenIds(ids);
            setLink("none");
            saveHidden(id, ids);
          }}
        />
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
            {state.server.status === "created" && waiting === "idle" && (
              <>
                <button
                  className="btn"
                  type="button"
                  onClick={pay}
                  disabled={paying === "busy"}
                  style={{ alignSelf: "flex-start" }}
                >
                  {paying === "busy"
                    ? "Opening checkout…"
                    : `Pay ${priceLabel(country)} to unlock all awards`}
                </button>
                {paying === "failed" && (
                  <p role="alert" style={body}>
                    We could not open the checkout. Try again.
                  </p>
                )}
              </>
            )}
            {state.server.status === "created" && waiting === "waiting" && (
              <p role="status" style={body}>
                Confirming your payment… This takes a few seconds.
              </p>
            )}
            {state.server.status === "created" && waiting === "late" && (
              <p role="status" style={body}>
                We have not heard from the payment provider yet. Reload this
                page in a minute. You will not be charged twice.
              </p>
            )}
            {state.server.status !== "created" && (
              <p role="status" style={{ ...body, fontWeight: 700 }}>
                Payment received. Your awards are unlocked.
              </p>
            )}
            {state.server.status === "paid" && writing === "idle" && (
              <p role="status" style={body}>
                Writing your speeches… This takes about 20 seconds.
              </p>
            )}
            {state.server.status === "paid" && writing === "failed" && (
              <>
                <p role="alert" style={body}>
                  The speeches did not finish. Your payment is safe.
                </p>
                <button
                  className="btn2"
                  type="button"
                  style={{ alignSelf: "flex-start" }}
                  onClick={() => {
                    setWriting("idle");
                    setAttempt((n) => n + 1);
                  }}
                >
                  Try again
                </button>
              </>
            )}
            {state.server.status === "generated" && (
              <>
                <p role="status" style={body}>
                  Your speeches and 5 moments are ready.
                  {!state.local &&
                    " The real names are on the device that uploaded the chat, so you see codes here."}
                </p>
                <div
                  role="group"
                  aria-label="Rate the speeches"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  {rated === "sent" ? (
                    <span style={body}>Thanks for the feedback.</span>
                  ) : (
                    <>
                      <span style={body}>Were the speeches funny?</span>
                      {([1, 0] as const).map((value) => (
                        <button
                          key={value}
                          className="btn2"
                          type="button"
                          aria-label={value ? "Thumbs up" : "Thumbs down"}
                          onClick={() => {
                            setRated("sent");
                            sendFeedback(id, value).catch(() =>
                              setRated("none"),
                            );
                          }}
                        >
                          {value ? "👍" : "👎"}
                        </button>
                      ))}
                    </>
                  )}
                </div>
                <button
                  className="btn"
                  type="button"
                  onClick={() => setWatching(true)}
                  style={{ alignSelf: "flex-start" }}
                >
                  <PlayIcon />
                  Watch all awards
                </button>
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
                    Share with your group
                  </h2>
                  <p style={body}>
                    {hiddenNow.length} hidden{" "}
                    {hiddenNow.length === 1 ? "card stays" : "cards stay"} off
                    the link. The real names travel in the part of the link
                    after the # sign. Our server never receives that part.
                  </p>
                  {link.startsWith("http") ? (
                    <>
                      <input
                        readOnly
                        value={link}
                        aria-label="Share link"
                        onFocus={(e) => e.currentTarget.select()}
                        style={{
                          font: "500 15px/1.4 var(--font-hanken), sans-serif",
                          padding: "12px 14px",
                          borderRadius: 12,
                          border: "1px solid rgba(58,36,20,.25)",
                          background: "#FFF6D6",
                          color: "#3A2414",
                          width: "100%",
                        }}
                      />
                      <div
                        style={{ display: "flex", gap: 12, flexWrap: "wrap" }}
                      >
                        <button
                          className="btn"
                          type="button"
                          onClick={() =>
                            navigator.clipboard
                              .writeText(link)
                              .then(() => setCopied(true))
                          }
                        >
                          {copied ? "Copied" : "Copy link"}
                        </button>
                        <button
                          className="btn2"
                          type="button"
                          onClick={removeLink}
                        >
                          Remove link
                        </button>
                      </div>
                      <p style={{ ...body, fontSize: 14 }}>
                        The link works for 30 days. Hide or show cards in the
                        story, then create the link again.
                      </p>
                    </>
                  ) : (
                    <>
                      <button
                        className="btn"
                        type="button"
                        onClick={makeLink}
                        disabled={link === "busy"}
                        style={{ alignSelf: "flex-start" }}
                      >
                        {link === "busy" ? "Creating…" : "Create share link"}
                      </button>
                      {link === "failed" && (
                        <p role="alert" style={body}>
                          We could not create the link. Try again.
                        </p>
                      )}
                    </>
                  )}
                </section>
              </>
            )}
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
