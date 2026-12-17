import { LockIcon } from "@/components/icons";
import { codeNames } from "@/lib/privacy/names";
import type { Message } from "@/lib/parser/types";

const SHOW = 8;

// "Stays in this browser": the real code book of this chat. It is built here and never sent.
export function CodeBookPanel({ messages }: { messages: Message[] }) {
  const book = codeNames(
    messages
      .filter((m) => m.author !== null && m.type !== "system")
      .map((m) => m.author!),
  );
  const rows = [...book.toCode.entries()];
  return (
    <aside className="glass split-side" style={{ gap: 14, marginTop: 36 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <LockIcon />
        <h2 className="d" style={{ margin: 0, fontSize: 30 }}>
          Stays in this browser
        </h2>
      </div>
      <p
        style={{
          margin: 0,
          font: "500 15px/1.45 var(--font-hanken), sans-serif",
          color: "#3A2414",
        }}
      >
        The real names, and the key that turns codes back into names. The server
        never sees this list.
      </p>
      <div>
        {rows.slice(0, SHOW).map(([name, code]) => (
          <div
            key={code}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              padding: "8px 0",
              borderBottom: "1px solid rgba(58,36,20,.1)",
              font: "500 15px/1.2 var(--font-hanken), sans-serif",
            }}
          >
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {name}
            </span>
            <span style={{ color: "#6B4A2E", flex: "none" }}>{code}</span>
          </div>
        ))}
        {rows.length > SHOW && (
          <div
            style={{
              padding: "8px 0",
              font: "500 14px/1.2 var(--font-hanken), sans-serif",
              color: "#6B4A2E",
            }}
          >
            and {rows.length - SHOW} more
          </div>
        )}
      </div>
    </aside>
  );
}
