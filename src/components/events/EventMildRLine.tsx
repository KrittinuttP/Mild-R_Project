import { Heart } from "lucide-react";

import { cn } from "@/lib/utils";
import type { EventMildRRole } from "@/types/vtuber";

type EventMildRLineProps = {
  role: EventMildRRole;
  className?: string;
};

/** Card line: Mild-R's part in the event, after a small pink heart. */
export function EventMildRLine({ role, className }: EventMildRLineProps) {
  return (
    <p className={cn("flex items-start gap-1.5 text-[13px] leading-snug text-r-text-2", className)}>
      <Heart className="mt-[3px] size-3.5 shrink-0 fill-r-pri/30 text-r-pri" aria-hidden />
      <span>
        <span className="sr-only">Mild-R ในงานนี้: </span>
        {role.label}
      </span>
    </p>
  );
}
