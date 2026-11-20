"use client";

/* eslint-disable @next/next/no-img-element -- admin-uploaded images of any size, opened in the viewer on click */
import { useState } from "react";
import { ImageViewer, shouldOpenInViewer } from "@/components/ui/image-viewer";
import { ZoomBadge } from "@/components/features/topic/zoom-badge";
import type { SymptomImage as SymptomImageValue } from "@/domain/topic";
import { th } from "@/i18n/th";

/** Small screenshot beside a topic's title in the list, so callers recognise their screen. */
export function SymptomThumb({ image }: { image: SymptomImageValue }) {
  return (
    <img
      src={image.url}
      alt=""
      loading="lazy"
      className="mt-0.5 h-12 w-16 shrink-0 rounded-[0.4rem] border border-line bg-surface-muted object-cover"
    />
  );
}

/** "หน้าจอที่พบ": the full screenshot above the solution (click = big view on the same page). */
export function SymptomImage({ image, title }: { image: SymptomImageValue; title: string }) {
  const [open, setOpen] = useState(false);
  const alt = image.caption || title;
  return (
    <figure className="overflow-hidden rounded-soft border border-line bg-surface">
      <p className="border-b border-line px-3 py-2 font-semibold text-ink">
        {th.topic.symptomHeading}
      </p>
      <a
        href={image.url}
        target="_blank"
        rel="noopener noreferrer"
        title={th.topic.openImage}
        className="group relative block cursor-zoom-in"
        onClick={(e) => {
          if (!shouldOpenInViewer(e)) return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        <img
          src={image.url}
          alt={alt}
          loading="lazy"
          className="max-h-80 w-full bg-surface-muted object-contain"
        />
        <ZoomBadge />
      </a>
      {image.caption && (
        <figcaption className="border-t border-line px-3 py-2 text-[0.93rem] text-ink-muted">
          {image.caption}
        </figcaption>
      )}
      {open && (
        <ImageViewer
          images={[{ url: image.url, alt, caption: image.caption || th.topic.symptomHeading }]}
          index={0}
          onIndexChange={() => {}}
          onClose={() => setOpen(false)}
        />
      )}
    </figure>
  );
}
