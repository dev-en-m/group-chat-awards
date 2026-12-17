import { Header } from "@/components/Header";

export default function Home() {
  return (
    <div className="bg" style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Header />
      <main style={{ flex: 1, display: "grid", placeItems: "center", padding: 24 }}>
        <p className="d giant" style={{ fontSize: "clamp(64px, 16vw, 200px)", margin: 0, textAlign: "center" }}>Awards</p>
      </main>
    </div>
  );
}