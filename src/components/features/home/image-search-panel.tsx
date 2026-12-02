"use client";

/* eslint-disable @next/next/no-img-element -- local preview of the caller's own screenshot (blob: URL) */
import Link from "next/link";
import { ChevronRight, LoaderCircle, ScanText, ShieldCheck, X } from "lucide-react";
import { TopicMeta } from "@/components/features/topic/topic-card";
import { Button, buttonClass } from "@/components/ui/button";
import { ocrSearchHint, type TopicMatch } from "@/domain/ocr-text";
import { reportFromSearchHref } from "@/domain/report-links";
import { thImageSearch as t } from "@/i18n/th-image-search";

export type ImageSearchState =
  | { kind: "idle" }
  | { kind: "reading"; preview: string; progress: number | null }
  | { kind: "done"; preview: string; text: string; matches: TopicMatch[] }
  | { kind: "error"; preview: string | null; reason: keyof typeof t.errors };

type Shown = Exclude<ImageSearchState, { kind: "idle" }>;

/**
 * "ผลจากรูปหน้าจอ": progress, matching topics and next steps. Loaded only once a picture is
 * given, so the home page's first load stays small (Constitution XI).
 */
export default function ImageSearchPanel({
  state,
  onClose,
  onOpen,
  onUseText,
}: {
  state: Shown;
  onClose: () => void;
  onOpen: (topicId: string) => void;
  onUseText: (text: string) => void;
}) {
  return (
    <section
      aria-labelledby="image-search-title"
      className="flex flex-col gap-4 rounded-soft border border-line bg-surface p-4 text-ink shadow-raise sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="image-search-title" className="flex items-center gap-2 text-lg font-semibold">
          <ScanText aria-hidden className="size-5 text-herb" />
          {t.title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="flex size-9 items-center justify-center rounded-full text-ink-faint hover:bg-surface-muted hover:text-ink"
        >
          <X aria-hidden className="size-5" />
          <span className="sr-only">{t.close}</span>
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
        {state.preview && (
          <img
            src={state.preview}
            alt=""
            className="max-h-40 w-full rounded-[0.4rem] border border-line bg-surface-muted object-contain"
          />
        )}
        <div className="flex min-w-0 flex-col gap-3">
          <Status state={state} />
          {state.kind === "done" && <Results state={state} onOpen={onOpen} onUseText={onUseText} />}
        </div>
      </div>
      <p className="flex items-center gap-2 text-[0.9rem] text-ink-faint">
        <ShieldCheck aria-hidden className="size-4 shrink-0 text-herb" />
        {t.privacy}
      </p>
    </section>
  );
}

function Status({ state }: { state: Shown }) {
  if (state.kind === "reading") {
    const pct = state.progress === null ? null : Math.round(state.progress * 100);
    return (
      <div role="status" className="flex flex-col gap-2">
        <p className="flex items-center gap-2 font-semibold">
          <LoaderCircle aria-hidden className="size-5 animate-spin text-herb" />
          {pct === null ? t.preparing : t.reading(pct)}
        </p>
        <div className="h-2 overflow-hidden rounded-pill bg-surface-muted">
          <div
            className="h-full rounded-pill bg-herb transition-[width]"
            style={{ width: `${pct ?? 5}%` }}
          />
        </div>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <p role="alert" className="font-semibold text-danger">
        {t.errors[state.reason]}
      </p>
    );
  }
  return (
    <p role="status" className="font-semibold">
      {!state.text ? t.noText : state.matches.length ? t.found(state.matches.length) : t.noMatch}
    </p>
  );
}

function Results({
  state,
  onOpen,
  onUseText,
}: {
  state: Extract<ImageSearchState, { kind: "done" }>;
  onOpen: (topicId: string) => void;
  onUseText: (text: string) => void;
}) {
  const hint = ocrSearchHint(state.text);
  return (
    <>
      {state.matches.length > 0 && (
        <ul className="flex flex-col overflow-hidden rounded-soft border border-line">
          {state.matches.map(({ topic }) => (
            <li key={topic.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => onOpen(topic.id)}
                className="group flex w-full items-start gap-3 px-3 py-3 text-left hover:bg-surface-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold group-hover:text-herb">{topic.title}</span>
                  <TopicMeta topic={topic} />
                </span>
                <span className="mt-0.5 flex shrink-0 items-center gap-1 text-[0.95rem] font-semibold text-herb">
                  {t.open}
                  <ChevronRight aria-hidden className="size-4" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {state.text && (
        <details>
          <summary className="cursor-pointer text-[0.95rem] text-herb">{t.readText}</summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded-soft bg-paper p-3 font-sans text-[0.95rem] whitespace-pre-wrap">
            {state.text}
          </pre>
        </details>
      )}
      {hint && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => onUseText(hint)}>
            {t.useText}
          </Button>
          {state.matches.length === 0 && (
            <Link href={reportFromSearchHref(hint)} className={buttonClass("ghost", "sm")}>
              {t.report}
            </Link>
          )}
        </div>
      )}
      {state.matches.length === 0 && <p className="text-[0.95rem] text-ink-muted">{t.tip}</p>}
    </>
  );
}
