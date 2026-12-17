import JSZip from "jszip";
import type { FailureReason } from "./types";

type ReadResult = { ok: true; text: string } | { ok: false; reason: FailureReason };

// readChatFile turns the chosen file into text. Android shares a .txt file.
// iPhone shares a .zip file with _chat.txt inside (and, with media, many pictures that we skip).
export async function readChatFile(file: File): Promise<ReadResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".txt")) return { ok: true, text: await file.text() };
  if (!name.endsWith(".zip")) return { ok: false, reason: "wrong_file_type" };

  const zip = await JSZip.loadAsync(await file.arrayBuffer()).catch(() => null);
  if (!zip) return { ok: false, reason: "wrong_file_type" };
  const texts = Object.values(zip.files).filter(
    (f) => !f.dir && f.name.toLowerCase().endsWith(".txt") && !f.name.startsWith("__MACOSX/"),
  );
  const chat = texts.find((f) => f.name.endsWith("_chat.txt")) ?? texts[0];
  if (!chat) return { ok: false, reason: "not_whatsapp_export" };
  return { ok: true, text: await chat.async("string") };
}