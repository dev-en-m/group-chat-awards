"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Device } from "@/lib/device";
import { parseInWorker } from "@/lib/parser/client";
import { messagesBucket, track } from "@/lib/analytics/track";
import { setCurrentReport } from "@/lib/report/current";
import { Header } from "../Header";
import { LockIcon } from "../../components/icons";
import { DropZone, type UploadProblem } from "./DropZone";
import { ExportSteps } from "./ExportSteps";
import { Processing, type Counts } from "./Processing";
import { groupName } from "@/lib/report/groupName";

const MIN_MESSAGES = 50;
const MIN_MEMBERS = 2;
const LARGE_FILE_BYTES = 1_500_000; // about 30,000 messages: show the progress bar

type Phase =
  | { name: "choose"; problem: UploadProblem | null }
  | {
      name: "reading";
      large: boolean;
      linesDone: number;
      linesTotal: number;
      counts: Counts | null;
    };

export function UploadFlow({
  device,
  sample,
}: {
  device: Device;
  sample: boolean;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ name: "choose", problem: null });
  const run = useRef(0); // each file gets a number, so a cancelled run cannot change the screen later

  async function start(file: File, source: "sample" | "upload") {
    const id = ++run.current;
    setPhase({
      name: "reading",
      large: file.size > LARGE_FILE_BYTES,
      linesDone: 0,
      linesTotal: 0,
      counts: null,
    });
    const result = await parseInWorker(file, (linesDone, linesTotal) => {
      if (run.current === id)
        setPhase((p) =>
          p.name === "reading" ? { ...p, linesDone, linesTotal } : p,
        );
    });
    if (run.current !== id) return;
    if (!result.ok) {
      const kind =
        result.reason === "wrong_file_type"
          ? "wrong_file_type"
          : "not_whatsapp_export";
      track("parse_failed", { reason: kind });
      return setPhase({
        name: "choose",
        problem: { kind, fileName: file.name },
      });
    }
    const year = result.awards.yearInNumbers;
    const messages = year.ok ? year.value.messages : 0;
    const members = year.ok ? year.value.members : 0;
    if (messages < MIN_MESSAGES || members < MIN_MEMBERS) {
      track("parse_failed", { reason: "too_small" });
      return setPhase({
        name: "choose",
        problem: { kind: "too_small", fileName: file.name, messages, members },
      });
    }
    setCurrentReport({
      source,
      title: groupName(result.messages),
      messages: result.messages,
      awards: result.awards,
      hidden: [],
    });
    track("parse_succeeded", { members, messages_bucket: messagesBucket(messages) });
    const days = year.ok ? year.value.activeDays : 0;
    setPhase((p) =>
      p.name === "reading" ? { ...p, counts: { messages, members, days } } : p,
    );
  }

  // Next.js keeps a page alive in the background when you leave it (React <Activity>), and shows it again
  // with its old state when you come back. This flow must start fresh on every visit, so when the page
  // is hidden, we reset it and stop listening to any file that is still being read.
  useEffect(
    () => () => {
      run.current++;
      setPhase({ name: "choose", problem: null });
    },
    [],
  );

  // "Try a sample chat" opens /upload?sample=1: we fetch the sample file and run it through the same worker.
  useEffect(() => {
    if (!sample) return;
    track("sample_started");
    fetch("/sample/goa-trip-gang.txt")
      .then((r) => r.blob())
      .then((blob) =>
        start(
          new File([blob], "goa-trip-gang.txt", { type: "text/plain" }),
          "sample",
        ),
      );
  }, [sample]);

  if (phase.name === "reading")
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
        <Processing
          {...phase}
          onCancel={() => {
            run.current++;
            setPhase({ name: "choose", problem: null });
          }}
          onContinue={() => router.push("/awards")}
        />
      </div>
    );
  const onPhone = device !== "desktop";
  return (
    <div
      className="bg"
      style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}
    >
      <Header back />
      <main
        className="page"
        style={{
          flex: 1,
          paddingTop: 8,
          display: "flex",
          flexDirection: "column",
          gap: 28,
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <h1
            className="d"
            style={{ margin: 0, fontSize: "clamp(52px, 11vw, 88px)" }}
          >
            Bring your chat
          </h1>
          <p
            style={{
              margin: 0,
              maxWidth: 360,
              font: "500 16px/1.45 var(--font-hanken), sans-serif",
              color: "#3A2414",
              paddingBottom: 8,
            }}
          >
            {onPhone
              ? "Export it from WhatsApp, save the file, and choose it here. It takes about 1 minute."
              : "Export it on your phone, send it to this computer, and drop it in. It takes about 1 minute."}
          </p>
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 28,
            alignItems: "stretch",
          }}
        >
          <div
            style={{
              flex: "999 1 520px",
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <DropZone
              problem={phase.problem}
              onFile={(file) => {
                track("upload_started", { device });
                void start(file, "upload");
              }}
            />
            <p
              style={{
                margin: 0,
                display: "flex",
                alignItems: "center",
                gap: 10,
                font: "500 15px/1.4 var(--font-hanken), sans-serif",
                color: "#3A2414",
              }}
            >
              <LockIcon />
              Your chat is read on your device. It is never uploaded.
            </p>
          </div>
          <ExportSteps device={device} />
        </div>
      </main>
    </div>
  );
}
