import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, Ticket } from "lucide-react";

import { CoverImage } from "@/components/cards/CoverCard";
import { EventKindChip } from "@/components/events/EventKindChip";
import { EventMildRLine } from "@/components/events/EventMildRLine";
import { EventStatusBadge } from "@/components/events/EventStatusBadge";
import { eventMediaLabel, formatEventDateRangeEn } from "@/lib/events";
import { R_H3_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";
import type { CalendarEvent } from "@/types/vtuber";

const LINK_FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-solid focus-visible:outline-r-acc";

type EventCardProps = {
  event: CalendarEvent;
  headingAs?: "h2" | "h3" | "h4";
};

function place(event: CalendarEvent) {
  return event.venue ?? event.platform;
}

function cheapestTicket(event: CalendarEvent): number | undefined {
  const prices = (event.tickets ?? []).flatMap((t) =>
    t.earlyPrice !== undefined ? [t.price, t.earlyPrice] : [t.price]
  );
  return prices.length ? Math.min(...prices) : undefined;
}

/** Grid card on /events: whole card links to the event page (no modal). */
export function EventCard({ event, headingAs: Heading = "h3" }: EventCardProps) {
  const ended = event.status === "ended";
  const meta = [place(event), eventMediaLabel(event)].filter(Boolean).join(" · ");

  return (
    <Link href={`/events/${event.id}`} className={cn("group flex h-full flex-col gap-3", LINK_FOCUS)}>
      <CoverImage
        src={event.cover}
        alt={event.coverAlt ?? event.title}
        media="square-contain"
        hoverZoom
        dimmed={ended}
        className="rounded-2xl ring-1 ring-r-line ring-inset transition group-hover:ring-r-pri/50"
      >
        {ended ? null : <EventStatusBadge event={event} className="absolute top-3 left-3" />}
      </CoverImage>
      <div className="flex min-w-0 flex-col gap-1.5 px-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <EventKindChip kind={event.kind} size="short" />
          <span className="text-xs tabular-nums text-r-text-3">{formatEventDateRangeEn(event)}</span>
        </div>
        <Heading className="text-[0.95rem] leading-snug font-semibold text-r-text transition-colors group-hover:text-r-pri sm:text-base">
          {event.titleLocal ?? event.title}
        </Heading>
        {event.mildR ? <EventMildRLine role={event.mildR} /> : null}
        {meta ? <p className="text-xs text-r-text-3">{meta}</p> : null}
      </div>
    </Link>
  );
}

/** Large card for ongoing / upcoming events at the top of /events. */
export function FeaturedEventCard({ event }: { event: CalendarEvent }) {
  const from = cheapestTicket(event);

  return (
    <Link
      href={`/events/${event.id}`}
      className={cn(
        "group grid gap-5 rounded-3xl bg-[linear-gradient(120deg,rgba(34,214,191,0.07),rgba(242,67,125,0.05))] p-3 ring-1 ring-r-acc/30 ring-inset transition hover:ring-r-acc/60 sm:p-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-7 lg:grid-cols-[320px_minmax(0,1fr)]",
        LINK_FOCUS
      )}
    >
      <CoverImage
        src={event.cover}
        alt={event.coverAlt ?? event.title}
        media="square-contain"
        hoverZoom
        className="rounded-2xl"
      />
      <div className="flex min-w-0 flex-col gap-3 px-1 pb-2 md:py-2">
        <div className="flex flex-wrap items-center gap-2">
          <EventStatusBadge event={event} />
          <EventKindChip kind={event.kind} />
        </div>
        <div>
          <h3 className={cn(R_H3_CLASS, "text-xl leading-snug sm:text-2xl")}>
            {event.titleLocal ?? event.title}
          </h3>
          {event.titleLocal ? <p className="mt-1 text-sm text-r-text-3">{event.title}</p> : null}
        </div>
        {event.mildR ? <EventMildRLine role={event.mildR} className="text-sm" /> : null}
        <ul className="flex flex-col gap-1.5 text-sm text-r-text-2 sm:flex-row sm:flex-wrap sm:gap-x-5">
          <li className="inline-flex items-center gap-1.5 tabular-nums">
            <CalendarDays className="size-4 shrink-0 text-r-acc" aria-hidden />
            {formatEventDateRangeEn(event)}
            {event.timeLabel ? ` · ${event.timeLabel}` : null}
          </li>
          {place(event) ? (
            <li className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-r-acc" aria-hidden />
              {place(event)}
            </li>
          ) : null}
          {from !== undefined ? (
            <li className="inline-flex items-center gap-1.5 tabular-nums">
              <Ticket className="size-4 shrink-0 text-r-acc" aria-hidden />
              เริ่ม {from.toLocaleString("en-US")} บาท
            </li>
          ) : null}
        </ul>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-r-pri transition group-hover:gap-2.5">
          ดูรายละเอียด
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
