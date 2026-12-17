import { apiFetch, type ServerReport } from "../api";

export const priceLabel = (country: string | null) =>
  country === "IN" ? "₹99" : "$2.99";

export async function getCountry(): Promise<string | null> {
  try {
    const res = await fetch("/api/country");
    return ((await res.json()) as { country: string | null }).country;
  } catch {
    return null;
  }
}

export async function startCheckout(
  id: string,
  country: string | null,
): Promise<string> {
  const res = await apiFetch<{ url: string }>(
    `/v1/reports/${encodeURIComponent(id)}/checkout`,
    { method: "POST", body: JSON.stringify({ country }) },
  );
  return res.url;
}

export async function waitForPaid(
  get: () => Promise<Pick<ServerReport, "status">>,
  {
    tries,
    delayMs,
    signal,
  }: { tries: number; delayMs: number; signal?: AbortSignal },
): Promise<Pick<ServerReport, "status"> | null> {
  for (let i = 0; i < tries && !signal?.aborted; i++) {
    const report = await get();
    if (report.status !== "created") return report;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return null;
}
