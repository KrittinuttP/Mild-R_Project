"use client";

import { useEffect, useRef, useState, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ProtectedImage } from "@/components/media/ProtectedImage";
import { postSummary, type PostBlock } from "@/lib/post-format";
import { cn } from "@/lib/utils";

export type EventPostViewerItem = {
  id: string;
  src: string;
  thumb: string;
  alt: string;
  /** Short heading of the post. */
  title: string;
  /** "ส่วน 2/15 · 30 Nov 2026" */
  label?: string;
  /** Full post text. */
  text?: string;
  sourceUrl?: string;
};

type EventPostViewerProps = {
  items: EventPostViewerItem[];
  activeIndex: number | null;
  onActiveIndexChange: (index: number | null) => void;
};

const SWIPE_MIN_PX = 50;
const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

/** Who posted it, from the link: "@LuminaVProject" on X, the page name on Facebook, the shop name. */
function sourceName(url?: string): { name: string; avatar: string; linkLabel: string } | null {
  if (!url) return null;
  const x = url.match(/\/\/(?:www\.)?(?:x|twitter)\.com\/([^/?#]+)/);
  if (x) return { name: `@${x[1]}`, avatar: x[1].slice(0, 2).toUpperCase(), linkLabel: "ดูโพสต์บน X" };
  const facebook = url.match(/facebook\.com\/([^/?#]+)/);
  if (facebook) return { name: `${facebook[1]} · Facebook`, avatar: "f", linkLabel: "ดูโพสต์บน Facebook" };
  if (/ticketmelon\.com/.test(url)) return { name: "Ticketmelon", avatar: "TM", linkLabel: "ดูหน้าขายบัตร" };
  if (/youtu\.?be/.test(url)) return { name: "YouTube", avatar: "YT", linkLabel: "ดูบน YouTube" };
  const host = url.match(/\/\/(?:www\.)?([^/]+)/)?.[1] ?? "ต้นทาง";
  return { name: host, avatar: host.slice(0, 2).toUpperCase(), linkLabel: "ดูต้นทาง" };
}

function SummaryView({ blocks }: { blocks: PostBlock[] }) {
  return (
    <div className="space-y-4">
      {blocks.map((block, index) => {
        if (block.type === "text") {
          return (
            <p key={index} className="text-sm leading-relaxed whitespace-pre-line text-r-text-2">
              {block.text}
            </p>
          );
        }
        if (block.type === "list") {
          return (
            <div key={index}>
              {block.title ? <p className="mb-1.5 text-sm font-semibold text-r-text">{block.title}</p> : null}
              <ul className="space-y-1 text-sm leading-relaxed text-r-text-2">
                {block.items.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-r-pri" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        }
        return (
          <dl key={index} className="divide-y divide-r-line/70 rounded-xl bg-white/[0.03] px-3.5 ring-1 ring-r-line ring-inset">
            {block.rows.map((row) => (
              <div key={row.label + row.price} className="flex items-start justify-between gap-3 py-2.5">
                <dt className="min-w-0 text-sm text-r-text">
                  {row.label}
                  {row.extra ? <span className="block text-xs text-r-text-3">{row.extra}</span> : null}
                  {row.notes.map((note) => (
                    <span key={note} className="block text-xs text-r-text-3">
                      {note}
                    </span>
                  ))}
                </dt>
                <dd className="shrink-0 text-[0.9375rem] font-semibold tabular-nums whitespace-nowrap text-r-acc">
                  {row.price} ฿
                </dd>
              </div>
            ))}
          </dl>
        );
      })}
    </div>
  );
}

/**
 * Announcement post viewer for /events/[id].
 * Desktop (lg+): image left · post panel right (summary / full text) · thread strip below.
 * Phone / tablet: image on top, the post's text under it (scrolls), prev / next bar at the bottom.
 */
export function EventPostViewer({ items, activeIndex, onActiveIndexChange }: EventPostViewerProps) {
  const open = activeIndex !== null && Boolean(items[activeIndex]);
  const index = activeIndex ?? 0;
  const item = items[index];
  const [mode, setMode] = useState<"summary" | "full">("summary");
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);

  const summary = postSummary(item?.text);
  const showSummary = Boolean(summary) && mode === "summary";
  const source = sourceName(item?.sourceUrl);
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  const go = (next: number) => {
    if (next < 0 || next >= items.length) return;
    onActiveIndexChange(next);
  };

  // New post: back to the top of the text, keep the active thumbnail in view, warm the neighbours.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.scrollTo({ top: 0 });
    scrollRef.current?.scrollTo({ top: 0 });
    stripRef.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
    for (const neighbour of [items[index - 1], items[index + 1]]) {
      if (neighbour) new Image().src = neighbour.src;
    }
  }, [open, index, items]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") go(index - 1);
      if (event.key === "ArrowRight") go(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onTouchStart = (event: TouchEvent) => {
    touchX.current = event.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchX.current;
    touchX.current = null;
    const end = event.changedTouches[0]?.clientX;
    if (start === null || end === undefined) return;
    if (end - start > SWIPE_MIN_PX) go(index - 1);
    if (start - end > SWIPE_MIN_PX) go(index + 1);
  };

  const close = () => onActiveIndexChange(null);
  const counter = `${index + 1} / ${items.length}`;

  const closeButton = (className?: string) => (
    <button
      type="button"
      onClick={close}
      aria-label="ปิด"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-r-text transition hover:bg-r-pri/20",
        FOCUS,
        className
      )}
    >
      <X className="size-4" aria-hidden />
    </button>
  );

  const sourceLink = item?.sourceUrl && source ? (
    <a
      href={item.sourceUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("inline-flex items-center gap-1.5 text-sm text-r-text-2 transition hover:text-r-text", FOCUS)}
    >
      {source.linkLabel}
      <ExternalLink className="size-3.5 opacity-80" aria-hidden />
    </a>
  ) : null;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/80 supports-backdrop-filter:backdrop-blur-sm"
        className="flex h-[100dvh] w-screen max-w-none flex-col gap-0 rounded-none bg-r-bg p-0 text-r-text ring-0 sm:max-w-none lg:h-[calc(100dvh-2rem)] lg:w-[min(96vw,1400px)] lg:gap-3 lg:rounded-2xl lg:p-4 lg:ring-1 lg:ring-r-line"
      >
        {item ? (
          <>
            {/* phone: top bar */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-r-line pr-2 pl-4 lg:hidden">
              <span className="text-sm tabular-nums text-r-text-3">{counter}</span>
              {closeButton()}
            </div>

            <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:gap-4 lg:overflow-hidden">
              {/* image */}
              <div
                className="relative aspect-square max-h-[62dvh] w-full shrink-0 overflow-hidden lg:max-h-none bg-[#0c0508] lg:aspect-auto lg:min-w-0 lg:flex-1 lg:shrink lg:rounded-xl"
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                <ProtectedImage
                  src={item.thumb}
                  alt=""
                  aria-hidden
                  wrapClassName="absolute inset-0 block"
                  className="h-full w-full scale-125 object-cover opacity-40 blur-3xl"
                />
                <ProtectedImage
                  key={item.id}
                  src={item.src}
                  alt={item.alt}
                  wrapClassName="absolute inset-0 block"
                  className="h-full w-full object-contain drop-shadow-[0_12px_40px_rgba(0,0,0,0.55)]"
                />
                {hasPrev ? (
                  <button
                    type="button"
                    onClick={() => go(index - 1)}
                    aria-label="โพสต์ก่อนหน้า"
                    className={cn(
                      "absolute top-1/2 left-3 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-r-bg/80 text-r-text ring-1 ring-r-line backdrop-blur-sm transition ring-inset hover:bg-r-pri hover:text-r-on-pri lg:flex",
                      FOCUS
                    )}
                  >
                    <ChevronLeft className="size-5" aria-hidden />
                  </button>
                ) : null}
                {hasNext ? (
                  <button
                    type="button"
                    onClick={() => go(index + 1)}
                    aria-label="โพสต์ถัดไป"
                    className={cn(
                      "absolute top-1/2 right-3 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-r-bg/80 text-r-text ring-1 ring-r-line backdrop-blur-sm transition ring-inset hover:bg-r-pri hover:text-r-on-pri lg:flex",
                      FOCUS
                    )}
                  >
                    <ChevronRight className="size-5" aria-hidden />
                  </button>
                ) : null}
              </div>

              {/* post panel */}
              <aside className="flex flex-col gap-3 px-4 pt-4 pb-6 lg:w-[440px] lg:shrink-0 lg:rounded-2xl lg:bg-white/[0.035] lg:p-5 lg:ring-1 lg:ring-r-line lg:ring-inset">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,var(--r-pri),var(--r-acc))] text-xs font-bold text-r-on-pri"
                  >
                    {source?.avatar ?? "?"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-r-text">{source?.name}</p>
                    {item.label ? <p className="text-xs tabular-nums text-r-text-3">{item.label}</p> : null}
                  </div>
                  {closeButton("hidden lg:flex")}
                </div>

                <DialogTitle className="text-xl leading-snug font-semibold text-r-text">{item.title}</DialogTitle>
                <DialogDescription className="sr-only">
                  {`โพสต์ ${counter}${item.label ? ` · ${item.label}` : ""}`}
                </DialogDescription>

                {summary ? (
                  <div className="flex gap-1.5" role="group" aria-label="รูปแบบข้อความ">
                    {(["summary", "full"] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={mode === value}
                        onClick={() => setMode(value)}
                        className={cn(
                          "h-8 rounded-full px-3.5 text-xs transition",
                          mode === value
                            ? "bg-r-pri/16 text-r-text ring-1 ring-r-pri/60 ring-inset"
                            : "text-r-text-3 ring-1 ring-r-line ring-inset hover:text-r-text",
                          FOCUS
                        )}
                      >
                        {value === "summary" ? "สรุป" : "ข้อความเต็ม"}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div ref={panelRef} className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
                  {showSummary && summary ? (
                    <SummaryView blocks={summary} />
                  ) : item.text ? (
                    <p className="text-sm leading-relaxed whitespace-pre-line text-r-text-2">{item.text}</p>
                  ) : (
                    <p className="text-sm text-r-text-3">โพสต์นี้มีแต่รูป ไม่มีข้อความ</p>
                  )}
                </div>

                {sourceLink ? <div className="hidden border-t border-r-line pt-3 lg:block">{sourceLink}</div> : null}
              </aside>
            </div>

            {/* desktop: whole thread */}
            {items.length > 1 ? (
              <div className="hidden shrink-0 items-center gap-3 lg:flex">
                <span className="shrink-0 text-xs tabular-nums text-r-text-3">{counter}</span>
                <div ref={stripRef} className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
                  {items.map((entry, i) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => go(i)}
                      aria-label={`ไปที่ ${entry.title}`}
                      aria-current={i === index ? "true" : undefined}
                      className={cn(
                        "size-12 shrink-0 overflow-hidden rounded-lg transition",
                        i === index ? "ring-2 ring-r-pri" : "opacity-50 hover:opacity-90",
                        FOCUS
                      )}
                    >
                      <ProtectedImage src={entry.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* phone: prev / source / next */}
            <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-t border-r-line px-3 lg:hidden">
              <button
                type="button"
                onClick={() => go(index - 1)}
                disabled={!hasPrev}
                className={cn(
                  "inline-flex h-10 items-center gap-1 rounded-full bg-white/[0.06] px-3.5 text-sm text-r-text disabled:opacity-35",
                  FOCUS
                )}
              >
                <ChevronLeft className="size-4" aria-hidden />
                ก่อนหน้า
              </button>
              {sourceLink}
              <button
                type="button"
                onClick={() => go(index + 1)}
                disabled={!hasNext}
                className={cn(
                  "inline-flex h-10 items-center gap-1 rounded-full bg-r-pri px-3.5 text-sm font-medium text-r-on-pri disabled:opacity-35",
                  FOCUS
                )}
              >
                ถัดไป
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
