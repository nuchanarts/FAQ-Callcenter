import { th } from "@/i18n/th";

/**
 * Links into the report form and the text they prefill. Kept apart from domain/report (which
 * carries the zod schema) so the home page can link to the form without loading the validator.
 */

/** Longest search text carried into the report form (same cap as the search box). */
export const SEARCH_PREFILL_MAX = 200;

/** Search found nothing → report form with what was searched, so it needn't be typed again. */
export function reportFromSearchHref(query: string): string {
  const q = query.trim().slice(0, SEARCH_PREFILL_MAX);
  return q ? `/report?q=${encodeURIComponent(q)}` : "/report";
}

/** Details start with the words the caller searched for (single line, capped). */
export function prefillFromSearch(query: string): string {
  const q = query.replace(/\s+/g, " ").trim().slice(0, SEARCH_PREFILL_MAX);
  return q ? `${th.report.searchPrefix} ${q}\n` : "";
}
