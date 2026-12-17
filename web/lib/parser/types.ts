import type { Awards } from "../stats/types";

export type MessageType =
  | "text"
  | "media"
  | "voice"
  | "deleted"
  | "edited"
  | "system";

export type Message = {
  time: number; // Unix milliseconds, in the phone's local time
  author: string | null; // null for system lines
  text: string;
  type: MessageType;
};

export type FailureReason =
  | "empty_file"
  | "not_whatsapp_export"
  | "wrong_file_type";

export type ParseResult =
  | { ok: true; messages: Message[] }
  | { ok: false; reason: FailureReason };

// Messages between the page and the parser worker.
export type WorkerRequest = { file: File };
export type WorkerReply =
  | { kind: "progress"; linesDone: number; linesTotal: number }
  | { kind: "failed"; reason: FailureReason }
  | { kind: "done"; messages: Message[]; awards: Awards }
