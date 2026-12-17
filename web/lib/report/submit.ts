import { ApiError, createReport, getMe } from "../api";
import { buildPayload } from "../privacy/payload";
import { keepAs, type SavedReport } from "./saved";

// submitReport sends the coded payload, or says that the user must sign in first.
// The order matters: the report is already in IndexedDB before we leave for sign-in.
export async function submitReport(
  report: SavedReport,
): Promise<{ id: string } | "sign-in"> {
  try {
    await getMe();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return "sign-in";
    throw e;
  }
  const { payload } = buildPayload(report.messages, report.awards); // the code book stays here
  const saved = await createReport({
    sample: report.source === "sample",
    ...payload,
  });
  await keepAs(saved.id, report);
  return { id: saved.id };
}
