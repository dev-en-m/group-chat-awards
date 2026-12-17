"use client";

import { useState } from "react";
import { AlertIcon, FileIcon, UploadIcon } from "../../components/icons";

export type UploadProblem =
  | { kind: "wrong_file_type"; fileName: string }
  | { kind: "not_whatsapp_export"; fileName: string }
  | { kind: "too_small"; fileName: string; messages: number; members: number };

type Props = { problem: UploadProblem | null; onFile: (file: File) => void };

const text = {
  margin: 0,
  font: "500 17px/1.45 var(--font-hanken), sans-serif",
  color: "#3A2414",
  maxWidth: 470,
} as const;
const errorBadge = {
  width: 84,
  height: 84,
  borderRadius: 999,
  background: "#FFF6D6",
  border: "2px solid #9A3412",
  color: "#9A3412",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
} as const;

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot) : "file";
}

// The drop zone and its 3 error states, copied from the canvas (3.2 and the 2 error screens).
// "Too small" is not on the canvas: it reuses the "not a chat" layout with its own words.
function Message({ problem }: { problem: UploadProblem | null }) {
  if (!problem)
    return (
      <>
        <span
          style={{
            width: 84,
            height: 84,
            borderRadius: 999,
            background: "#0B0B0C",
            color: "#FFF6D6",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UploadIcon size={36} />
        </span>
        <div className="d" style={{ fontSize: "clamp(32px, 7vw, 48px)" }}>
          Drop your chat here
        </div>
        <p style={text}>One .txt or .zip file, as WhatsApp exports it</p>
      </>
    );
  if (problem.kind === "wrong_file_type")
    return (
      <>
        <span style={errorBadge}>
          <FileIcon size={36} />
        </span>
        <div className="d" style={{ fontSize: "clamp(32px, 7vw, 48px)" }}>
          That is a {extensionOf(problem.fileName)} file
        </div>
        <p style={text}>
          We can only read the .txt or .zip file that WhatsApp makes when you
          export a chat. The steps show how to get it.
        </p>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 16px",
            borderRadius: 14,
            background: "#FFFFFF",
            font: "600 14px/1.2 var(--font-hanken), sans-serif",
            color: "#9A3412",
            maxWidth: "100%",
            overflowWrap: "anywhere",
          }}
        >
          <AlertIcon />
          {problem.fileName} · not supported
        </div>
      </>
    );
  if (problem.kind === "too_small")
    return (
      <>
        <span style={errorBadge}>
          <AlertIcon size={36} />
        </span>
        <div className="d" style={{ fontSize: "clamp(32px, 7vw, 48px)" }}>
          This chat is too small
        </div>
        <p style={text}>
          We need at least 50 messages from at least 2 people to hand out
          awards. {problem.fileName} has{" "}
          {problem.messages.toLocaleString("en-US")}{" "}
          {problem.messages === 1 ? "message" : "messages"} from{" "}
          {problem.members} {problem.members === 1 ? "person" : "people"}.
        </p>
        <p style={{ ...text, fontSize: 15 }}>
          Try a busier group, or export the whole chat again.
        </p>
      </>
    );
  return (
    <>
      <span style={errorBadge}>
        <AlertIcon size={36} />
      </span>
      <div className="d" style={{ fontSize: "clamp(32px, 7vw, 48px)" }}>
        This is not a WhatsApp chat
      </div>
      <p style={text}>
        {problem.fileName} does not look like a WhatsApp export. In an export,
        each line starts with a date and a time, like this:
      </p>
      <div
        style={{
          padding: "12px 16px",
          borderRadius: 14,
          background: "#FFFFFF",
          font: "500 15px/1.3 ui-monospace, Menlo, monospace",
          color: "#3A2414",
          maxWidth: "100%",
          overflowWrap: "anywhere",
        }}
      >
        14/03/26, 22:41 - Priya: who is coming tonight
      </div>
      <p style={{ ...text, fontSize: 15 }}>
        Export the chat again from WhatsApp, and choose Without media.
      </p>
    </>
  );
}

export function DropZone({ problem, onFile }: Props) {
  const [over, setOver] = useState(false);
  return (
    <div
      className="drop-zone"
      role={problem ? "alert" : undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
      style={{
        position: "relative",
        flex: 1,
        borderRadius: 28,
        border: `2px dashed ${over ? "#0B0B0C" : "rgba(58,36,20,.35)"}`,
        background: over ? "rgba(255,246,214,.95)" : "rgba(255,246,214,.6)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        padding: 40,
        boxSizing: "border-box",
        textAlign: "center",
      }}
    >
      <Message problem={problem} />
      <label
        className={problem ? "btn" : "btn2"}
        htmlFor="chatfile"
        style={{ marginTop: 6 }}
      >
        <FileIcon />
        {problem ? "Choose another file" : "Choose a file"}
      </label>
      <input
        id="chatfile"
        type="file"
        accept=".txt,.zip"
        style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so choosing the same file again still works
          if (file) onFile(file);
        }}
      />
    </div>
  );
}
