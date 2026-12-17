import type { FailureReason, Message, WorkerReply } from "./types";

import type { Awards } from "../stats/types";

export type ParsedChat = { ok: true; messages: Message[]; awards: Awards } | { ok: false; reason: FailureReason };

// parseInWorker reads and parses the file on a second thread, so the page keeps moving.
export function parseInWorker(file: File, onProgress: (linesDone: number, linesTotal: number) => void): Promise<ParsedChat> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      const r = event.data;
      if (r.kind === "progress") return onProgress(r.linesDone, r.linesTotal);
      worker.terminate();
      resolve(r.kind === "done" ? { ok: true, messages: r.messages, awards: r.awards } : { ok: false, reason: r.reason });
    };
    worker.onerror = () => {
      worker.terminate();
      resolve({ ok: false, reason: "not_whatsapp_export" });
    };
    worker.postMessage({ file });
  });
}

