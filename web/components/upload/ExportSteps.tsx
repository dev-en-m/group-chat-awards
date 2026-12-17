"use client";

import { useState } from "react";
import type { Device } from "@/lib/device";
import { MailIcon, PhoneIcon } from "../../components/icons";

type Phone = "android" | "iphone";

// The canvas steps are written for a computer. On a phone, step 3 is about saving the file instead.
const STEPS: Record<Phone, string[]> = {
  android: ["Open the group in WhatsApp. Tap the 3 dots at the top right, then More.", "Tap Export chat, then choose Without media."],
  iphone: ["Open the group in WhatsApp and tap the group name at the top.", "Scroll down, tap Export Chat, then choose Without Media."],
};
const LAST_STEP: Record<Phone, { computer: string; phone: string }> = {
  android: {
    computer: "Send the file to yourself by email or Google Drive. Open it on this computer and drop it here.",
    phone: "Choose Save to device (or Files), then come back here and tap Choose a file.",
  },
  iphone: {
    computer: "Mail the .zip file to yourself or save it to iCloud Drive. Then drop it here.",
    phone: "Choose Save to Files, then come back here and tap Choose a file.",
  },
};

const tab = (on: boolean) => ({
  flex: 1, minHeight: 44, borderRadius: 999, border: 0, cursor: "pointer", font: "600 15px/1 var(--font-hanken), sans-serif",
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
  background: on ? "#0B0B0C" : "transparent", color: on ? "#FFF6D6" : "#0B0B0C",
});

export function ExportSteps({ device }: { device: Device }) {
  const [chosen, setChosen] = useState<Phone>(device === "iphone" ? "iphone" : "android");
  const onPhone = device !== "desktop";
  const steps = [...STEPS[chosen], LAST_STEP[chosen][onPhone ? "phone" : "computer"]];
  return (
    <div className="glass" style={{ flex: "1 1 400px", padding: 28, display: "flex", flexDirection: "column", gap: 20, boxSizing: "border-box" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <h2 className="d" style={{ margin: 0, fontSize: 36, whiteSpace: "nowrap" }}>Export in 3 steps</h2>
        <span style={{ font: "600 13px/1 var(--font-hanken), sans-serif", color: "#6B4A2E", whiteSpace: "nowrap" }}>Without media</span>
      </div>
      {!onPhone && (
        <div role="tablist" aria-label="Your phone" style={{ display: "flex", gap: 4, padding: 4, borderRadius: 999, background: "rgba(58,36,20,.08)" }}>
          {(["android", "iphone"] as const).map((p) => (
            <button key={p} role="tab" aria-selected={chosen === p} onClick={() => setChosen(p)} style={tab(chosen === p)}>
              <PhoneIcon />{p === "android" ? "Android" : "iPhone"}
            </button>
          ))}
        </div>
      )}
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 14 }}>
        {steps.map((text, i) => (
          <li key={i} style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
            <span className="d" style={{ flex: "none", width: 44, height: 44, borderRadius: 999, background: "#0B0B0C", color: "#FFF6D6",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, lineHeight: 1 }}>{i + 1}</span>
            <span style={{ font: "500 16px/1.45 var(--font-hanken), sans-serif", paddingTop: 10 }}>{text}</span>
          </li>
        ))}
      </ol>
      {!onPhone && (
        <div style={{ marginTop: "auto", display: "flex", gap: 12, padding: 16, borderRadius: 18, background: "#FFF6D6",
          font: "500 14px/1.45 var(--font-hanken), sans-serif", color: "#3A2414" }}>
          <MailIcon />
          <span>On a computer? The easy way: email the file to yourself from your phone, open the email here, and drag the file onto the box.</span>
        </div>
      )}
    </div>
  );
}