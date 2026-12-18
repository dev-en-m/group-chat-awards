"use client";

import { useEffect, useSyncExternalStore } from "react";
import { session, type Session } from "./session";

const SERVER: Session = { status: "loading" };

export function useSession(): Session {
  useEffect(() => session.start(), []);
  return useSyncExternalStore(session.subscribe, session.get, () => SERVER);
}
