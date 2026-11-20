"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, X } from "lucide-react";
import { th } from "@/i18n/th";
import { cn } from "@/lib/cn";

export interface ViewerImage {
  url: string;
  alt: string;
  caption?: string;
}

/** Zoom steps for the + / − buttons (1 = fit the screen). */
export const ZOOM_STEPS = [1, 1.5, 2, 3, 4] as const;

interface ImageViewerProps {
  images: ViewerImage[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

const toolButton =
  "inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-soft bg-white/12 px-3 font-semibold text-white hover:bg-white/24 focus-visible:outline-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40";

/**
 * Full-screen picture viewer on the same page (no new tab): big image, a labelled close button,
 * + / − zoom buttons (no magnifier — easier for older callers), drag to move a zoomed picture,
 * arrows between pictures. Keys: Esc closes, ← → change picture, + − 0 zoom.
 */
export function ImageViewer({ images, index, onIndexChange, onClose }: ImageViewerProps) {
  const v = th.viewer;
  const image = images[index]!;
  const many = images.length > 1;
  const [step, setStep] = useState(0);
  const zoom = ZOOM_STEPS[step]!;
  const [base, setBase] = useState<{ w: number; h: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const center = useRef<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(
    null,
  );

  /** Size of the picture when it just fits the screen; zoom multiplies it. */
  const measure = useCallback(() => {
    const img = imgRef.current;
    if (!img || step !== 0) return;
    const r = img.getBoundingClientRect();
    if (r.width && r.height) setBase({ w: r.width, h: r.height });
  }, [step]);

  const zoomTo = useCallback((next: number) => {
    const s = stageRef.current;
    if (s) {
      // Keep the middle of what the caller is looking at in the middle after zooming.
      center.current = {
        x: (s.scrollLeft + s.clientWidth / 2) / Math.max(s.scrollWidth, 1),
        y: (s.scrollTop + s.clientHeight / 2) / Math.max(s.scrollHeight, 1),
      };
    }
    setStep(Math.min(Math.max(next, 0), ZOOM_STEPS.length - 1));
  }, []);

  useLayoutEffect(() => {
    const s = stageRef.current;
    const c = center.current;
    if (!s || !c) return;
    s.scrollLeft = c.x * s.scrollWidth - s.clientWidth / 2;
    s.scrollTop = c.y * s.scrollHeight - s.clientHeight / 2;
    center.current = null;
  }, [step]);

  const go = useCallback(
    (delta: number) => {
      if (!many) return;
      setStep(0);
      setBase(null);
      onIndexChange((index + delta + images.length) % images.length);
    },
    [many, index, images.length, onIndexChange],
  );

  // Focus the close button, lock the page behind, restore focus when closed.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "+" || e.key === "=") zoomTo(step + 1);
      else if (e.key === "-" || e.key === "_") zoomTo(step - 1);
      else if (e.key === "0") zoomTo(0);
      else if (e.key === "Tab") {
        // Keep keyboard focus inside the viewer.
        const items = dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])");
        if (!items?.length) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      } else return;
      if (e.key !== "Tab") e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, go, zoomTo, step]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    const s = stageRef.current;
    if (!s || e.button !== 0) return;
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      left: s.scrollLeft,
      top: s.scrollTop,
      moved: false,
    };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    const s = stageRef.current;
    if (!d || !s || step === 0) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    s.scrollLeft = d.left - dx;
    s.scrollTop = d.top - dy;
  }
  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    // A plain click on the dark area around the picture closes the viewer.
    if (d && !d.moved && e.target === e.currentTarget) onClose();
  }

  const zoomed = step > 0 && base;
  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={v.label}
      className="fixed inset-0 z-[70] flex flex-col bg-black/95 text-white"
    >
      <div className="flex items-center gap-3 bg-black px-3 py-2 sm:px-4">
        <p className="min-w-0 flex-1 truncate text-[0.98rem]">
          {many && (
            <span className="mr-2 font-semibold">{v.counter(index + 1, images.length)}</span>
          )}
          {image.caption}
        </p>
        <button
          ref={closeRef}
          type="button"
          className={cn(toolButton, "bg-white px-4 text-black hover:bg-white/85")}
          onClick={onClose}
        >
          <X aria-hidden className="size-5" />
          {v.close}
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={stageRef}
          data-testid="viewer-stage"
          className={cn(
            "absolute inset-0 flex overflow-auto p-3 sm:p-6",
            step > 0 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-out",
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (drag.current = null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded images of any size */}
          <img
            ref={imgRef}
            key={image.url}
            src={image.url}
            alt={image.alt}
            draggable={false}
            onLoad={measure}
            onDoubleClick={() => zoomTo(step === 0 ? 2 : 0)}
            className="m-auto block cursor-auto select-none bg-white object-contain"
            style={
              zoomed
                ? {
                    width: base.w * zoom,
                    height: base.h * zoom,
                    maxWidth: "none",
                    maxHeight: "none",
                  }
                : { maxWidth: "100%", maxHeight: "100%" }
            }
          />
        </div>
        {many && (
          <>
            <button
              type="button"
              aria-label={v.prev}
              onClick={() => go(-1)}
              className="absolute top-1/2 left-2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <ChevronLeft aria-hidden className="size-7" />
            </button>
            <button
              type="button"
              aria-label={v.next}
              onClick={() => go(1)}
              className="absolute top-1/2 right-2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <ChevronRight aria-hidden className="size-7" />
            </button>
          </>
        )}
      </div>

      <div className="flex flex-col items-center gap-1.5 bg-black px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={toolButton}
            onClick={() => zoomTo(step - 1)}
            disabled={step === 0}
          >
            <Minus aria-hidden className="size-5" />
            {v.zoomOut}
          </button>
          <span aria-live="polite" className="w-14 text-center font-semibold tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className={toolButton}
            onClick={() => zoomTo(step + 1)}
            disabled={step === ZOOM_STEPS.length - 1}
          >
            <Plus aria-hidden className="size-5" />
            {v.zoomIn}
          </button>
          <button
            type="button"
            className={toolButton}
            onClick={() => zoomTo(0)}
            disabled={step === 0}
          >
            <Maximize2 aria-hidden className="size-5" />
            {v.fit}
          </button>
        </div>
        <p className="text-center text-[0.9rem] text-white/70">{v.hint}</p>
      </div>
    </div>,
    document.body,
  );
}

/** Opens the viewer from a normal link: Ctrl/⌘/Shift/middle click still opens a new tab. */
export function shouldOpenInViewer(e: {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}) {
  return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
}
