"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, ZoomIn } from "lucide-react";

import { ImageLightbox, type ImageLightboxItem } from "@/components/media/ImageLightbox";
import { ProtectedImage } from "@/components/media/ProtectedImage";
import { R_CHIP_PRI_CLASS, R_CTA_PRIMARY_CLASS, R_PILL_ACTIVE_FILL_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";
import type { EventGoods as EventGoodsData, EventGoodsItem } from "@/types/vtuber";

const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

function baht(value: number) {
  return value.toLocaleString("en-US");
}

/**
 * Item picker. `list` = rows beside the image (md and up);
 * `strip` = a swipeable row of thumbnails under the image (phones).
 */
function GoodsPicker({
  items,
  active,
  onSelect,
  layout,
}: {
  items: EventGoodsItem[];
  active: number;
  onSelect: (index: number) => void;
  layout: "list" | "strip";
}) {
  const list = layout === "list";
  return (
    <ul
      aria-label="เลือกสินค้า"
      className={cn(list ? "flex flex-col gap-2.5 md:h-full" : "flex gap-2 overflow-x-auto px-3 pt-3 pb-1 [scrollbar-width:none]")}
    >
      {items.map((item, index) => {
        const selected = index === active;
        return (
          <li key={item.name} className={list ? "md:min-h-0 md:flex-1" : "shrink-0"}>
            <button
              type="button"
              onClick={(e) => {
                onSelect(index);
                // Strip: keep the tapped thumbnail fully on screen.
                if (!list) {
                  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                  e.currentTarget.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest", inline: "nearest" });
                }
              }}
              aria-pressed={selected}
              className={cn(
                "flex w-full rounded-2xl ring-inset transition",
                list ? "items-center gap-4 py-2.5 pr-5 pl-2.5 text-left md:h-full" : "flex-col items-center gap-1.5 p-1.5 text-center",
                selected ? R_PILL_ACTIVE_FILL_CLASS : "ring-1 ring-r-line hover:ring-r-pri/50",
                FOCUS
              )}
            >
              <ProtectedImage
                src={item.thumb}
                alt=""
                loading="lazy"
                className={cn(
                  "shrink-0 rounded-xl object-cover",
                  // List: the thumbnail grows with the row (square, up to 6rem on tablets, 8rem on lg).
                  list ? "aspect-square h-full max-h-24 min-h-16 w-auto lg:max-h-32" : "size-[4.5rem]"
                )}
              />
              <span className={cn("flex min-w-0 flex-col", list ? "flex-1 gap-1" : "items-center gap-0.5")}>
                <span className={cn("flex items-center gap-1.5 text-r-text", list ? "flex-wrap text-[1.0625rem]" : "text-xs")}>
                  <span className="whitespace-nowrap">{item.shortName}</span>
                  {item.badge && list ? <span className={cn(R_CHIP_PRI_CLASS, "h-5 px-2 text-[0.6875rem]")}>{item.badge}</span> : null}
                </span>
                {list ? <span className="hidden text-[0.8125rem] leading-relaxed text-r-text-3 lg:line-clamp-2">{item.summary}</span> : null}
              </span>
              <span className={cn("shrink-0 tabular-nums", list ? "text-right text-[1.0625rem] text-r-text" : "text-xs text-r-text-2")}>
                {list ? <span className="block text-xs text-r-text-3">{item.priceUnit}</span> : null}
                {piecePrices(item)} <span className="text-r-text-3">บาท</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** "250" or, for pieces sold on their own, every piece's price ("250 · 690"). */
function piecePrices(item: EventGoodsItem) {
  const prices = item.perPiece ? (item.includes ?? []).flatMap((part) => (part.price ? [part.price] : [])) : [];
  return prices.length ? prices.map(baht).join(" · ") : baht(item.price);
}

/** Goods zone: pick an item on the right (strip under the image on phones), see it on the left, buy on the shop. */
export function EventGoods({ goods, notes }: { goods: EventGoodsData; notes?: ReactNode }) {
  const [active, setActive] = useState(0);
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const item = goods.items[active] ?? goods.items[0];
  if (!item) return null;

  const lightboxItems: ImageLightboxItem[] = goods.items.map((goodsItem) => ({
    id: goodsItem.url,
    src: goodsItem.image,
    alt: goodsItem.name,
    caption: goodsItem.name,
    description: `${goodsItem.priceUnit} ${baht(goodsItem.price)} บาท`,
  }));

  return (
    <div className="space-y-5">
    {/* Both columns stretch to the same height (md+). On lg the zone is sized to the screen
        (image + list + buy button in one view); the image shrinks to fit. */}
    <div className="grid gap-6 md:grid-cols-2 lg:h-[clamp(36rem,calc(100svh_-_10rem),56rem)]">
      <div className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-white/[0.03] ring-1 ring-r-line ring-inset">
        <button
          type="button"
          onClick={() => setZoomIndex(active)}
          aria-label={`ขยายรูป ${item.name}`}
          className={cn("group relative block w-full cursor-zoom-in lg:min-h-0 lg:flex-1", FOCUS)}
        >
          <ProtectedImage
            src={item.image}
            alt={item.name}
            wrapClassName="block aspect-square bg-black/20 lg:aspect-auto lg:h-full"
            className="block h-full w-full object-cover lg:object-contain"
          />
          <span
            className="absolute right-3 bottom-3 flex size-9 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/20 transition group-hover:bg-black/70"
            aria-hidden
          >
            <ZoomIn className="size-4" />
          </span>
        </button>
        <div className="md:hidden">
          <GoodsPicker items={goods.items} active={active} onSelect={setActive} layout="strip" />
        </div>
        {/* Every item's details sit in the same grid cell; only the chosen one is visible.
            The card keeps the height of the longest item, so the zone never grows or shrinks. */}
        <div className="grid flex-1 px-5 pt-5 pb-6 sm:px-6 lg:flex-none lg:pt-4 lg:pb-5">
          {goods.items.map((goodsItem, index) => {
            const shown = index === active;
            return (
              <div
                key={goodsItem.name}
                aria-hidden={!shown}
                className={cn("col-start-1 row-start-1 flex flex-col gap-2", !shown && "invisible")}
              >
                {goodsItem.intro?.length ? (
                  // Tagline runs as one line (the shop splits it in two).
                  <p className="text-sm leading-relaxed text-r-text-2">{goodsItem.intro.join(" ")}</p>
                ) : null}
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-lg text-r-text">{goodsItem.name}</h3>
                  <p className="shrink-0 text-r-text">
                    <span className="text-sm text-r-text-2">{goodsItem.priceUnit}</span>{" "}
                    <span className="text-2xl font-semibold tabular-nums">{piecePrices(goodsItem)}</span>{" "}
                    <span className="text-[0.9375rem] text-r-text-2">บาท</span>
                  </p>
                </div>
                {goodsItem.details.map((line) => (
                  <p key={line} className="text-sm leading-relaxed text-r-text-2">
                    {line}
                  </p>
                ))}
                {goodsItem.perPiece && goodsItem.includes?.length ? (
                  // Pieces sold on their own: one card each, so a long name never squeezes the price.
                  <ul className="grid grid-cols-2 gap-2.5">
                    {goodsItem.includes.map((part) => (
                      <li key={part.name} className="flex flex-col gap-0.5 rounded-xl bg-white/[0.04] px-3.5 py-3 ring-1 ring-r-line">
                        <span className="text-[0.9375rem] leading-snug text-r-text">{part.name}</span>
                        {part.note ? <span className="text-xs text-r-text-3">{part.note}</span> : null}
                        {part.price ? (
                          <span className="mt-1 text-sm tabular-nums text-r-text-2">
                            <span className="text-lg font-semibold text-r-text">{baht(part.price)}</span> บาท
                          </span>
                        ) : null}
                        {part.url ? (
                          <Link
                            href={part.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`สั่งซื้อ ${goodsItem.shortName} ${part.name} ที่ ${goods.shop} (เปิดแท็บใหม่)`}
                            className={cn(R_CTA_PRIMARY_CLASS, "mt-3 h-10 px-4 text-sm")}
                          >
                            สั่งซื้อ
                            <ExternalLink className="size-3.5" aria-hidden />
                          </Link>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : goodsItem.includes?.length ? (
                  <ul className="space-y-1 text-sm text-r-text-2 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-1 lg:space-y-0">
                    {goodsItem.includes.map((part) => (
                      <li key={part.name} className="flex justify-between gap-4">
                        <span>{part.name}</span>
                        <span className="shrink-0 tabular-nums text-r-text-3">
                          {part.price ? `ชิ้นละ ${baht(part.price)} บาท` : "เฉพาะในเซต"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {goodsItem.footnotes?.map((line) => (
                  <p key={line} className="text-[0.8125rem] leading-relaxed text-r-text-3">
                    {line}
                  </p>
                ))}
                {goodsItem.perPiece && goodsItem.includes?.every((part) => part.url) ? null : (
                <div className="mt-auto flex flex-col pt-2">
                  <Link
                    href={goodsItem.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`สั่งซื้อ ${goodsItem.name} ที่ ${goods.shop} (เปิดแท็บใหม่)`}
                    className={R_CTA_PRIMARY_CLASS}
                  >
                    สั่งซื้อ {goodsItem.shortName}
                    <ExternalLink className="size-4" aria-hidden />
                  </Link>
                </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* The list takes the column's height so its bottom lines up with the card on the left. */}
      <div className="hidden min-h-0 min-w-0 md:block md:h-full">
        <GoodsPicker items={goods.items} active={active} onSelect={setActive} layout="list" />
      </div>
    </div>

    {notes}

      <ImageLightbox
        items={lightboxItems}
        activeIndex={zoomIndex}
        onActiveIndexChange={(index) => {
          setZoomIndex(index);
          // Stepping in the viewer also moves the picker, so closing lands on the same item.
          if (index !== null) setActive(index);
        }}
        useProtectedImage
      />
    </div>
  );
}
