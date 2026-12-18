"use client";

import { Analytics } from "@vercel/analytics/next";
import { cleanEvent } from "@/lib/analytics/cleanUrl";

export function AnalyticsTracker() {
  return <Analytics beforeSend={cleanEvent} />;
}
