"use client";

import { lazy, Suspense, useEffect, useRef, useState, type DragEvent } from "react";
import { ImageUp } from "lucide-react";
import type { ImageSearchState } from "@/components/features/home/image-search-panel";
import type { EffectiveTopic } from "@/domain/topics";
import { th } from "@/i18n/th";
import { cn } from "@/lib/cn";

// Results UI, OCR engine and matching load only after a picture is given (home page JS budget).
// Never rendered on the server: the panel appears only after the caller gives a picture.
const ImageSearchPanel = lazy(() => import("@/components/features/home/image-search-panel"));

const t = th.imageSearch;

function imageFrom(items: DataTransferItemList | null | undefined): File | null {
  for (const item of Array.from(items ?? [])) {
    if (item.kind === "file" && item.type.startsWith("image/")) return item.getAsFile();
  }
  return null;
}

/**
 * "ค้นหาด้วยรูปหน้าจอ": the caller picks, drops or pastes a screenshot; its text is read on this
 * device and matched to topics. The picture is never uploaded or logged.
 */
export function ImageSearch({
  topics,
  onOpen,
  onUseText,
}: {
  topics: EffectiveTopic[];
  onOpen: (topicId: string) => void;
  onUseText: (text: string) => void;
}) {
  const [state, setState] = useState<ImageSearchState>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const run = useRef(0);
  const previewRef = useRef<string | null>(null);

  function setPreview(url: string | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = url;
  }
  useEffect(() => () => setPreview(null), []);

  async function read(file: File) {
    if (!file.type.startsWith("image/")) {
      setPreview(null);
      return setState({ kind: "error", preview: null, reason: "notImage" });
    }
    const id = ++run.current;
    const preview = URL.createObjectURL(file);
    setPreview(preview);
    setState({ kind: "reading", preview, progress: null });
    try {
      const { readAndMatch } = await import("@/lib/ocr");
      const result = await readAndMatch(file, topics, (p) => {
        if (id === run.current) setState({ kind: "reading", preview, progress: p });
      });
      if (id === run.current) setState({ kind: "done", preview, ...result });
    } catch (err) {
      console.error("[image-search]", err);
      if (id === run.current) setState({ kind: "error", preview, reason: "failed" });
    }
  }

  // Ctrl+V anywhere on the page with a screenshot on the clipboard.
  const readRef = useRef(read);
  useEffect(() => {
    readRef.current = read;
  });
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const file = imageFrom(e.clipboardData?.items);
      if (!file) return;
      e.preventDefault();
      void readRef.current(file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) void read(file);
  }

  function close() {
    run.current++;
    setPreview(null);
    setState({ kind: "idle" });
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-soft border-2 border-dashed border-transparent p-1",
          dragging && "border-hero-ink/70 bg-hero-ink/10",
        )}
      >
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-11 items-center gap-2 rounded-soft bg-surface px-4 font-semibold text-ink shadow-raise hover:text-herb"
        >
          <ImageUp aria-hidden className="size-5 text-herb" />
          {t.button}
        </button>
        <span className="text-[0.95rem] text-hero-ink/85">{t.hint}</span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          aria-label={t.button}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // the same file can be picked again
            if (file) void read(file);
          }}
        />
      </div>

      {state.kind !== "idle" && (
        <Suspense fallback={null}>
          <ImageSearchPanel state={state} onClose={close} onOpen={onOpen} onUseText={onUseText} />
        </Suspense>
      )}
    </div>
  );
}
