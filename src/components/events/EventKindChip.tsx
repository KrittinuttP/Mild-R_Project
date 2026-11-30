import { Flag, Mic, PlayCircle, Users, type LucideIcon } from "lucide-react";

import { EVENT_KINDS } from "@/lib/events";
import { cn } from "@/lib/utils";
import type { EventKind } from "@/types/vtuber";

const KIND_STYLE: Record<EventKind, { icon: LucideIcon; className: string }> = {
  live: { icon: PlayCircle, className: "text-r-pri bg-r-pri/10 ring-r-pri/40" },
  stage: { icon: Mic, className: "text-r-collab-text bg-r-collab/10 ring-r-collab/40" },
  meet: { icon: Users, className: "text-r-acc bg-r-acc/10 ring-r-acc/40" },
  campaign: { icon: Flag, className: "text-r-nurse bg-r-nurse/8 ring-r-nurse/35" },
};

export function eventKindIcon(kind: EventKind): LucideIcon {
  return KIND_STYLE[kind].icon;
}

type EventKindChipProps = {
  kind: EventKind;
  /** "short" for tight card rows ("เวที"), "full" elsewhere ("เวที/คอนเสิร์ต"). */
  size?: "short" | "full";
  className?: string;
};

/** Event kind pill (ไลฟ์ · เวที · มีตติ้ง · แคมเปญ): one colour per kind, same as the /events filter. */
export function EventKindChip({ kind, size = "full", className }: EventKindChipProps) {
  const { icon: Icon, className: tone } = KIND_STYLE[kind];
  const item = EVENT_KINDS.find((k) => k.id === kind);
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs ring-1 ring-inset",
        tone,
        className
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {size === "short" ? item?.short : item?.label}
    </span>
  );
}
