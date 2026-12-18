import { getMe } from "../api";

export type Session =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; id: string; email: string };

const LOADING: Session = { status: "loading" };

export function createSessionStore(fetchMe: () => Promise<{ id: string; email: string }>) {
  let state: Session = LOADING;
  let started = false;
  const listeners = new Set<() => void>();
  const set = (next: Session) => {
    state = next;
    listeners.forEach((l) => l());
  };
  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start() {
      if (started) return;
      started = true;
      fetchMe().then(
        (me) => set({ status: "signed-in", id: me.id, email: me.email }),
        () => set({ status: "signed-out" }),
      );
    },
    reset() {
      started = false;
      set(LOADING);
    },
  };
}

export const session = createSessionStore(getMe);

export function navFor(s: Session) {
  if (s.status !== "signed-in") return { logoHref: "/", links: [] };
  return {
    logoHref: "/overview",
    links: [
      { href: "/overview", label: "My reports" },
      { href: "/upload", label: "New report" },
    ],
  };
}
