import { REPORT_LABELS } from "@/domain/report";

/**
 * Reports sent from this browser, kept only on this device (Constitution V) when the caller
 * opted in to "remember". Used to follow up with the team or copy a message again.
 */
export interface ReportHistoryEntry {
  /** ISO time the message was sent. */
  at: string;
  message: string;
}

export const REPORT_HISTORY_MAX = 5;
const SUMMARY_MAX = 80;

/** Stored data may be old, partial or edited by hand: keep only well-formed entries. */
export function readHistory(raw: unknown): ReportHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (e): e is ReportHistoryEntry =>
        typeof e === "object" &&
        e !== null &&
        typeof (e as ReportHistoryEntry).at === "string" &&
        typeof (e as ReportHistoryEntry).message === "string" &&
        (e as ReportHistoryEntry).message.trim() !== "",
    )
    .slice(0, REPORT_HISTORY_MAX);
}

/** Newest first; the same message sent again moves to the top instead of being duplicated. */
export function addToHistory(
  list: ReportHistoryEntry[],
  entry: ReportHistoryEntry,
): ReportHistoryEntry[] {
  return [entry, ...list.filter((e) => e.message !== entry.message)].slice(0, REPORT_HISTORY_MAX);
}

/** One line to recognise a report by: the start of its problem details. */
export function historySummary(message: string): string {
  const label = REPORT_LABELS.details;
  const at = message.indexOf(label);
  const details = at === -1 ? message : message.slice(at + label.length);
  const line = details
    .split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  if (!line) return "";
  return line.length > SUMMARY_MAX ? `${line.slice(0, SUMMARY_MAX - 1)}…` : line;
}
