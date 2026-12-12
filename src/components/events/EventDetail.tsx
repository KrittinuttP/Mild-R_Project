"use client";

import { Fragment, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Camera,
  ExternalLink,
  Gamepad2,
  Gift,
  Heart,
  Images,
  Info,
  MapPin,
  Mic,
  PlayCircle,
  Sparkles,
  Ticket,
  Users,
  type LucideIcon,
} from "lucide-react";

import { CoverImage } from "@/components/cards/CoverCard";
import { EventGoods } from "@/components/events/EventGoods";
import { EventKindChip } from "@/components/events/EventKindChip";
import { EventStatusBadge } from "@/components/events/EventStatusBadge";
import { BackLink } from "@/components/layout/BackLink";
import { EventPostViewer, type EventPostViewerItem } from "@/components/events/EventPostViewer";
import { ProtectedImage } from "@/components/media/ProtectedImage";
import {
  eventVideosLabel,
  eventYear,
  formatEnglishDateRange,
  formatEnglishDateShort,
  formatEventDateRangeEn,
} from "@/lib/events";
import { R_BODY_CLASS, R_CTA_OUTLINE_CLASS, R_CTA_PRIMARY_CLASS, R_H1_CLASS, R_H2_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";
import type {
  CalendarEvent,
  EventGalleryImage,
  EventHighlight,
  EventHighlightIcon,
  EventLive,
} from "@/types/vtuber";

type EventDetailProps = {
  event: CalendarEvent;
  gallery: EventGalleryImage[];
  lives?: EventLive[];
  older?: CalendarEvent;
  newer?: CalendarEvent;
  /** Event has a `/events/[id]/tickets` page (ticket types + meet rounds). */
  hasMeet?: boolean;
};

const HIGHLIGHT_ICON: Record<EventHighlightIcon, LucideIcon> = {
  users: Users,
  camera: Camera,
  game: Gamepad2,
  gift: Gift,
  ticket: Ticket,
  star: Sparkles,
  mic: Mic,
  play: PlayCircle,
};

const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

/* ---------- posts (gallery grouped by post, then by `group`) ---------- */

type LightboxTile = EventPostViewerItem;

type PostTile = {
  key: string;
  /** Index of the first image in the lightbox list. */
  start: number;
  thumbs: string[];
  title: string;
  label?: string;
  /** Stacked tile for several posts (e.g. 8 design previews). */
  stacked: boolean;
};

function postDate(image: EventGalleryImage) {
  return image.publishedAt ? formatEnglishDateShort(image.publishedAt.slice(0, 10)) : undefined;
}

function partRange(first?: string, last?: string) {
  if (!first || !last || first === last) return first;
  const a = first.match(/(\d+)\/(\d+)/);
  const b = last.match(/(\d+)\/(\d+)/);
  return a && b ? `ส่วน ${a[1]}–${b[1]}/${a[2]}` : first;
}

/** Oldest post first; posts with no date (ticket page, Facebook images) go last. Stable, so a thread keeps its order. */
function byPostDate(a: EventGalleryImage, b: EventGalleryImage) {
  const left = a.publishedAt ?? "\uffff";
  const right = b.publishedAt ?? "\uffff";
  return left < right ? -1 : left > right ? 1 : 0;
}

function buildPosts(event: CalendarEvent, unsorted: EventGalleryImage[]) {
  const gallery = [...unsorted].sort(byPostDate);
  const titleOf = (n: number) => `${event.titleLocal ?? event.title} — ภาพที่ ${n}`;

  if (gallery.length === 0) {
    const items: LightboxTile[] = (event.images ?? []).map((image, index) => ({
      id: `${event.id}-${index}`,
      src: image.src,
      thumb: image.src,
      alt: image.alt,
      title: image.alt,
    }));
    const tiles: PostTile[] = items.map((item, index) => ({
      key: item.id,
      start: index,
      thumbs: [item.thumb],
      title: item.alt,
      stacked: false,
    }));
    return { items, tiles, postCount: tiles.length };
  }

  const items: LightboxTile[] = gallery.map((image, index) => ({
    id: `${event.id}-${index}`,
    src: image.src,
    thumb: image.thumb,
    alt: image.title ?? image.alt,
    title: image.title ?? titleOf(index + 1),
    label: [image.part, postDate(image)].filter(Boolean).join(" · ") || undefined,
    sourceUrl: image.sourceUrl,
    text: image.caption,
  }));

  // 1) one tile per post (consecutive images with the same sourceUrl)
  const posts: { images: EventGalleryImage[]; start: number }[] = [];
  gallery.forEach((image, index) => {
    const last = posts[posts.length - 1];
    if (last && last.images[0].sourceUrl === image.sourceUrl) last.images.push(image);
    else posts.push({ images: [image], start: index });
  });

  // 2) merge consecutive posts that share a `group`
  const tiles: PostTile[] = [];
  for (let i = 0; i < posts.length; i += 1) {
    const post = posts[i];
    const head = post.images[0];
    const group = head.group;
    if (group) {
      let j = i;
      while (j + 1 < posts.length && posts[j + 1].images[0].group === group) j += 1;
      if (j > i) {
        const members = posts.slice(i, j + 1);
        const lastHead = members[members.length - 1].images[0];
        tiles.push({
          key: `${head.sourceUrl}-group`,
          start: post.start,
          thumbs: members.flatMap((m) => m.images.map((im) => im.thumb)),
          title: group,
          label: partRange(head.part, lastHead.part) ?? `${members.length} โพสต์`,
          stacked: true,
        });
        i = j;
        continue;
      }
    }
    tiles.push({
      key: head.sourceUrl + post.start,
      start: post.start,
      thumbs: post.images.map((im) => im.thumb),
      title: head.title ?? postDate(head) ?? titleOf(post.start + 1),
      label: [head.part, postDate(head)].filter(Boolean).join(" · ") || undefined,
      stacked: false,
    });
  }
  return { items, tiles, postCount: posts.length };
}

function sourceLinkLabel(url: string) {
  if (/\/\/(www\.)?(x|twitter)\.com\//.test(url)) return "ดูโพสต์บน X";
  if (/facebook\.com/.test(url)) return "ดูโพสต์บน Facebook";
  if (/youtu\.?be/.test(url)) return "ดูบน YouTube";
  return "ดูต้นทาง";
}

/* ---------- small pieces ---------- */

function Section({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className={cn("text-2xl sm:text-3xl", R_H2_CLASS)}>
          {title}
        </h2>
        {aside ? <span className="text-sm text-r-text-3">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

function ExternalButton({ href, primary, icon: Icon = ExternalLink, children }: { href: string; primary?: boolean; icon?: LucideIcon; children: ReactNode }) {
  const external = href.startsWith("http");
  return (
    <Link
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className={cn(primary ? R_CTA_PRIMARY_CLASS : R_CTA_OUTLINE_CLASS, "gap-2")}
    >
      {children}
      <Icon className="size-4" aria-hidden />
    </Link>
  );
}

function EventLiveRow({ live }: { live: EventLive }) {
  const when = [live.date ? formatEnglishDateShort(live.date) : null, live.time].filter(Boolean).join(" · ");
  const stats = [
    live.durationLabel,
    live.views !== undefined ? `${live.views.toLocaleString("en-US")} วิว` : null,
  ].filter(Boolean);

  return (
    <a
      href={live.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group flex gap-3 rounded-2xl r-card p-2.5 transition hover:bg-r-pri/[0.06] hover:ring-r-pri/40 sm:gap-4 sm:p-3",
        FOCUS
      )}
    >
      <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-xl bg-white/[0.03] sm:w-64">
        <ProtectedImage
          src={live.cover}
          alt=""
          wrapClassName="absolute inset-0 block"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
        <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition group-hover:bg-black/35">
          <span className="flex size-10 items-center justify-center rounded-full bg-r-pri text-r-on-pri sm:size-12">
            <PlayCircle className="size-5 sm:size-6" aria-hidden />
          </span>
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
        <p className="text-xs text-r-text-3">
          {[live.kind === "video" ? "คลิป" : "ไลฟ์", when].filter(Boolean).join(" · ")}
        </p>
        <p className="line-clamp-2 text-sm leading-snug text-r-text sm:text-base">{live.title}</p>
        {live.channelName || stats.length ? (
          <p className="truncate text-xs tabular-nums text-r-text-3">
            {[live.channelName, ...stats].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-r-pri sm:text-sm">
          ดูบน YouTube
          <ExternalLink className="size-3.5" aria-hidden />
        </span>
      </div>
    </a>
  );
}

function HighlightGrid({ items, numbered }: { items: EventHighlight[]; numbered?: boolean }) {
  return (
    <ol
      className={cn(
        "grid gap-3 sm:grid-cols-2",
        items.length >= 4 ? "lg:grid-cols-4" : items.length === 3 ? "lg:grid-cols-3" : ""
      )}
    >
      {items.map((item, index) => {
        const Icon = item.icon ? HIGHLIGHT_ICON[item.icon] : Sparkles;
        return (
          <li key={item.title} className="flex gap-3 rounded-2xl r-card p-4 sm:flex-col sm:gap-2">
            {numbered ? (
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-r-acc text-sm font-semibold text-r-bg">
                {index + 1}
              </span>
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-r-pri/14 text-r-pri">
                <Icon className="size-[18px]" aria-hidden />
              </span>
            )}
            <div className="min-w-0 space-y-1 sm:space-y-2">
              <p className="font-semibold text-r-text">{item.title}</p>
              <p className="text-sm leading-relaxed text-r-text-3">{item.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function TicketTable({ event }: { event: CalendarEvent }) {
  const tickets = event.tickets ?? [];
  const hasEarly = tickets.some((t) => t.earlyPrice !== undefined);
  const baht = (n: number) => `${n.toLocaleString("en-US")} ฿`;
  return (
    <div className="overflow-hidden rounded-2xl r-card">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-r-line text-xs text-r-text-3">
            <th scope="col" className="px-3 py-2.5 font-normal sm:px-4">บัตร</th>
            <th scope="col" className="px-3 py-2.5 text-right font-normal whitespace-nowrap sm:px-4">{hasEarly ? "รอบธรรมดา" : "ราคา"}</th>
            {hasEarly ? (
              <th scope="col" className="px-3 py-2.5 text-right font-normal whitespace-nowrap text-r-acc sm:px-4">Early Bird</th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {tickets.map((t) => (
            <tr key={t.name} className="border-b border-r-line/60 last:border-0">
              <th scope="row" className="px-3 py-3 font-normal sm:px-4">
                <span className="block text-r-text">{t.name}</span>
                {t.note ? <span className="mt-0.5 block text-xs text-r-text-3">{t.note}</span> : null}
              </th>
              <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-r-text sm:px-4">{baht(t.price)}</td>
              {hasEarly ? (
                <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap sm:px-4">
                  {t.earlyPrice !== undefined ? (
                    <span className="text-r-acc">{baht(t.earlyPrice)}</span>
                  ) : (
                    <span className="text-xs text-r-text-3">ไม่มีรอบนี้</span>
                  )}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {event.ticketsNote ? (
        <p className="border-t border-r-line px-4 py-3 text-xs leading-relaxed text-r-text-3">{event.ticketsNote}</p>
      ) : null}
    </div>
  );
}

function Timeline({ event }: { event: CalendarEvent }) {
  return (
    <ol>
      {(event.schedule ?? []).map((item, index, list) => {
        // The event's own day (first single-day row on its start date) gets the pink dot.
        const main = index === list.findIndex((row) => row.date === event.date && !row.endDate);
        return (
          <li key={`${item.date}-${index}`} className="flex gap-3.5">
            <div className="flex flex-col items-center">
              <span className={cn("mt-1.5 size-3 shrink-0 rounded-full", main ? "bg-r-pri" : "bg-r-acc")} aria-hidden />
              {index < list.length - 1 ? <span className="w-px flex-1 bg-r-line" aria-hidden /> : null}
            </div>
            <div className="min-w-0 pb-5">
              <p className={cn("text-sm tabular-nums", main ? "text-r-pri" : "text-r-acc")}>
                {formatEnglishDateRange(item.date, item.endDate)}
                {item.time ? ` · ${item.time}` : null}
              </p>
              <p className="mt-0.5 text-r-text">{item.label}</p>
              {item.note ? <p className="mt-0.5 text-sm text-r-text-3">{item.note}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function NotesBox({ title, notes }: { title: string; notes: string[] }) {
  return (
    <div className="rounded-2xl bg-r-nurse/[0.04] px-4 py-4 ring-1 ring-r-line ring-inset sm:px-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-r-text">
        <Info className="size-4 text-r-pri" aria-hidden />
        {title}
      </h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-6 text-sm leading-relaxed text-r-text-2">
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- page ---------- */

export function EventDetail({ event, gallery, lives = [], older, newer, hasMeet = false }: EventDetailProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const { items, tiles, postCount } = buildPosts(event, gallery);
  const place = [event.venue, event.platform].filter(Boolean).join(" · ");
  const kind = event.kind;
  const notes = event.notes ?? [];
  const schedule = event.schedule ?? [];
  const postUrls = new Set(gallery.map((image) => image.sourceUrl));
  const otherLinks = (event.sources ?? []).filter((s) => !postUrls.has(s.url));

  // Main button: tickets > the event's first video (live / stage) > none.
  const firstLive = lives[0];
  const watchLabel = !firstLive
    ? null
    : firstLive.kind === "video"
      ? kind === "stage"
        ? "ดูคลิปการแสดง"
        : "ดูคลิป"
      : event.status === "ended"
        ? "ย้อนดูไลฟ์"
        : "ไปที่ไลฟ์";

  const livesSection = lives.length ? (
    <Section id="event-lives" title={eventVideosLabel(lives) === "วิดีโอ" ? "คลิปจากงาน" : eventVideosLabel(lives)}>
      <ul className="space-y-3">
        {lives.map((live) => (
          <li key={live.videoId}>
            <EventLiveRow live={live} />
          </li>
        ))}
      </ul>
    </Section>
  ) : null;

  const highlightsSection = event.highlights?.length ? (
    <Section id="event-highlights" title="มีอะไรในงาน">
      <HighlightGrid items={event.highlights} />
    </Section>
  ) : null;

  const timelineSection = schedule.length ? (
    <Section id="event-schedule" title="ไทม์ไลน์">
      <Timeline event={event} />
      {notes.length && kind !== "campaign" ? <NotesBox title="หมายเหตุ" notes={notes} /> : null}
    </Section>
  ) : null;

  const notesOnly = !schedule.length && notes.length && kind !== "campaign" ? <NotesBox title="หมายเหตุ" notes={notes} /> : null;

  const detailsSection = event.details?.length ? (
    <Section id="event-details" title="รายละเอียด">
      <ul className="space-y-3">
        {event.details.map((line) => (
          <li key={line} className={cn("flex gap-3", R_BODY_CLASS)}>
            <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-r-pri" aria-hidden />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </Section>
  ) : null;

  const stepsSection = event.steps?.length ? (
    <Section id="event-steps" title="วิธีร่วม">
      <HighlightGrid items={event.steps} numbered />
      {notes.length ? <NotesBox title="เงื่อนไข" notes={notes} /> : null}
    </Section>
  ) : notes.length && kind === "campaign" ? (
    <NotesBox title="เงื่อนไข" notes={notes} />
  ) : null;

  const ticketsBlock = event.tickets?.length ? (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-12">
      <div id="event-tickets" className="scroll-mt-28">
        <Section id="event-tickets-title" title="ราคาบัตร">
          <TicketTable event={event} />
          {hasMeet ? (
            <Link href={`/events/${event.id}/tickets`} className={cn(R_CTA_OUTLINE_CLASS, "gap-2", FOCUS)}>
              ดูรอบมีตของทาเล้นทุกคน
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          ) : null}
        </Section>
      </div>
      {timelineSection}
    </div>
  ) : (
    timelineSection
  );

  const goodsSection = event.goods?.items.length ? (
    <Section id="event-goods" title={event.goods.title} aside={event.goods.shop}>
      <EventGoods
        goods={event.goods}
        notes={event.goods.notes?.length ? <NotesBox title={event.goods.notesTitle ?? "หมายเหตุ"} notes={event.goods.notes} /> : null}
      />
    </Section>
  ) : null;

  const postsSection = tiles.length ? (
    <Section
      id="event-gallery"
      title="โพสต์ประกาศ"
      aside={`${items.length} รูป${postCount !== items.length ? ` ใน ${postCount} โพสต์` : ""}`}
    >
      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5">
        {tiles.map((tile) => (
          <li key={tile.key}>
            <button
              type="button"
              onClick={() => setActiveIndex(tile.start)}
              aria-label={`ดูภาพ: ${tile.title}`}
              className={cn("group block w-full text-left", FOCUS)}
            >
              <span className="relative block aspect-square">
                {tile.stacked
                  ? tile.thumbs.slice(0, 3).map((thumb, i, arr) => (
                      <span
                        key={thumb}
                        className="absolute overflow-hidden rounded-xl bg-white/[0.03] shadow-[0_6px_14px_rgba(0,0,0,0.45)] ring-1 ring-r-line ring-inset"
                        style={{
                          inset: `${(arr.length - 1 - i) * 6}px ${i * 6}px ${i * 6}px ${(arr.length - 1 - i) * 6}px`,
                          zIndex: arr.length - i,
                        }}
                      >
                        <ProtectedImage src={thumb} alt="" loading="lazy" wrapClassName="absolute inset-0 block" className="h-full w-full object-cover" />
                      </span>
                    ))
                  : (
                      <span className="absolute inset-0 overflow-hidden rounded-xl bg-white/[0.03] ring-1 ring-r-line ring-inset transition group-hover:ring-r-pri/50">
                        <ProtectedImage
                          src={tile.thumbs[0]}
                          alt=""
                          loading="lazy"
                          wrapClassName="absolute inset-0 block"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      </span>
                    )}
                {tile.thumbs.length > 1 ? (
                  <span className="absolute right-2 bottom-2 z-10 inline-flex h-6 items-center gap-1 rounded-full bg-r-bg/85 px-2 text-xs text-r-text">
                    <Images className="size-3" aria-hidden />
                    {tile.thumbs.length} รูป
                  </span>
                ) : null}
              </span>
              <span className="mt-2.5 block px-0.5">
                {tile.label ? <span className="block text-[0.7rem] tabular-nums text-r-text-3">{tile.label}</span> : null}
                <span className="mt-0.5 line-clamp-2 block text-sm leading-snug text-r-text transition-colors group-hover:text-r-pri">
                  {tile.title}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  ) : null;

  const linksSection = otherLinks.length ? (
    <Section id="event-sources" title={tiles.length ? "ลิงก์อื่น" : "แหล่งข้อมูล"}>
      <ul className="flex flex-wrap gap-2">
        {otherLinks.map((source) => (
          <li key={source.url}>
            <Link
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm text-r-text-2 ring-1 ring-r-line ring-inset transition hover:text-r-text hover:ring-r-pri/50",
                FOCUS
              )}
            >
              {source.label}
              <ExternalLink className="size-3.5 shrink-0" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  ) : null;

  const body: ReactNode[] =
    kind === "meet"
      ? [highlightsSection, ticketsBlock, notesOnly, detailsSection, livesSection, goodsSection, postsSection, linksSection]
      : kind === "campaign"
        ? [stepsSection, detailsSection, ticketsBlock, livesSection, goodsSection, postsSection, linksSection]
        : [livesSection, highlightsSection, ticketsBlock, notesOnly, detailsSection, goodsSection, postsSection, linksSection];

  return (
    <article className="relative mx-auto max-w-6xl">
      <BackLink href="/events" className="mb-8">
        อีเวนต์ทั้งหมด
      </BackLink>

      <header className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-12">
        <div className="mx-auto w-full max-w-sm md:max-w-none">
          <CoverImage
            src={event.cover}
            alt={event.coverAlt ?? event.title}
            media="square-contain"
            className="rounded-3xl ring-1 ring-r-line ring-inset"
          />
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <EventStatusBadge event={event} />
            <EventKindChip kind={kind} />
            <span className="text-xs tabular-nums text-r-text-3">{eventYear(event)}</span>
          </div>
          <div>
            <h1 className={R_H1_CLASS}>{event.titleLocal ?? event.title}</h1>
            {event.titleLocal ? <p className="mt-2 text-base text-r-text-3">{event.title}</p> : null}
          </div>
          {event.summary ? <p className={R_BODY_CLASS}>{event.summary}</p> : null}

          {event.mildR ? (
            <div className="flex gap-3 rounded-2xl bg-r-pri/[0.07] px-4 py-3 ring-1 ring-r-pri/30 ring-inset">
              <Heart className="mt-0.5 size-4 shrink-0 fill-r-pri/30 text-r-pri" aria-hidden />
              <div>
                <p className="text-xs text-r-text-2">Mild-R ในงานนี้</p>
                <p className="mt-0.5 text-r-text">{event.mildR.label}</p>
                {event.mildR.note ? <p className="mt-0.5 text-sm text-r-text-3">{event.mildR.note}</p> : null}
              </div>
            </div>
          ) : null}

          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="flex gap-3 rounded-2xl r-card px-4 py-3">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-r-acc" aria-hidden />
              <div>
                <dt className="text-xs text-r-text-3">วันที่</dt>
                <dd className="mt-0.5 tabular-nums text-r-text">
                  {formatEventDateRangeEn(event)}
                  {event.timeLabel ? ` · ${event.timeLabel}` : null}
                </dd>
              </div>
            </div>
            {place ? (
              <div className="flex gap-3 rounded-2xl r-card px-4 py-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-r-acc" aria-hidden />
                <div>
                  <dt className="text-xs text-r-text-3">{kind === "meet" || kind === "stage" ? "สถานที่" : "ที่ไหน"}</dt>
                  <dd className="mt-0.5 text-r-text">{place}</dd>
                </div>
              </div>
            ) : null}
          </dl>

          <div className="flex flex-wrap gap-3">
            {event.ticketUrl ? (
              <ExternalButton href={event.ticketUrl} primary icon={Ticket}>
                ซื้อบัตร
              </ExternalButton>
            ) : watchLabel && firstLive && (kind === "live" || kind === "stage") ? (
              <ExternalButton href={firstLive.url} primary icon={PlayCircle}>
                {watchLabel}
              </ExternalButton>
            ) : event.tickets?.length ? (
              <Link href="#event-tickets" className={cn(R_CTA_OUTLINE_CLASS, "gap-2")}>
                ดูราคาบัตร
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            ) : null}
            {hasMeet ? (
              <Link href={`/events/${event.id}/tickets`} className={cn(R_CTA_OUTLINE_CLASS, "gap-2", FOCUS)}>
                ดูบัตรและรอบมีต
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            ) : null}
            {event.url ? <ExternalButton href={event.url}>{sourceLinkLabel(event.url) === "ดูบน YouTube" ? "ดูบน YouTube" : "โพสต์ประกาศ"}</ExternalButton> : null}
          </div>
        </div>
      </header>

      <div className="mt-14 space-y-14 sm:mt-16 sm:space-y-16">
        {body.map((node, index) => (node ? <Fragment key={index}>{node}</Fragment> : null))}
      </div>

      {older || newer ? (
        <nav aria-label="อีเวนต์อื่น" className="mt-16 grid gap-3 border-t border-r-line pt-8 sm:grid-cols-2">
          {older ? (
            <Link
              href={`/events/${older.id}`}
              className="group rounded-2xl px-4 py-4 ring-1 ring-r-line ring-inset transition hover:bg-r-pri/[0.06] hover:ring-r-pri/40"
            >
              <span className="inline-flex items-center gap-1.5 text-xs text-r-text-3">
                <ArrowLeft className="size-3.5" aria-hidden />
                ก่อนหน้า
              </span>
              <span className="mt-1 block text-r-text">{older.titleLocal ?? older.title}</span>
            </Link>
          ) : (
            <span className="hidden sm:block" />
          )}
          {newer ? (
            <Link
              href={`/events/${newer.id}`}
              className="group rounded-2xl px-4 py-4 text-right ring-1 ring-r-line ring-inset transition hover:bg-r-pri/[0.06] hover:ring-r-pri/40"
            >
              <span className="inline-flex items-center gap-1.5 text-xs text-r-text-3">
                ถัดไป
                <ArrowRight className="size-3.5" aria-hidden />
              </span>
              <span className="mt-1 block text-r-text">{newer.titleLocal ?? newer.title}</span>
            </Link>
          ) : null}
        </nav>
      ) : null}

      <EventPostViewer items={items} activeIndex={activeIndex} onActiveIndexChange={setActiveIndex} />
    </article>
  );
}
