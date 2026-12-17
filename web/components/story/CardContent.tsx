import type { StoryItem } from "@/lib/story/items";

// The inside of each card type, copied from the canvas (3.4). Case 15 adds the paid types.
const cream = "#FFF6D6",
  sand = "#E8D3AE",
  orange = "#FB923C";
const speech = {
  margin: "22px 0 0",
  font: "400 18px/1.45 var(--font-hanken), sans-serif",
  color: cream,
} as const;
const goesTo = { fontSize: 24, color: sand } as const;

// Long names get a smaller size, so they never run off the card.
const nameSize = (name: string, big: number, small: number) =>
  name.length > 9 ? small : big;
const oneLine = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
} as const;

export function CardContent({ item }: { item: StoryItem }) {
  if (item.type === "note")
    return (
      <>
        <h2
          className="d"
          style={{
            margin: "14px 0 0",
            fontSize: item.skipped.length > 3 ? 48 : 64,
            color: "#0B0B0C",
          }}
        >
          {item.title}
        </h2>
        <p
          style={{
            margin: "16px 0 0",
            font: "400 16px/1.4 var(--font-hanken), sans-serif",
            color: "#3A2414",
          }}
        >
          {item.intro}
        </p>
        <div
          style={{
            marginTop: 14,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          {item.skipped.map((s) => (
            <div
              key={s.title}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                padding: "9px 12px",
                borderRadius: 12,
                background: "#FFFFFF",
                font: "600 14px/1.2 var(--font-hanken), sans-serif",
              }}
            >
              <span>{s.title}</span>
              <span
                style={{
                  color: "#6B4A2E",
                  fontWeight: 500,
                  textAlign: "right",
                }}
              >
                {s.reason}
              </span>
            </div>
          ))}
        </div>
        <p
          className="s"
          style={{
            margin: "18px 0 0",
            fontSize: 24,
            lineHeight: 1.15,
            color: "#3A2414",
          }}
        >
          {item.outro}
        </p>
      </>
    );

  const title = (
    <h2
      className="d"
      style={{ margin: "14px 0 0", fontSize: 58, color: cream }}
    >
      {item.title}
    </h2>
  );
  if (item.type === "numbers")
    return (
      <>
        {title}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 12,
            marginTop: 28,
          }}
        >
          {item.nums.map((n) => (
            <div
              key={n.l}
              style={{
                padding: 16,
                borderRadius: 20,
                background: "rgba(255,246,214,.08)",
                border: "1px solid rgba(255,246,214,.14)",
              }}
            >
              <div className="d" style={{ fontSize: 44, color: orange }}>
                {n.v}
              </div>
              <div
                style={{
                  marginTop: 8,
                  font: "500 14px/1.3 var(--font-hanken), sans-serif",
                  color: sand,
                }}
              >
                {n.l}
              </div>
            </div>
          ))}
        </div>
        <p style={{ ...speech, marginTop: 24 }}>{item.speech}</p>
      </>
    );
  if (item.type === "rank")
    return (
      <>
        {title}
        <div
          style={{
            marginTop: 18,
            display: "flex",
            alignItems: "baseline",
            gap: 10,
            minWidth: 0,
          }}
        >
          <span
            className="s"
            style={{ fontSize: 22, color: sand, flex: "none" }}
          >
            and the award goes to
          </span>
          <span
            className="d"
            style={{
              fontSize: nameSize(item.winner, 40, 28),
              color: orange,
              ...oneLine,
            }}
          >
            {item.winner}
          </span>
        </div>
        <div
          style={{
            marginTop: 18,
            display: "flex",
            flexDirection: "column",
            gap: 9,
          }}
        >
          {item.ranks.map((r) => (
            <div
              key={r.name}
              style={{
                display: "grid",
                gridTemplateColumns: "84px 1fr 52px",
                alignItems: "center",
                gap: 10,
                font: "600 14px/1 var(--font-hanken), sans-serif",
                color: cream,
              }}
            >
              <span style={oneLine}>{r.name}</span>
              <span
                style={{
                  height: 14,
                  borderRadius: 7,
                  background: "rgba(255,246,214,.1)",
                  overflow: "hidden",
                }}
              >
                <span
                  style={{
                    display: "block",
                    height: "100%",
                    width: `${r.w}%`,
                    background: orange,
                    borderRadius: 7,
                  }}
                />
              </span>
              <span style={{ textAlign: "right", color: sand }}>{r.count}</span>
            </div>
          ))}
        </div>
        <p style={{ ...speech, marginTop: 20, fontSize: 17 }}>{item.speech}</p>
      </>
    );
  if (item.type === "moment")
    return (
      <>
        {title}
        <p style={{ ...speech, marginTop: 28, fontSize: 22 }}>{item.caption}</p>
        {item.quote && (
          <p
            className="s"
            style={{
              margin: "24px 0 0",
              fontSize: 20,
              color: sand,
              borderLeft: `3px solid ${orange}`,
              paddingLeft: 14,
              overflowWrap: "anywhere",
            }}
          >
            {item.quote}
          </p>
        )}
      </>
    );
  if (item.type === "final")
    return (
      <>
        {title}
        <p style={{ ...speech, marginTop: 18, fontSize: 17 }}>
          {item.personality}
        </p>
        <ul
          style={{
            listStyle: "none",
            margin: "18px 0 0",
            padding: 0,
            display: "grid",
            gap: 6,
            font: "500 15px/1.3 var(--font-hanken), sans-serif",
            color: cream,
          }}
        >
          {item.certificates.map((c) => (
            <li
              key={c.title}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <span style={{ color: sand }}>{c.title}</span>
              <span style={{ color: orange, ...oneLine }}>{c.winner}</span>
            </li>
          ))}
        </ul>
      </>
    );
  return (
    <>
      {title}
      <div className="s" style={{ ...goesTo, marginTop: 28 }}>
        and the award goes to
      </div>
      <div
        className="d"
        style={{
          fontSize: nameSize(item.winner, 92, 60),
          color: orange,
          marginTop: 8,
          overflowWrap: "anywhere",
        }}
      >
        {item.winner}
      </div>
      <div
        style={{
          marginTop: 28,
          display: "flex",
          alignItems: "flex-end",
          gap: 14,
          paddingTop: 20,
          borderTop: "1px solid rgba(255,246,214,.2)",
        }}
      >
        <span className="d" style={{ fontSize: 64, color: cream }}>
          {item.stat}
        </span>
        <span
          style={{
            font: "500 15px/1.3 var(--font-hanken), sans-serif",
            color: sand,
            paddingBottom: 6,
            maxWidth: 200,
          }}
        >
          {item.statLabel}
        </span>
      </div>
      <p style={speech}>{item.speech}</p>
    </>
  );
}
