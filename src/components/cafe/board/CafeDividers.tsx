import { KEYHOLE } from "@/components/cafe/board/brass";
import { LABEL, THAI } from "@/components/cafe/board/pieces";
import { cn } from "@/lib/utils";

/**
 * Thin gold rule with a keyhole ring, between two sections of /cafe. The next
 * section keeps its own top margin, so the rule sits a little closer to the
 * section above and the new heading gets the larger gap.
 */
export function CafeKeyholeRule({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "mx-auto flex w-[86%] max-w-[760px] items-center gap-4 px-5 pt-10 sm:w-[62%] sm:pt-14",
        className
      )}
    >
      <span className="h-px flex-1 bg-linear-to-r from-transparent to-cafe-gold/70" />
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-cafe-gold/75 sm:size-10">
        <svg viewBox="0 10 64 112" className="h-auto w-[30%] fill-cafe-gold">
          <path d={KEYHOLE} />
        </svg>
      </span>
      <span className="h-px flex-1 bg-linear-to-l from-transparent to-cafe-gold/70" />
    </div>
  );
}

/**
 * Break between the event's highlights (menu, activities, clue dossier) and the
 * extras below them (house menu, news, videos). `items` names the extras that
 * are on the page, so the line under the title never lists a hidden one.
 */
export function CafeZoneBreak({ items, className }: { items: string[]; className?: string }) {
  return (
    <div className={cn("mx-auto max-w-[1280px] px-5 pt-14 text-center sm:px-8 sm:pt-20", className)}>
      <div className="flex items-center gap-4">
        <span className="h-px flex-1 bg-cafe-gold/55" aria-hidden />
        <p className={cn(LABEL, "text-cafe-gold")}>Further Records</p>
        <span className="h-px flex-1 bg-cafe-gold/55" aria-hidden />
      </div>
      <p className={cn(THAI, "mt-3 text-lg font-semibold text-cafe-cream sm:text-xl")}>ข้อมูลเพิ่มเติม</p>
      {items.length > 0 ? (
        <p className={cn(THAI, "mt-1 text-sm text-cafe-text")}>{items.join(" · ")}</p>
      ) : null}
    </div>
  );
}
