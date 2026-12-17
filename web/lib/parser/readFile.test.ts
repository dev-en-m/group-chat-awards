import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { iphone } from "./fixtures";
import { readChatFile } from "./readFile";

async function zipFile(files: Record<string, string>, name = "WhatsApp Chat - Goa.zip"): Promise<File> {
  const zip = new JSZip();
  for (const [path, text] of Object.entries(files)) zip.file(path, text);
  return new File([await zip.generateAsync({ type: "arraybuffer" })], name);
}

describe("readChatFile", () => {
  it("reads a .txt file", async () => {
    expect(await readChatFile(new File(["hello"], "WhatsApp Chat with Goa.txt"))).toEqual({ ok: true, text: "hello" });
  });

  it("finds _chat.txt inside an iPhone .zip, next to pictures", async () => {
    const file = await zipFile({ "_chat.txt": iphone, "00000012-PHOTO.jpg": "not a chat" });
    expect(await readChatFile(file)).toEqual({ ok: true, text: iphone });
  });

  it("gives a clear reason for other files", async () => {
    expect(await readChatFile(new File(["%PDF"], "chat.pdf"))).toEqual({ ok: false, reason: "wrong_file_type" });
    expect(await readChatFile(new File(["not a zip"], "chat.zip"))).toEqual({ ok: false, reason: "wrong_file_type" });
    expect(await readChatFile(await zipFile({ "photo.jpg": "x" }))).toEqual({ ok: false, reason: "not_whatsapp_export" });
  });
});