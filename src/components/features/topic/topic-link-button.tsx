"use client";

import { useEffect, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClipboard } from "@/hooks/use-clipboard";
import { th } from "@/i18n/th";

const COPIED_MS = 2500;

/** Home page opened on one topic: what the Call Center team sends back in LINE. */
export function topicHref(topicId: string): string {
  return `/?topic=${encodeURIComponent(topicId)}`;
}

type CopyState = { kind: "idle" } | { kind: "copied" } | { kind: "blocked"; url: string };

/**
 * Copies a full link to this topic. The URL is built on click (no window during server render).
 * Feedback is inline, so it works wherever a topic is shown — no toast provider needed.
 */
export function TopicLinkButton({ topicId }: { topicId: string }) {
  const { copy } = useClipboard();
  const [state, setState] = useState<CopyState>({ kind: "idle" });

  useEffect(() => {
    if (state.kind !== "copied") return;
    const timer = setTimeout(() => setState({ kind: "idle" }), COPIED_MS);
    return () => clearTimeout(timer);
  }, [state]);

  async function onClick() {
    const url = new URL(topicHref(topicId), window.location.origin).href;
    setState((await copy(url)) === "copied" ? { kind: "copied" } : { kind: "blocked", url });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="ghost" size="sm" onClick={onClick} className="self-start">
        {state.kind === "copied" ? (
          <Check aria-hidden className="size-4 text-herb" />
        ) : (
          <Link2 aria-hidden className="size-4" />
        )}
        {th.topic.copyLink}
      </Button>
      <p aria-live="polite" className="text-[0.95rem] text-ink-muted empty:hidden">
        {state.kind === "copied" && th.topic.linkCopied}
        {state.kind === "blocked" && (
          <>
            {th.topic.linkBlocked}{" "}
            <span className="break-all select-all text-ink">{state.url}</span>
          </>
        )}
      </p>
    </div>
  );
}
