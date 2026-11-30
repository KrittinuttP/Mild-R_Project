"use client";

import { useMemo, useState, type ReactNode } from "react";

import { EventCard, FeaturedEventCard } from "@/components/events/EventCard";
import { eventKindIcon } from "@/components/events/EventKindChip";
import { EVENT_KINDS, splitEventsForList } from "@/lib/events";
import { R_PILL_ACTIVE_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";
import type { EventKind, EventsBoard } from "@/types/vtuber";

type EventFilter = "all" | EventKind;

type EventsPageClientProps = {
  /** Board with date-derived status, resolved on the server. */
  board: EventsBoard;
};

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc sm:px-4",
        active
          ? R_PILL_ACTIVE_CLASS
          : "bg-white/[0.04] text-r-text-2 ring-1 ring-r-line ring-inset hover:text-r-text hover:ring-r-pri/50"
      )}
    >
      {children}
    </button>
  );
}

const GRID_CLASS = "grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6";

/** /events: kind filter, ongoing + upcoming on top, past events grouped by year. Cards open the event page. */
export function EventsPageClient({ board }: EventsPageClientProps) {
  const [filter, setFilter] = useState<EventFilter>("all");

  const counts = useMemo(() => {
    const out: Record<EventFilter, number> = { all: board.events.length, live: 0, stage: 0, meet: 0, campaign: 0 };
    for (const event of board.events) out[event.kind] += 1;
    return out;
  }, [board]);

  const { current, pastByYear } = useMemo(
    () =>
      splitEventsForList(
        filter === "all" ? board.events : board.events.filter((event) => event.kind === filter)
      ),
    [board, filter]
  );

  if (board.events.length === 0) {
    return <p className="text-sm text-r-text-3">ยังไม่มีอีเวนต์</p>;
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      <div
        className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="กรองตามแบบอีเวนต์"
      >
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
          ทั้งหมด
          <span className="tabular-nums opacity-60">{counts.all}</span>
        </FilterChip>
        {EVENT_KINDS.map((kind) => {
          const Icon = eventKindIcon(kind.id);
          return (
            <FilterChip key={kind.id} active={filter === kind.id} onClick={() => setFilter(kind.id)}>
              <Icon className="size-4" aria-hidden />
              {kind.label}
              <span className="tabular-nums opacity-60">{counts[kind.id]}</span>
            </FilterChip>
          );
        })}
      </div>

      {current.length > 0 ? (
        <section aria-labelledby="events-current" className="space-y-4">
          <h2 id="events-current" className="text-xs tracking-[0.18em] text-r-acc">
            {current.some((event) => event.status === "ongoing") ? "กำลังจัด · กำลังจะมา" : "กำลังจะมา"}
          </h2>
          <ul className="space-y-4">
            {current.map((event) => (
              <li key={event.id}>
                <FeaturedEventCard event={event} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {pastByYear.map((group) => (
        <section key={group.year} aria-labelledby={`events-${group.year}`} className="space-y-5">
          <div className="flex items-baseline gap-3 border-b border-r-line pb-3">
            <h2
              id={`events-${group.year}`}
              className="font-[family-name:var(--font-display)] text-2xl tabular-nums text-r-text"
            >
              {group.year}
            </h2>
            <span className="text-sm text-r-text-3">{group.events.length} อีเวนต์</span>
          </div>
          <ul className={GRID_CLASS}>
            {group.events.map((event) => (
              <li key={event.id}>
                <EventCard event={event} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {current.length === 0 && pastByYear.length === 0 ? (
        <p className="text-sm text-r-text-3">ยังไม่มีรายการในหมวดนี้</p>
      ) : null}
    </div>
  );
}
