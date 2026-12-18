"use client";

import { Analytics } from "@vercel/analytics/next";
import { useEffect } from "react";
import { cleanEvent } from "@/lib/analytics/cleanUrl";
import { startPosthog } from "@/lib/analytics/posthog";
import { createOnce, track, tracker } from "@/lib/analytics/track";
import { useSession } from "@/lib/session/useSession";

export function AnalyticsTracker() {
  const current = useSession();
  const id = current.status === "signed-in" ? current.id : null;
  useEffect(() => {
    void startPosthog();
  }, []);
  useEffect(() => {
    if (!id) return;
    tracker.identify(id);
    if (createOnce(window.sessionStorage)("signed_in")) track("signed_in");
  }, [id]);
  return <Analytics beforeSend={cleanEvent} />;
}
