import { Palette } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Credit on a fan-art tile (11 Dec · design C): a small pill in the bottom-left corner,
 * only as wide as the name, so it covers as little of the picture as possible.
 * Used on the home gallery and /gallery/fanart. No "by" / "วาดโดย": the sender may not be the artist.
 */
export function FanArtCredit({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute bottom-2 left-2 z-[1] inline-flex max-w-[calc(100%-1rem)] items-center gap-[5px] rounded-full bg-r-bg/80 py-1 pr-2.5 pl-2 ring-1 ring-r-text-2/[0.18] ring-inset",
        className
      )}
    >
      <Palette aria-hidden className="size-3 shrink-0 text-r-pri" />
      <span className="min-w-0 truncate text-[0.6875rem] leading-none text-r-text/90">{name}</span>
    </span>
  );
}
