import Link from "next/link";
import { Header } from "@/components/Header";
import { Track } from "@/components/Track";
import { LockIcon, PlayIcon, UploadIcon } from "@/components/icons";
import { SampleCards } from "@/components/landing/SampleCards";

// Landing page, copied from the canvas (3.1). One headline, one privacy line, two buttons.
export default function Landing() {
  return (
    <div className="bg" style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", position: "relative", overflow: "hidden" }}>
      <Track event="landing_viewed" />
      <Header />
      <main className="page" style={{ flex: 1, position: "relative", display: "flex", flexDirection: "column" }}>
        <h1 style={{ margin: 0, display: "flex", flexDirection: "column", position: "relative", zIndex: 1 }}>
          <span className="d" style={{ fontSize: "clamp(32px, 6vw, 56px)" }}>Turn your WhatsApp group chat into an</span>
          <span className="d giant" style={{ fontSize: "clamp(96px, 24vw, 340px)", lineHeight: 0.8, marginTop: 10, letterSpacing: "-.005em" }}>Awards</span>
          <span className="d" style={{ fontSize: "clamp(48px, 8vw, 80px)", alignSelf: "flex-end", marginTop: 28 }}>show.</span>
        </h1>
        <div className="landing-copy" style={{ position: "relative", zIndex: 3, display: "flex", flexDirection: "column", gap: 22, maxWidth: 470 }}>
          <p style={{ margin: 0, font: "500 19px/1.45 var(--font-hanken), sans-serif" }}>
            Every friend gets an award, with a short, funny speech built from the real numbers in your chat.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <Link className="btn" href="/upload?sample=1"><PlayIcon />Try a sample chat</Link>
            <Link className="btn2" href="/upload"><UploadIcon />Upload your group chat</Link>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 10, font: "500 15px/1.4 var(--font-hanken), sans-serif", color: "#3A2414" }}>
              <LockIcon />Your chat is read on your device. It is never uploaded.
            </p>
            <p style={{ margin: "0 0 0 28px", font: "500 14px/1.4 var(--font-hanken), sans-serif", color: "#3A2414" }}>Free. No account. About 1 minute.</p>
          </div>
        </div>
        <SampleCards />
      </main>
    </div>
  );
}