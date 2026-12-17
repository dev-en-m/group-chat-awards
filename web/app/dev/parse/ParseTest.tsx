"use client";

import { useEffect, useState } from "react";
import { parseInWorker } from "@/lib/parser/client";

export default function ParseTest() {
  const [status, setStatus] = useState("Choose a chat export (.txt or .zip).");
  const [frames, setFrames] = useState(0);

  // This counter only moves while the main thread is free. If parsing froze the page, it would stop.
  useEffect(() => {
    let id = requestAnimationFrame(function tick() {
      setFrames((f) => f + 1);
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  async function onFile(file: File) {
    const started = performance.now();
    const result = await parseInWorker(file, (done, total) =>
      setStatus(`Reading line ${done.toLocaleString()} of ${total.toLocaleString()}...`));
    if (!result.ok) return setStatus(`Failed: ${result.reason}`);
    const types: Record<string, number> = {};
    for (const m of result.messages) types[m.type] = (types[m.type] ?? 0) + 1;
    const members = new Set(result.messages.map((m) => m.author).filter(Boolean)).size;
    const ms = Math.round(performance.now() - started);
    setStatus(`${result.messages.length.toLocaleString()} messages, ${members} members, ${ms} ms. ${JSON.stringify(types)}`);
  }

  return (
    <main style={{ padding: 24, fontFamily: "monospace", display: "grid", gap: 16 }}>
      <h1>Parser test (development only)</h1>
      <input type="file" accept=".txt,.zip" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <p>Frames drawn: {frames}</p>
      <p>{status}</p>
    </main>
  );
}