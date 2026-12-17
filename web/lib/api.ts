import { API_URL } from "./config";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// apiFetch talks to api.<domain>. credentials: "include" makes the browser send the session cookie.
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(API_URL + path, {
    ...init,
    credentials: "include",
    headers: init.body
      ? { "Content-Type": "application/json", ...init.headers }
      : init.headers,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(
      res.status,
      body.error ?? `request failed with ${res.status}`,
    );
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export type Me = { id: string; email: string };
export const getMe = () => apiFetch<Me>("/v1/me");
export const signOut = () => apiFetch<void>("/auth/logout", { method: "POST" });
