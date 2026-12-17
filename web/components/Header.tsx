"use client";

import Link from "next/link";
import { loginUrl } from "@/lib/config";

type Props = { email?: string | null; onSignOut?: () => void };

const pill = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  borderRadius: 999,
} as const;

function UserIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}
export function Header({ email, onSignOut }: Props) {
  return (
    <header
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        padding: "20px clamp(16px, 4vw, 48px)",
        boxSizing: "border-box",
        width: "100%",
        maxWidth: 1440,
        margin: "0 auto",
      }}
    >
      <Link
        href="/"
        aria-label="Group Chat Awards 2026, home"
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          textDecoration: "none",
          color: "#0B0B0C",
        }}
      >
        <span className="s" style={{ fontSize: 28, lineHeight: 1 }}>
          Group Chat
        </span>
        <span className="d" style={{ fontSize: 24 }}>
          Awards 2026
        </span>
      </Link>
      {email ? (
        <div
          style={{
            ...pill,
            padding: "4px 4px 4px 16px",
            background: "rgba(255,246,214,.78)",
            border: "1px solid rgba(58,36,20,.12)",
          }}
        >
          <span
            style={{
              ...pill,
              font: "500 14px/1 var(--font-hanken), sans-serif",
              color: "#3A2414",
              minWidth: 0,
            }}
          >
            <UserIcon />
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                maxWidth: "min(220px, 40vw)",
              }}
            >
              {email}
            </span>
          </span>
          <button
            type="button"
            onClick={onSignOut}
            style={{
              minHeight: 40,
              padding: "0 16px",
              borderRadius: 999,
              border: 0,
              background: "#0B0B0C",
              color: "#FFF6D6",
              font: "600 14px/1 var(--font-hanken), sans-serif",
              cursor: "pointer",
            }}
          >
            Sign out
          </button>
        </div>
      ) : (
        <a
          href={loginUrl("/overview")}
          style={{
            ...pill,
            font: "600 15px/1 var(--font-hanken), sans-serif",
            color: "#3A2414",
            textDecoration: "none",
            minHeight: 44,
            padding: "0 16px",
            background: "rgba(255,246,214,.6)",
          }}
        >
          <UserIcon />
          Already paid? Sign in
        </a>
      )}
    </header>
  );
}
