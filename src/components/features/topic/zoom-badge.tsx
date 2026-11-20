import { Maximize2 } from "lucide-react";
import { th } from "@/i18n/th";

/** "กดดูรูปใหญ่" label on a picture, so callers know they can open it big. */
export function ZoomBadge() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-pill bg-black/70 px-2.5 py-1 text-[0.85rem] font-semibold text-white group-hover:bg-black/85"
    >
      <Maximize2 className="size-3.5" />
      {th.topic.zoomBadge}
    </span>
  );
}
