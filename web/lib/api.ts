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
export const signOut = () =>
  apiFetch<{ logoutUrl?: string } | undefined>("/auth/logout", {
    method: "POST",
  });

// endSession signs the user out here and at WorkOS. The API answers with the WorkOS logout address;
// the browser goes there, and WorkOS sends it back to our home page.
export async function endSession() {
  const res = await signOut();
  window.location.assign(res?.logoutUrl ?? "/");
}

export type ReportSummary = {
  id: string;
  status: "created" | "paid" | "generated";
  sample: boolean;
  createdAt: number; // Unix seconds
};
export type ServerReport = ReportSummary & {
  stats: { members: string[]; awards: unknown };
  result: unknown;
  paidAt: number | null;
};

export const createReport = (body: unknown) =>
  apiFetch<ReportSummary>("/v1/reports", {
    method: "POST",
    body: JSON.stringify(body),
  });
export const listReports = () =>
  apiFetch<{ reports: ReportSummary[] }>("/v1/reports");
export const getReport = (id: string) =>
  apiFetch<ServerReport>(`/v1/reports/${encodeURIComponent(id)}`);

export const generateReport = (id: string, result?: unknown) =>
  apiFetch<{ result: unknown; fallbacks: number }>(
    `/v1/reports/${encodeURIComponent(id)}/generate`,
    { method: "POST", body: JSON.stringify(result ? { result } : {}) },
  );

export const createShare = (id: string, hiddenCards: string[]) =>
  apiFetch<{ code: string; expiresAt: number }>(
    `/v1/reports/${encodeURIComponent(id)}/share`,
    { method: "POST", body: JSON.stringify({ hiddenCards }) },
  );
export const revokeShare = (id: string) =>
  apiFetch<void>(`/v1/reports/${encodeURIComponent(id)}/share`, {
    method: "DELETE",
  });
export const getShared = (code: string) =>
  apiFetch<{ awards: unknown; result: unknown }>(
    `/s/${encodeURIComponent(code)}`,
  );

export const sendFeedback = (id: string, value: 0 | 1) =>
  apiFetch<void>(`/v1/reports/${encodeURIComponent(id)}/feedback`, {
    method: "POST",
    body: JSON.stringify({ value }),
  });
