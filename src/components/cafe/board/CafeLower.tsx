"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { CafeFollowLinks } from "@/components/cafe/board/CafeFollowLinks";
import {
  BoardSection,
  EmptyFrame,
  LABEL,
  SealedZone,
  SectionHead,
  SERIF,
  THAI,
  keepUnits,
} from "@/components/cafe/board/pieces";
import { GOLD_BUTTON, KeyholePlate } from "@/components/cafe/board/brass";
import { ProtectedImage } from "@/components/media/ProtectedImage";
import { isStandInCafeImage, setLetter, visiblePrice } from "@/lib/cafe-board";
import { feedDate } from "@/lib/cafe-feeds";
import { cn } from "@/lib/utils";
import type { CafeGoodsItem, CafePage } from "@/types/vtuber";
import type { ImageLightboxItem } from "@/components/media/ImageLightbox";
import type { CafeCaseFileCover } from "@/lib/cafe-case-file";

type OpenPlate = (items: ImageLightboxItem[], index: number, group: string) => void;

type SetMark = { setId: string; letter: string; qty?: number };

/** goodsId → the sets that give it away, from the provision sets (single source of truth). */
function giveawayMarks(cafe: CafePage) {
  const marks = new Map<string, SetMark[]>();
  (cafe.promoSets?.items ?? []).forEach((set, index) => {
    const letter = setLetter(set.name, index);
    (set.gifts ?? []).forEach((gift) => {
      if (!gift.goodsId) return;
      const list = marks.get(gift.goodsId) ?? [];
      list.push({ setId: set.id, letter, qty: gift.qty });
      marks.set(gift.goodsId, list);
    });
  });
  return marks;
}

/** Several designs of one piece (Sticker 3 ลาย): one at a time, slides on every 3 s; stays on the first under reduced motion. */
function GoodsRotator({ images, alt }: { images: string[]; alt: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (images.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setShown((n) => (n + 1) % images.length), 3000);
    return () => window.clearInterval(timer);
  }, [images.length]);

  return (
    <span className="relative block h-full w-full">
      {images.map((src, index) => (
        <ProtectedImage
          key={src}
          src={src}
          alt={index === shown ? `${alt} (ลาย ${index + 1} จาก ${images.length})` : ""}
          aria-hidden={index === shown ? undefined : true}
          wrapClassName={cn(
            "absolute inset-0 flex items-center justify-center transition-[opacity,translate] duration-500 ease-out motion-reduce:transition-none",
            index === shown
              ? "translate-x-0 opacity-100"
              : index === (shown + images.length - 1) % images.length
                ? "-translate-x-5 opacity-0"
                : "translate-x-5 opacity-0"
          )}
          className="max-h-full max-w-full object-contain drop-shadow-[0_8px_10px_rgba(0,0,0,0.45)]"
        />
      ))}
      <span aria-hidden className="absolute inset-x-0 -bottom-4 flex justify-center gap-1.5">
        {images.map((src, index) => (
          <span
            key={src}
            className={cn(
              "size-1.5 rounded-full transition-colors duration-500",
              index === shown ? "bg-cafe-gold" : "bg-cafe-gold/30"
            )}
          />
        ))}
      </span>
    </span>
  );
}

/** One piece in the dossier: cut-out under a lamp in a dark frame, name on a caption band. Every piece the same size. */
function DossierCard({
  item,
  marks,
  showKind,
  onZoom,
}: {
  item: CafeGoodsItem;
  marks: SetMark[];
  showKind: boolean;
  onZoom: (() => void) | null;
}) {
  const sale = item.kind !== "giveaway";
  const price = sale ? visiblePrice(item.priceLabel) : "";
  const standIn = isStandInCafeImage(item.image, item.imageAlt);
  const alt = item.imageAlt ?? item.nameLocal ?? item.name;
  const designs = (item.images ?? []).filter(Boolean);
  const picture = standIn ? (
    <EmptyFrame pending className="h-full w-full" />
  ) : designs.length > 1 ? (
    <GoodsRotator images={designs} alt={alt} />
  ) : (
    <ProtectedImage
      src={item.image}
      alt={alt}
      wrapClassName="flex h-full w-full items-center justify-center"
      className="max-h-full max-w-full object-contain drop-shadow-[0_8px_10px_rgba(0,0,0,0.45)]"
    />
  );

  return (
    <article
      data-motion="drop"
      className="relative flex h-full flex-col overflow-hidden border border-cafe-gold/30 bg-cafe-void bg-[radial-gradient(ellipse_70%_60%_at_50%_42%,rgba(233,217,166,0.16),transparent_72%)]"
    >
      {showKind ? (
        <span
          className={cn(
            LABEL,
            "absolute top-2.5 left-2.5 z-10 px-2 py-0.5 text-[9px] sm:text-[9px]",
            sale ? "bg-cafe-forest text-cafe-cream" : "bg-cafe-gold text-cafe-ink"
          )}
        >
          {sale ? "For sale" : "Giveaway"}
        </span>
      ) : null}
      <div className="flex flex-1 flex-col items-center px-3 pt-5 sm:px-5 sm:pt-7">
        {onZoom ? (
          <button
            type="button"
            className="block h-36 w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cafe-gold sm:h-48"
            aria-label={`ดูรูป: ${alt}`}
            onClick={onZoom}
          >
            {picture}
          </button>
        ) : (
          <div className="h-36 w-full sm:h-48">{picture}</div>
        )}
        {/* the piece's shadow on the felt */}
        <span
          aria-hidden
          className={cn(
            "h-2.5 w-3/5 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.55),transparent_70%)]",
            designs.length > 1 ? "mt-5" : "mt-1"
          )}
        />
      </div>
      {/* Same band height on every card (room for a two-line name + one note), so the bands line up across a row. */}
      <div className="mt-3 flex min-h-[5rem] flex-col items-center border-t border-cafe-gold/40 bg-black/35 px-3 pt-3 pb-3.5 text-center sm:mt-4 sm:min-h-[5.25rem] sm:px-4 sm:pt-3.5 sm:pb-4">
        <span aria-hidden className="w-6 border-t-[1.5px] border-cafe-gold sm:w-7" />
        <h3 className={cn(THAI, "mt-2 text-[13.5px] leading-snug font-bold text-cafe-cream sm:text-base")}>
          {keepUnits(item.nameLocal ?? item.name)}
        </h3>
        {item.description ? (
          <p className="mt-1 text-xs font-semibold text-cafe-gold sm:text-[13px]">{item.description}</p>
        ) : null}
        {price ? (
          <p className={cn(SERIF, "mt-1.5 text-base font-bold text-cafe-cream")}>{price}</p>
        ) : null}
        {marks.length > 0 ? (
          <p className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
            <span className="text-xs text-cafe-text">ได้ในเซต</span>
            {marks.map((mark) => (
              <span
                key={mark.setId}
                className="bg-cafe-gold px-1.5 py-0.5 text-[11.5px] font-semibold text-cafe-ink"
              >
                {mark.letter}
                {mark.qty ? ` ×${mark.qty}` : ""}
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function CafeGoodsBlock({
  cafe,
  show,
  onOpen,
}: {
  cafe: CafePage;
  show: boolean;
  onOpen: OpenPlate;
}) {
  const [filter, setFilter] = useState("all");
  const goods = cafe.goods;
  if (!goods) return null;

  // Sale items stay off until they are announced (the server drops them too).
  const saleListed = Boolean(goods.saleListed);
  const items = goods.items.filter((item) => saleListed || item.kind === "giveaway");
  const marks = giveawayMarks(cafe);
  const sets = (cafe.promoSets?.items ?? []).map((set, index) => ({
    id: set.id,
    label: `เซต ${setLetter(set.name, index)}`,
    count: items.filter((item) => marks.get(item.id)?.some((mark) => mark.setId === set.id)).length,
  }));
  const saleCount = items.filter((item) => item.kind !== "giveaway").length;
  // The Giveaway / For sale tag only means something once both kinds are on the board.
  const hasSale = saleListed && saleCount > 0;
  const filters = [
    { id: "all", label: "ทั้งหมด", count: items.length },
    ...sets.filter((set) => set.count > 0),
    ...(saleListed && saleCount > 0 ? [{ id: "sale", label: "ของขาย", count: saleCount }] : []),
  ];
  const current = filters.some((entry) => entry.id === filter) ? filter : "all";
  const visible = items.filter((item) => {
    if (current === "all") return true;
    if (current === "sale") return item.kind !== "giveaway";
    return marks.get(item.id)?.some((mark) => mark.setId === current) ?? false;
  });
  const plates: ImageLightboxItem[] = visible
    .filter((item) => item.image && !isStandInCafeImage(item.image, item.imageAlt))
    .map((item) => ({
      id: item.id,
      src: item.image as string,
      alt: item.imageAlt ?? item.name,
      caption: item.nameLocal ?? item.name,
    }));

  return (
    <BoardSection id="goods" className="mt-24">
      <div>
        {show ? (
          <SectionHead
            eyebrow={goods.eyebrow}
            title={goods.title}
            titleLocal={goods.titleLocal}
            stamp={goods.stamp}
          />
        ) : (
          <SealedZone />
        )}
        {show ? (
          <>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-cafe-text">
              {sets.length === 0
                ? "ของแจกจากภารกิจในงาน และรางวัลใหญ่ Case Closed!"
                : saleListed
                  ? "ของที่ระลึกทั้งหมดของคดีนี้ — ทั้งของขาย และของแถมจากชุดเสบียง"
                  : "ของแถมจากชุดเสบียงทั้งหมด · เลือกเซตเพื่อดูว่าได้อะไรบ้าง"}
            </p>
            {filters.length > 1 ? (
              <div role="group" aria-label="กรองของที่ระลึก" className="mt-6 flex flex-wrap gap-2">
                {filters.map((entry) => {
                  const on = entry.id === current;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setFilter(entry.id)}
                      className={cn(
                        "min-h-10 border px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cafe-cream",
                        on
                          ? "border-cafe-gold bg-cafe-gold text-cafe-ink"
                          : "border-cafe-gold/50 text-cafe-text hover:border-cafe-gold"
                      )}
                    >
                      {entry.label} <span className="font-normal opacity-70">{entry.count}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {visible.map((item) => {
                const plateIndex = plates.findIndex((plate) => plate.id === item.id);
                return (
                  <DossierCard
                    key={item.id}
                    item={item}
                    marks={marks.get(item.id) ?? []}
                    showKind={hasSale}
                    onZoom={plateIndex < 0 ? null : () => onOpen(plates, plateIndex, goods.title)}
                  />
                );
              })}
            </div>
          </>
        ) : null}
      </div>
    </BoardSection>
  );
}

export function CafeVenueBlock({
  cafe,
  show,
  onOpen,
}: {
  cafe: CafePage;
  show: boolean;
  onOpen: OpenPlate;
}) {
  const venue = cafe.venueMenu;
  if (!venue) return null;
  const plates: ImageLightboxItem[] = venue.items.map((item, index) => ({
    id: item.id,
    src: item.image,
    alt: item.imageAlt ?? item.caption ?? `เมนูร้าน ${index + 1}`,
    caption: item.captionLocal
      ? `${item.caption ?? ""} · ${item.captionLocal}`.replace(/^ · /, "")
      : item.caption,
  }));

  // Extra info, not a highlight of the event: one slim strip; each button opens that menu page in the lightbox.
  return (
    <BoardSection id="venue-menu" className="mt-20 scroll-mt-24">
      {show ? (
        <div className="flex flex-col gap-5 border border-cafe-gold/35 bg-cafe-void/55 px-5 py-5 sm:px-7 sm:py-6 md:flex-row md:items-center md:justify-between md:gap-8">
          <div className="min-w-0">
            {venue.eyebrow ? (
              <p className={cn(LABEL, "flex items-center gap-2.5")}>
                <span className="size-1.5 rotate-45 bg-cafe-gold" aria-hidden />
                {venue.eyebrow}
              </p>
            ) : null}
            <h2 className={cn(THAI, "mt-2 text-xl leading-snug font-bold text-cafe-cream sm:text-2xl")}>
              {venue.titleLocal ?? venue.title}
            </h2>
            {venue.note ? <p className="mt-1.5 text-sm leading-relaxed text-cafe-text">{venue.note}</p> : null}
          </div>
          <div className="flex flex-wrap gap-3 md:flex-none">
            {venue.items.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpen(plates, index, venue.title)}
                aria-label={`ดู${item.captionLocal ?? item.caption ?? "เมนูร้าน"}`}
                className="flex min-h-11 w-full items-center gap-3 border border-cafe-gold/50 bg-cafe-deep/60 py-2 pr-4 pl-2 text-left sm:w-auto transition-colors hover:border-cafe-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cafe-gold"
              >
                <ProtectedImage
                  src={item.image}
                  alt=""
                  wrapClassName="block size-12 shrink-0 overflow-hidden"
                  className="size-12 object-cover"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-cafe-cream">{item.captionLocal ?? item.caption}</span>
                  {item.caption && item.captionLocal ? (
                    <span className={cn(LABEL, "block text-[10px] sm:text-[10px]")}>{item.caption}</span>
                  ) : null}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <SealedZone />
      )}
    </BoardSection>
  );
}

/** Full-width banner into the webtoon: cover art faded behind, copy and button centred. */
export function CafeStoryBlock({
  cover,
  showCaseFile,
}: {
  cover: CafeCaseFileCover | null;
  showCaseFile: boolean;
}) {
  return (
    <BoardSection id="story" className="mt-24">
      <h2 className="sr-only">Story · แฟ้มคดี</h2>
      {showCaseFile ? (
        <Link
          href="/cafe/event"
          data-motion="rise"
          className="group relative flex min-h-[250px] items-center justify-center overflow-hidden border border-cafe-gold/45 bg-cafe-ink text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cafe-cream sm:min-h-[280px]"
        >
          {cover ? (
            <ProtectedImage
              src={cover.image}
              alt=""
              aria-hidden
              wrapClassName="pointer-events-none absolute inset-0 block"
              className="size-full object-cover opacity-40 grayscale-[.3] transition duration-500 group-hover:scale-[1.03] group-hover:opacity-50"
            />
          ) : null}
          <span
            aria-hidden
            className="absolute inset-0 bg-[radial-gradient(ellipse_70%_90%_at_50%_50%,rgba(10,31,26,0.55),rgba(10,31,26,0.92))]"
          />
          <span aria-hidden className="absolute inset-2.5 border border-cafe-gold/25" />
          <div className="relative px-5 py-7">
            <p className={LABEL}>Opening Act</p>
            <p data-motion="lens" className={cn(THAI, "mt-2 text-3xl font-bold text-cafe-cream sm:text-4xl")}>
              แฟ้มคดี
            </p>
            <p className={cn(THAI, "mt-1.5 text-base text-cafe-gold-soft sm:text-lg")}>
              อ่านเรื่องเปิดคดีแบบเว็บตูน ก่อนลงพื้นที่จริง
            </p>
            <span className={cn(GOLD_BUTTON, "mx-auto mt-5 inline-flex min-h-11 w-auto px-5 text-sm")}>
              อ่านแฟ้มคดี →
            </span>
          </div>
        </Link>
      ) : (
        <SealedZone className="mt-0" />
      )}
    </BoardSection>
  );
}

/** "See You at the Scene": the invitation at the end of the page, on one cream paper. */
export function CafeClosingBlock({ cafe }: { cafe: CafePage }) {
  const closing = cafe.closing;
  const paragraph = closing.body[0];
  const schedule = cafe.dispatch.schedule;
  const location = cafe.dispatch.location;
  const day = schedule.startsAt ? feedDate(schedule.startsAt) : schedule.label;
  const place = [location.imageAlt ?? location.label, location.detail ? `(${location.detail})` : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <BoardSection className="mt-24 mb-24" width="820">
      <div
        data-motion="rise"
        className="relative bg-cafe-cream px-5 pt-[34px] pb-[26px] text-center text-cafe-ink shadow-[0_14px_26px_rgba(0,0,0,0.45)] sm:px-12 sm:pt-11 sm:pb-[34px]"
      >
        <KeyholePlate className="top-0 left-1/2 -translate-x-1/2 -translate-y-[60%]" />
        <h2 className={cn(SERIF, "text-[1.75rem] leading-tight font-bold sm:text-4xl")}>{closing.title}</h2>
        {closing.titleLocal ? (
          <p className={cn(THAI, "mt-1.5 text-[17px] text-cafe-gold-deep sm:text-[19px]")}>{closing.titleLocal}</p>
        ) : null}
        {paragraph ? (
          <p className={cn(THAI, "mx-auto mt-[18px] max-w-[560px] text-[15.5px] leading-[1.85] sm:text-[17px]")}>{paragraph}</p>
        ) : null}
        <p className={cn(SERIF, "mt-4 text-[15px] font-bold sm:text-base")}>
          {[day, schedule.detail].filter(Boolean).join(" · ")}
        </p>
        <p className={cn(THAI, "mt-1 text-sm text-cafe-ink-soft sm:text-[15px]")}>{place}</p>
        {closing.ctas?.length ? (
          <div className="mt-6 flex flex-col items-stretch justify-center gap-3 min-[560px]:flex-row min-[560px]:items-center">
            <CafeFollowLinks ctas={closing.ctas} tone="paper" />
          </div>
        ) : null}
        {closing.disclaimer ? (
          <p className={cn(THAI, "mt-[18px] text-[12.5px] leading-relaxed text-cafe-ink-muted")}>{closing.disclaimer}</p>
        ) : null}
      </div>
    </BoardSection>
  );
}
