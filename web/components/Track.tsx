"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics/track";

export function Track({ event }: { event: "landing_viewed" | "paywall_viewed" }) {
  useEffect(() => {
    track(event);
  }, [event]);
  return null;
}
