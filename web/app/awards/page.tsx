"use client";

import Link from "next/link";
import { Header } from "@/components/Header";
import { StoryPlayer } from "@/components/story/StoryPlayer";
import { useCurrentReport } from "@/lib/report/current";

// The free awards. The report comes from the upload flow (in memory; Case 11 adds IndexedDB).
export default function AwardsPage() {
  const report = useCurrentReport();
  return (
    <div className="bg" style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Header />
      {report ? (
        <StoryPlayer key={report.id} report={report} />
      ) : (
        <main className="page" style={{ flex: 1, display: "grid", placeItems: "center" }}>
          <Link className="btn" href="/">No report open. Start again</Link>
        </main>
      )}
    </div>
  );
}