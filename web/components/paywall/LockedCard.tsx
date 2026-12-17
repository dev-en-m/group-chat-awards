import { LockIcon } from "@/components/icons";

// One award behind the paywall: number, title, and a blurred bar where the winner will be.
export function LockedCard({
  n,
  title,
  highlight,
}: {
  n: number;
  title: string;
  highlight: boolean;
}) {
  return (
    <div
      style={{
        padding: 18,
        borderRadius: 20,
        background: "#0B0B0C",
        color: "#FFF6D6",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        minHeight: 120,
        boxSizing: "border-box",
        outline: highlight ? "3px solid #FB923C" : undefined,
        outlineOffset: 3,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          font: "700 12px/1 var(--font-hanken), sans-serif",
          letterSpacing: ".08em",
          color: "#E8D3AE",
        }}
      >
        <span>{String(n).padStart(2, "0")}</span>
        <LockIcon />
      </div>
      <div className="d" style={{ fontSize: "clamp(22px, 2.2vw, 28px)" }}>
        {title}
      </div>
      <div
        aria-label="Winner hidden"
        style={{
          marginTop: "auto",
          display: "flex",
          gap: 8,
          alignItems: "center",
        }}
      >
        <span
          style={{
            width: 88,
            maxWidth: "60%",
            height: 18,
            borderRadius: 6,
            background: "#FB923C",
            filter: "blur(6px)",
          }}
        />
        <span
          style={{
            width: 40,
            height: 12,
            borderRadius: 6,
            background: "#E8D3AE",
            filter: "blur(5px)",
            opacity: 0.6,
          }}
        />
      </div>
    </div>
  );
}
