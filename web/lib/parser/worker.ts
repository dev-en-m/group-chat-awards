import { parseChat } from "./parse";
import { readChatFile } from "./readFile";
import type { WorkerReply, WorkerRequest } from "./types";

// Inside a worker, `self` is the worker itself. Its postMessage takes one argument.
const worker = self as unknown as Worker;
const reply = (message: WorkerReply) => worker.postMessage(message);

worker.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const read = await readChatFile(event.data.file);
  if (!read.ok) return reply({ kind: "failed", reason: read.reason });
  const result = parseChat(read.text, (linesDone, linesTotal) =>
    reply({ kind: "progress", linesDone, linesTotal }),
  );
  reply(
    result.ok
      ? { kind: "done", messages: result.messages }
      : { kind: "failed", reason: result.reason },
  );
};
