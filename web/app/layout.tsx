import type { Metadata } from "next";
import { Anton, Hanken_Grotesk, Instrument_Serif } from "next/font/google";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import "./globals.css";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
});
const hanken = Hanken_Grotesk({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-hanken",
});
const instrument = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-instrument",
});

export const metadata: Metadata = {
  title: "Group Chat Awards 2026",
  description:
    "Turn your WhatsApp group chat into an awards show. Your chat is read on your device.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${anton.variable} ${hanken.variable} ${instrument.variable}`}
    >
      <body>
        {children}
        <AnalyticsTracker />
      </body>
    </html>
  );
}
