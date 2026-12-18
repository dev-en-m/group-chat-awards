import { cleanCapture } from "./posthogClean";
import { tracker } from "./track";

let started = false;

export async function startPosthog() {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || started) return;
  started = true;
  const { default: posthog } = await import("posthog-js");
  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    disable_session_recording: true,
    disable_surveys: true,
    advanced_disable_flags: true,
    persistence: "localStorage",
    person_profiles: "identified_only",
    opt_out_useragent_filter: process.env.NEXT_PUBLIC_POSTHOG_TEST === "1",
    before_send: (cr) => (cr ? cleanCapture(cr) : null),
  });
  tracker.attach(posthog);
}
