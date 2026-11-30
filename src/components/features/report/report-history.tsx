"use client";

import { History, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { historySummary, type ReportHistoryEntry } from "@/domain/report-history";
import { thReportHistory } from "@/i18n/th-report-history";
import { formatThaiDate } from "@/lib/format-date";

const TIME = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
});

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${formatThaiDate(iso)} ${TIME.format(d)} น.`;
}

/** Recent reports from this browser: see what was sent and copy it again (nothing is re-logged). */
export function ReportHistory({
  entries,
  onClear,
}: {
  entries: ReportHistoryEntry[];
  onClear: () => void;
}) {
  const h = thReportHistory;
  if (entries.length === 0) return null;
  return (
    <section
      aria-labelledby="report-history-title"
      className="flex flex-col gap-3 rounded-soft border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="report-history-title" className="flex items-center gap-2 text-lg font-semibold">
            <History aria-hidden className="size-5 text-herb" />
            {h.title}
          </h2>
          <p className="text-[0.95rem] text-ink-faint">{h.lead}</p>
        </div>
        <Button variant="quiet-danger" size="sm" onClick={onClear}>
          <Trash2 aria-hidden className="size-4" />
          {h.clear}
        </Button>
      </div>
      <ul className="flex flex-col gap-2">
        {entries.map((e) => (
          <li key={`${e.at}-${e.message.length}`} className="rounded-soft border border-line p-3">
            <p className="text-[0.9rem] text-ink-faint">{when(e.at)}</p>
            <p className="font-semibold break-words text-ink">{historySummary(e.message)}</p>
            <details className="mt-1">
              <summary className="cursor-pointer text-[0.95rem] text-herb">{h.show}</summary>
              <pre className="mt-2 rounded-soft bg-paper p-3 font-sans text-[0.95rem] whitespace-pre-wrap text-ink">
                {e.message}
              </pre>
            </details>
            <CopyButton
              text={e.message}
              label={h.copy}
              size="sm"
              variant="secondary"
              className="mt-2"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
