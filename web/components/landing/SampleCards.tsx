import { SITE_DOMAIN } from "@/lib/config";

// The 2 tilted cards on the landing page, copied from the canvas. They show the real sample chat.
const card = {
  position: "absolute",
  width: 272,
  height: 484,
  borderRadius: 26,
  boxShadow: "0 40px 70px -30px rgba(58,36,20,.85)",
  padding: "40px 24px 24px",
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
} as const;
const label = {
  font: "600 10px/1.3 var(--font-hanken), sans-serif",
  letterSpacing: ".12em",
  textTransform: "uppercase",
} as const;

function Progress({ color }: { color: string }) {
  return (
    <div
      style={{
        position: "absolute",
        top: 14,
        left: 16,
        right: 16,
        display: "flex",
        gap: 3,
      }}
    >
      {[1, 1, 0.25].map((opacity, i) => (
        <span
          key={i}
          style={{
            flex: 1,
            height: 3,
            borderRadius: 2,
            background: color,
            opacity,
          }}
        />
      ))}
    </div>
  );
}

export function SampleCards() {
  return (
    <div className="landing-cards" aria-hidden="true">
      <div
        style={{
          ...card,
          left: 110,
          top: 30,
          background: "#FFF6D6",
          color: "#0B0B0C",
          transform: "rotate(7deg)",
          zIndex: 1,
        }}
      >
        <Progress color="#0B0B0C" />
        <div style={{ ...label, color: "#6B4A2E" }}>
          Moment of the year 1 of 5
        </div>
        <div className="d" style={{ fontSize: 44, marginTop: 10 }}>
          Goa is official
        </div>
      </div>
      <div
        style={{
          ...card,
          left: 0,
          top: 0,
          background: "#0B0B0C",
          color: "#FFF6D6",
          transform: "rotate(-5deg)",
          zIndex: 2,
        }}
      >
        <Progress color="#FFF6D6" />
        <div style={{ ...label, opacity: 0.72 }}>
          Award 03 of 12 · Goa Trip Gang
        </div>
        <div className="d" style={{ fontSize: 44, marginTop: 10 }}>
          Night owl
        </div>
        <div
          className="s"
          style={{ fontSize: 18, color: "#E8D3AE", marginTop: 18 }}
        >
          and the award goes to
        </div>
        <div
          className="d"
          style={{ fontSize: 64, color: "#FB923C", marginTop: 4 }}
        >
          Kabir
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 10,
            marginTop: 16,
            paddingTop: 14,
            borderTop: "1px solid rgba(255,246,214,.2)",
          }}
        >
          <span className="d" style={{ fontSize: 44 }}>
            261
          </span>
          <span
            style={{
              font: "500 12px/1.3 var(--font-hanken), sans-serif",
              color: "#E8D3AE",
              paddingBottom: 4,
            }}
          >
            messages between 00:00 and 05:00
          </span>
        </div>
        <p
          style={{
            margin: "14px 0 0",
            font: "400 14px/1.45 var(--font-hanken), sans-serif",
          }}
        >
          The latest one was at 04:11. Sleep is a suggestion, not a rule.
        </p>
        <div
          style={{
            marginTop: "auto",
            font: "600 10px/1 var(--font-hanken), sans-serif",
            letterSpacing: ".06em",
            opacity: 0.7,
          }}
        >
          {SITE_DOMAIN}
        </div>
      </div>
      <span
        style={{
          position: "absolute",
          left: -36,
          top: 40,
          zIndex: 3,
          transform: "rotate(-8deg)",
          display: "inline-flex",
          alignItems: "center",
          padding: "10px 16px",
          borderRadius: 999,
          background: "#FFF6D6",
          font: "700 13px/1 var(--font-hanken), sans-serif",
          letterSpacing: ".06em",
          textTransform: "uppercase",
          boxShadow: "0 10px 24px -12px rgba(58,36,20,.7)",
        }}
      >
        Sample award
      </span>
    </div>
  );
}
