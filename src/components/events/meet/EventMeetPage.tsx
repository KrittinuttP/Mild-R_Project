"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, CalendarDays, Camera, Clock, Gift, Info, Mail, MapPin, Search, Star, Ticket, X } from "lucide-react";

import { MeetAvatar } from "@/components/events/meet/MeetAvatar";
import { BackLink } from "@/components/layout/BackLink";
import { ProtectedImage } from "@/components/media/ProtectedImage";
import { formatEventDateRangeEn } from "@/lib/events";
import { R_CTA_PRIMARY_CLASS, R_H1_CLASS, R_H2_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";
import type {
  CalendarEvent,
  EventMeet,
  EventMeetKind,
  EventMeetRound,
  EventMeetTalent,
  EventMeetTicketType,
} from "@/types/vtuber";

const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const KIND_LABEL: Record<EventMeetKind, string> = { normal: "Normal", special: "Special" };

/** "Tue 1 Dec 00:00" from "2026-12-01T00:00+07:00" — by hand so server and browser agree. */
function dayTime(iso: string) {
  const [date, rest = ""] = iso.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const weekday = EN_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const time = rest.slice(0, 5);
  return `${weekday} ${d} ${EN_MONTHS[m - 1]}${time ? ` ${time}` : ""}`;
}

function shortDay(ymd: string) {
  const [, m, d] = ymd.split("-").map(Number);
  return `${d} ${EN_MONTHS[m - 1]}`;
}

/** URL id of a talent for `?t=`: "Xonebu X'thulhuI" → "xonebu-x-thulhui", "Dëa Ex Δ" → "dea-ex". */
export function talentSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Keep `?t=` in the address bar in step with the picked talent, without a navigation. */
function syncTalentParam(name: string | null) {
  const params = new URLSearchParams(window.location.search);
  if (name) params.set("t", talentSlug(name));
  else params.delete("t");
  const qs = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
}

function scrollToRounds() {
  document.getElementById("meet-rounds")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function minutes(round: EventMeetRound) {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return toMin(round.end) - toMin(round.start);
}

function KindTag({ kind, className }: { kind: EventMeetKind; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 flex-none items-center rounded-md px-2 text-[11px] font-semibold",
        kind === "special" ? "bg-r-pri/15 text-r-text ring-1 ring-r-pri/50 ring-inset" : "bg-white/[0.06] text-r-text-2",
        className
      )}
    >
      {KIND_LABEL[kind]}
    </span>
  );
}

function Section({ id, title, aside, children }: { id: string; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className={cn("scroll-mt-24 text-2xl sm:text-3xl", R_H2_CLASS)}>
          {title}
        </h2>
        {aside ? <span className="text-sm text-r-text-3">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

const INCLUDE_ICON = [Camera, Mail, Mail, Gift];

function TicketCard({ ticket, cheapest }: { ticket: EventMeetTicketType; cheapest: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-2xl r-card p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium text-r-text">{ticket.name}</p>
        <KindTag kind={ticket.kind} />
      </div>
      <p className={cn("text-3xl font-semibold tabular-nums", cheapest ? "text-r-acc" : "text-r-text")}>
        ฿{ticket.price.toLocaleString("en-US")}
      </p>
      <p className="flex items-center gap-2 text-sm text-r-text-2">
        <Clock className="size-4 text-r-text-3" aria-hidden />
        {ticket.talk}
      </p>
      {ticket.includes?.length ? (
        <ul className="space-y-1.5">
          {ticket.includes.map((item, index) => {
            const Icon = INCLUDE_ICON[index] ?? Gift;
            return (
              <li key={item} className="flex items-center gap-2 text-sm text-r-text-2">
                <Icon className="size-4 flex-none text-r-pri" aria-hidden />
                {item}
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="mt-auto border-t border-r-line pt-3 text-xs text-r-text-3">
        เปิดขาย {dayTime(ticket.saleStart)}
        {ticket.saleEnd ? ` · ถึง ${shortDay(ticket.saleEnd)}` : ""}
      </p>
    </div>
  );
}

type Filter = "all" | EventMeetKind | "focus";

export function EventMeetPage({
  event,
  meet,
  standalone = false,
  initialPick,
}: {
  event: CalendarEvent;
  meet: EventMeet;
  /** `?t=` from the URL (a talentSlug): that talent starts picked and the page scrolls to the rounds. */
  initialPick?: string;
  /**
   * Single-page domain (christmas.): no link back to the event page, and a neutral page
   * for every talent's fans — no Mild-R section, nobody highlighted until the visitor taps a talent.
   */
  standalone?: boolean;
}) {
  const initialName = initialPick ? (meet.talents.find((t) => talentSlug(t.name) === initialPick)?.name ?? null) : null;
  const [filter, setFilter] = useState<Filter>(initialName ? "focus" : "all");
  const [query, setQuery] = useState("");
  /** Talent the visitor tapped. Overrides the default highlight. Mirrored in `?t=`. */
  const [picked, setPicked] = useState<string | null>(initialName);

  // Shared link with ?t=: go straight to that talent's rounds.
  useEffect(() => {
    if (initialName) scrollToRounds();
  }, [initialName]);

  const avatarOf = useMemo(() => new Map(meet.talents.map((t) => [t.name, t.avatar])), [meet.talents]);
  // Main site: Mild-R section at the top and highlighted by default. Standalone: nobody until tapped.
  const focusName = standalone ? null : meet.focus;
  const isFocus = (name: string) => focusName !== null && name === focusName;
  const focusRounds = focusName ? meet.rounds.filter((round) => round.talents.includes(focusName)) : [];
  const highlight = picked ?? focusName;
  const isOn = (name: string) => highlight !== null && name === highlight;
  const highlightRounds = highlight ? meet.rounds.filter((round) => round.talents.includes(highlight)) : [];
  /** Tap a talent: pick (tap again to drop). From a card, also jump to their rounds. */
  const choose = (name: string | null, jump = false) => {
    const next = name !== null && picked === name ? null : name;
    setPicked(next);
    syncTalentParam(next);
    if (next && jump) {
      setFilter("focus");
      requestAnimationFrame(scrollToRounds);
    } else if (!next && filter === "focus") {
      setFilter("all");
    }
  };
  const activeFilter: Filter = filter === "focus" && !highlight ? "all" : filter;
  const cheapest = Math.min(...meet.ticketTypes.map((t) => t.price));
  const normalCount = meet.rounds.filter((r) => r.kind === "normal").length;
  const specialCount = meet.rounds.length - normalCount;
  const firstSale = [...meet.ticketTypes].map((t) => t.saleStart).sort()[0];

  const q = query.trim().toLowerCase();
  const shownTalents = q ? meet.talents.filter((t) => t.name.toLowerCase().includes(q)) : meet.talents;
  // Grouped by generation, in the file's order.
  const genGroups: { gen: string; talents: EventMeetTalent[] }[] = [];
  for (const talent of shownTalents) {
    const gen = talent.gen ?? "อื่น ๆ";
    const group = genGroups.find((g) => g.gen === gen);
    if (group) group.talents.push(talent);
    else genGroups.push({ gen, talents: [talent] });
  }

  const shownRounds = meet.rounds.filter((round) => {
    if (activeFilter === "focus" && !round.talents.some(isOn)) return false;
    if ((activeFilter === "normal" || activeFilter === "special") && round.kind !== activeFilter) return false;
    if (q && !round.talents.some((name) => name.toLowerCase().includes(q))) return false;
    return true;
  });

  const filters: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "ทุกรอบ", count: meet.rounds.length },
    { key: "normal", label: "Normal", count: normalCount },
    { key: "special", label: "Special", count: specialCount },
    ...(highlight ? [{ key: "focus" as const, label: `เฉพาะ ${highlight}`, count: highlightRounds.length }] : []),
  ];

  return (
    <article className="relative mx-auto max-w-6xl">
      {standalone ? null : (
        <BackLink href={`/events/${event.id}`} className="mb-8">
          กลับหน้าอีเวนต์
        </BackLink>
      )}

      <header className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
        {event.cover ? (
          <ProtectedImage
            src={event.cover}
            alt={event.coverAlt ?? event.title}
            wrapClassName="block size-28 flex-none overflow-hidden rounded-2xl ring-1 ring-r-line sm:size-36"
            className="size-full object-cover"
          />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="text-sm text-r-acc">บัตรและรอบมีต</p>
          <h1 className={R_H1_CLASS}>{event.title}</h1>
          {event.titleLocal ? <p className="-mt-1 text-r-text-3">{event.titleLocal}</p> : null}
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-r-text-2">
            <li className="flex items-center gap-2">
              <CalendarDays className="size-4 text-r-acc" aria-hidden />
              <span className="tabular-nums">
                {formatEventDateRangeEn(event)}
                {event.timeLabel ? ` · ${event.timeLabel}` : ""}
              </span>
            </li>
            {event.venue ? (
              <li className="flex items-center gap-2">
                <MapPin className="size-4 text-r-acc" aria-hidden />
                {event.venue}
              </li>
            ) : null}
            {firstSale ? (
              <li className="flex items-center gap-2">
                <Ticket className="size-4 text-r-acc" aria-hidden />
                เริ่มขาย {dayTime(firstSale)}
              </li>
            ) : null}
          </ul>
        </div>
        {event.ticketUrl ? (
          <Link
            href={event.ticketUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(R_CTA_PRIMARY_CLASS, "flex-none self-start sm:self-center", FOCUS)}
          >
            <Ticket className="size-4" aria-hidden />
            ซื้อบัตร
          </Link>
        ) : null}
      </header>

      <div className="mt-14 space-y-14 sm:mt-16 sm:space-y-16">
        {focusRounds.length ? (
          <Section id="meet-focus" title={`รอบของ ${focusName}`} aside={`${focusRounds.length} รอบ`}>
            <div className="grid gap-4 md:grid-cols-3">
              {focusRounds.map((round) => {
                const others = round.talents.filter((name) => !isFocus(name));
                return (
                  <div key={round.n} className="flex flex-col gap-3 rounded-2xl bg-r-pri/[0.08] p-5 ring-1 ring-r-pri/40 ring-inset">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-r-pri">รอบ {round.n}</span>
                      <KindTag kind={round.kind} />
                    </div>
                    <p className="text-3xl font-semibold tabular-nums text-r-text">
                      {round.start} – {round.end}
                    </p>
                    <p className="text-sm leading-relaxed text-r-text-2">
                      {minutes(round)} นาที ·{" "}
                      {others.length ? `มีตพร้อม ${others.join(", ")}` : `${focusName} คนเดียว`}
                    </p>
                  </div>
                );
              })}
            </div>
          </Section>
        ) : null}

        <Section id="meet-tickets" title="ประเภทบัตร" aside="*มีจำนวนจำกัด">
          <div className="grid gap-4 md:grid-cols-3">
            {meet.ticketTypes.map((ticket) => (
              <TicketCard key={ticket.name} ticket={ticket} cheapest={ticket.price === cheapest} />
            ))}
          </div>
        </Section>

        <Section id="meet-talents" title={`ทาเล้นทั้ง ${meet.talents.length} คน`} aside="แตะการ์ดเพื่อดูรอบของคนนั้น">
          <label className="relative block max-w-sm">
            <span className="sr-only">หาชื่อวี</span>
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-r-text-3" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="หาชื่อวี เช่น Draki"
              className="h-11 w-full rounded-full bg-white/[0.03] pr-10 pl-11 text-sm text-r-text ring-1 ring-r-line outline-none ring-inset placeholder:text-r-text-3/70 focus:ring-2 focus:ring-r-pri/40"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="ล้างคำค้น"
                className={cn("absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-r-text-3 hover:text-r-text", FOCUS)}
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : null}
          </label>
          {picked ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-r-pri/[0.08] px-4 py-3 ring-1 ring-r-pri/40 ring-inset">
              <MeetAvatar name={picked} src={avatarOf.get(picked)} size={32} focus />
              <p className="min-w-0 flex-1 basis-48 text-sm text-r-text">
                ไฮไลต์ <span className="font-semibold text-r-pri">{picked}</span>
                <span className="text-r-text-3"> · {highlightRounds.length} รอบ</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter("focus");
                  scrollToRounds();
                }}
                className={cn("inline-flex h-9 items-center gap-1.5 rounded-full bg-r-pri px-4 text-sm font-semibold text-r-on-pri", FOCUS)}
              >
                ดูรอบในตาราง
                <ArrowDown className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => choose(null)}
                aria-label="เลิกไฮไลต์"
                className={cn("flex size-9 items-center justify-center rounded-full text-r-text-3 ring-1 ring-r-line ring-inset hover:text-r-text", FOCUS)}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          ) : null}
          {genGroups.length ? (
            <div className="space-y-8">
              {genGroups.map((group) => (
                <div key={group.gen} className="space-y-3">
                  <h3 className="flex items-baseline gap-2 text-sm font-semibold tracking-wide text-r-text-2">
                    {group.gen.replace(/^Lumina-/, "")}
                    <span className="font-normal text-r-text-3">{group.talents.length} คน</span>
                  </h3>
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.talents.map((talent) => {
                      const mine = meet.rounds.filter((round) => round.talents.includes(talent.name));
                      const on = isOn(talent.name);
                      return (
                        <li key={talent.name}>
                          <button
                            type="button"
                            aria-pressed={on}
                            onClick={() => choose(talent.name, true)}
                            className={cn(
                              "flex h-full w-full gap-4 rounded-2xl p-4 text-left ring-1 ring-inset transition",
                              on ? "bg-r-pri/[0.1] ring-r-pri/60" : "r-card ring-transparent hover:ring-r-line",
                              FOCUS
                            )}
                          >
                            <MeetAvatar name={talent.name} src={talent.avatar} size={56} focus={on} />
                            <span className="block min-w-0 flex-1 space-y-2">
                              <span className={cn("flex items-center gap-1.5 font-medium", on ? "text-r-pri" : "text-r-text")}>
                                {on ? <Star className="size-4 flex-none fill-r-pri" aria-hidden /> : null}
                                {talent.name}
                              </span>
                              {(["normal", "special"] as const).map((kind) => {
                                const rows = mine.filter((round) => round.kind === kind);
                                if (!rows.length) return null;
                                return (
                                  <span key={kind} className="flex items-start gap-2">
                                    <KindTag kind={kind} className="mt-0.5 w-16 justify-center" />
                                    <span className="block min-w-0 space-y-0.5 text-sm tabular-nums text-r-text-2">
                                      {rows.map((round) => (
                                        <span key={round.n} className="block">
                                          {round.start}–{round.end} <span className="text-xs text-r-text-3">· รอบ {round.n}</span>
                                        </span>
                                      ))}
                                    </span>
                                  </span>
                                );
                              })}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-r-text-3">ไม่เจอชื่อนี้ในงาน</p>
          )}
        </Section>

        <Section id="meet-rounds" title="ตารางรอบทั้งวัน" aside={`${meet.rounds.length} รอบ`}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="กรองรอบ">
            {filters.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={activeFilter === item.key}
                onClick={() => setFilter(item.key)}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm ring-1 ring-inset transition",
                  activeFilter === item.key ? "bg-r-pri/15 text-r-text ring-r-pri/70" : "text-r-text-2 ring-r-line hover:text-r-text",
                  FOCUS
                )}
              >
                {item.key === "focus" ? <Star className="size-3.5" aria-hidden /> : null}
                {item.label}
                <span className="tabular-nums text-r-text-3">{item.count}</span>
              </button>
            ))}
          </div>
          {q ? <p className="text-xs text-r-text-3">แสดงเฉพาะรอบที่มี “{query.trim()}”</p> : null}
          {shownRounds.length ? (
            <ol className="overflow-hidden rounded-2xl r-card">
              {shownRounds.map((round) => {
                const focus = round.talents.some(isOn);
                return (
                  <li
                    key={round.n}
                    className={cn(
                      "grid gap-2 border-b border-r-line/60 px-4 py-3 last:border-0 sm:grid-cols-[9.5rem_4.5rem_6.5rem_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-5",
                      focus && "bg-r-pri/[0.08] shadow-[inset_3px_0_0_var(--r-pri)]"
                    )}
                  >
                    <div className="flex items-center gap-3 sm:contents">
                      <span className="text-base font-semibold tabular-nums text-r-text">
                        {round.start} – {round.end}
                      </span>
                      <span className={cn("text-sm", focus ? "text-r-pri" : "text-r-text-3")}>รอบ {round.n}</span>
                      <span className="ml-auto flex items-center gap-1.5 sm:ml-0">
                        <KindTag kind={round.kind} />
                        <span className="text-xs text-r-text-3">{minutes(round)} นาที</span>
                      </span>
                    </div>
                    <ul className="flex flex-wrap gap-1.5">
                      {round.talents.map((name) => {
                        const me = isOn(name);
                        return (
                          <li key={name}>
                            <button
                              type="button"
                              aria-pressed={me}
                              onClick={() => choose(name)}
                              className={cn(
                                "inline-flex h-8 items-center gap-1.5 rounded-full pr-3 pl-1 text-[13px] transition",
                                me
                                  ? "bg-r-pri font-semibold text-r-on-pri"
                                  : "text-r-text-2 ring-1 ring-r-line ring-inset hover:text-r-text hover:ring-r-pri/50",
                                FOCUS
                              )}
                            >
                              <MeetAvatar name={name} src={avatarOf.get(name)} size={24} />
                              {name}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-sm text-r-text-3">ไม่มีรอบที่ตรงกับตัวกรอง</p>
          )}
        </Section>

        <div className="flex gap-3 rounded-2xl bg-r-nurse/[0.04] px-4 py-4 ring-1 ring-r-line ring-inset sm:px-5">
          <Info className="mt-0.5 size-4 flex-none text-r-pri" aria-hidden />
          <ul className="list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-r-text-2">
            <li>
              รอบ Normal ใช้บัตร Normal Meeting (รอบละ 5 คน) · รอบ Special ใช้บัตร Special Meeting (ทาเล้นคนเดียว)
            </li>
            <li>
              ข้อมูลจาก{" "}
              <Link href={meet.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-r-text">
                {meet.sourceLabel}
              </Link>{" "}
              · เช็กล่าสุด {dayTime(meet.checkedAt)} · ถ้าต่างกัน ให้ยึดหน้าขายบัตร
            </li>
          </ul>
        </div>
      </div>
    </article>
  );
}
