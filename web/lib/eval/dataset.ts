import type { Message } from "../parser/types";
import type { Candidate } from "../privacy/candidates";
import { buildPayload, type Payload } from "../privacy/payload";
import { computeAwards } from "../stats/awards";

export const SLICES = [
  { name: "sample-full", from: 0, to: Infinity },
  { name: "sample-first-3000", from: 0, to: 3000 },
  { name: "sample-first-1000", from: 0, to: 1000 },
  { name: "sample-middle-1500", from: 2000, to: 3500 },
  { name: "sample-last-2000", from: -2000, to: Infinity },
  { name: "sample-first-300", from: 0, to: 300 },
];

export type DatasetItem = { name: string; messages: number; payload: Payload; wide: Candidate[] };

export function buildDataset(all: Message[]): DatasetItem[] {
  return SLICES.map(({ name, from, to }) => {
    const slice = all.slice(from, to);
    const awards = computeAwards(slice);
    const { payload } = buildPayload(slice, awards, true);
    return { name, messages: slice.length, payload, wide: buildPayload(slice, awards).payload.candidates };
  });
}
