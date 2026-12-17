"use client";

import Link from "next/link";
import { getCurrentReport } from "@/lib/report/current";

// A stand-in until the story player in Case 10: it proves that the report arrived.
export default function AwardsPage() {
  const report = getCurrentReport();
  const year = report?.awards.yearInNumbers;
  return (
    <main
      className="bg page"
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        textAlign: "center",
      }}
    >
      {year?.ok ? (
        <div>
          <p className="d" style={{ fontSize: 44, margin: 0 }}>
            The year in numbers
          </p>
          <p
            className="d giant"
            style={{ fontSize: "clamp(72px, 16vw, 160px)", margin: 0 }}
          >
            {year.value.messages.toLocaleString("en-US")}
          </p>
          <p style={{ font: "500 17px/1.4 var(--font-hanken), sans-serif" }}>
            messages. The story cards come in Case 10.
          </p>
        </div>
      ) : (
        <Link className="btn" href="/">
          No report open. Start again
        </Link>
      )}
    </main>
  );
}
