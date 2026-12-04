"use client";

import { Fragment, useRef, useState, type ReactNode } from "react";

import { CafeActivities } from "@/components/cafe/board/CafeActivities";
import { CafeCaseTapes, CafeNoticeBoard } from "@/components/cafe/board/CafeFeeds";
import { CafeKeyholeRule, CafeZoneBreak } from "@/components/cafe/board/CafeDividers";
import {
  CafeClosingBlock,
  CafeGoodsBlock,
  CafeVenueBlock,
} from "@/components/cafe/board/CafeLower";
import { CafeMenuSection } from "@/components/cafe/board/CafeMenuSection";
import { CafeSealedFiles } from "@/components/cafe/board/CafeSealedFiles";
import { CafeOverview } from "@/components/cafe/board/CafeOverview";
import { SERIF } from "@/components/cafe/board/pieces";
import { useBoardMotion } from "@/components/cafe/board/useBoardMotion";
import {
  ImageLightbox,
  type ImageLightboxItem,
} from "@/components/media/ImageLightbox";
import { useNow } from "@/hooks/useNow";
import type { CafeCaseFileCover } from "@/lib/cafe-case-file";
import type { CafeFeeds } from "@/lib/cafe-feeds";
import {
  cafeHasSealedFiles,
  defaultCafeVisibility,
  preorderDaysLeft,
  preorderIsListed,
  type CafeSectionVisibilityMap,
} from "@/lib/cafe-visibility";
import { cn } from "@/lib/utils";
import type { CafePage } from "@/types/vtuber";

type CafePromoProps = {
  cafe: CafePage;
  visibility?: CafeSectionVisibilityMap;
  /** Not shown: the Story block was taken off the board (3 Dec 2026). Callers still pass it. */
  caseCover?: CafeCaseFileCover | null;
  /** X posts and YouTube clips (not hidden). A section with none hides itself. */
  feeds?: CafeFeeds;
};

type LightboxState = {
  items: ImageLightboxItem[];
  index: number;
  group?: string;
};

function PreorderTape({ cafe }: { cafe: CafePage }) {
  const preorder = cafe.preorder;
  const now = useNow(1000, Boolean(preorder?.startsAt || preorder?.endsAt));
  if (!preorder?.label) return null;
  if (now !== null && !preorderIsListed(preorder, now)) return null;

  // Blank until the client clock is known, so server and client markup match.
  const daysLeft = now === null ? null : preorderDaysLeft(preorder, now);
  const left =
    daysLeft === null ? "" : daysLeft === 0 ? "วันสุดท้าย ◆ " : `เหลือเวลาจองอีก ${daysLeft} วัน ◆ `;
  const text = `PRE-ORDER ◆ เปิดจองเสบียงล่วงหน้า ◆ ${preorder.label} ◆ ${left}เซต A · เซต B · เซต C ◆`;
  const line = `${text} ${text}`;

  return (
    <div className="relative mt-16 overflow-x-clip">
      <a
        href="#sets"
        aria-label={text}
        data-motion="hero-tape"
        data-hero-intro
        className="-mx-6 block origin-center -rotate-[1.2deg] border-y-2 border-cafe-gold-soft bg-cafe-gold py-3 text-cafe-ink shadow-[0_0_0_4px_var(--color-cafe-ground),0_0_0_5px_rgba(201,161,74,0.5)] hover:[&_.animate-cafe-tape]:[animation-play-state:paused]"
      >
        <span
          className={cn(
            SERIF,
            "animate-cafe-tape flex w-max gap-8 text-sm font-bold tracking-[0.18em] uppercase"
          )}
        >
          <span>{line}</span>
          <span aria-hidden>{line}</span>
        </span>
      </a>
    </div>
  );
}

export function CafePromo({ cafe, visibility, feeds }: CafePromoProps) {
  const show = visibility ?? defaultCafeVisibility();
  const rootRef = useRef<HTMLDivElement>(null);
  useBoardMotion(rootRef);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const location = cafe.dispatch.location;
  const venuePlate: ImageLightboxItem[] = location.image
    ? [
        {
          id: "location",
          src: location.image,
          alt: location.imageAlt ?? location.label,
          caption: `Venue · ${location.label}`,
        },
      ]
    : [];

  const open = (items: ImageLightboxItem[], index: number, group?: string) => {
    setLightbox({ items, index, group });
  };

  return (
    <div
      ref={rootRef}
      data-hero-root
      className="relative overflow-x-clip pb-8 font-[family-name:var(--font-cafe-thai)] text-cafe-text"
      style={{
        // GB01 ground: bottle green, lifted to the glow behind the hero.
        backgroundColor: "var(--color-cafe-ground)",
        backgroundImage:
          "radial-gradient(ellipse 120% 900px at 50% 380px, var(--color-cafe-glow) 0%, var(--color-cafe-ground) 72%)",
        backgroundRepeat: "no-repeat",
      }}
    >
      {/* Soft gold light over the banner: flickers on with the opening timeline, then drifts. */}
      <div
        className="pointer-events-none absolute top-[-300px] left-1/2 size-[1300px] -translate-x-1/2"
        aria-hidden
      >
        <div
          data-motion="lamp"
          data-hero-intro
          className="animate-cafe-lamp size-full rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(227,199,126,0.1) 0, rgba(227,199,126,0.035) 40%, transparent 66%)",
          }}
        />
      </div>
      <CafeOverview
        cafe={cafe}
        showDispatch={show.dispatch}
        // Same rule as the sets block in CafeMenuSection: menu on and at least one set.
        showSets={show.signatureMenu && (cafe.promoSets?.items.length ?? 0) > 0}
        onOpenVenue={() => open(venuePlate, 0, "Venue")}
      />
      <PreorderTape cafe={cafe} />
      {/* A section switched off in /cafe/settings is left out here and only
          counted in the Sealed Files stack above the closing note. Sections
          are listed in page order, each with the condition it renders under,
          so the dividers between them only appear between sections that are
          really on the page. */}
      {(() => {
        const highlights: { key: string; node: ReactNode }[] = [];
        const extras: { key: string; label: string; node: ReactNode }[] = [];
        if (show.signatureMenu) {
          highlights.push({
            key: "menu",
            node: <CafeMenuSection cafe={cafe} show showDispatch={show.dispatch} showGifts={show.goods} onOpen={open} />,
          });
        }
        if ((show.daySchedule || show.operations) && (cafe.daySchedule || (cafe.operations?.groups.length ?? 0) > 0)) {
          highlights.push({
            key: "activities",
            node: (
              <CafeActivities
                cafe={cafe}
                showSchedule={show.daySchedule}
                showMissions={show.operations}
                onOpen={open}
              />
            ),
          });
        }
        if (show.goods && cafe.goods) {
          highlights.push({ key: "goods", node: <CafeGoodsBlock cafe={cafe} show onOpen={open} /> });
        }
        // Extras after the event's highlights: the house menu (a slim strip), then the news feed.
        if (show.venueMenu && cafe.venueMenu) {
          extras.push({ key: "venue", label: "เมนูร้าน", node: <CafeVenueBlock cafe={cafe} show onOpen={open} /> });
        }
        if (show.notices && (feeds?.notices.length ?? 0) > 0) {
          extras.push({ key: "notices", label: "ประกาศ", node: <CafeNoticeBoard notices={feeds?.notices ?? []} /> });
        }
        if (show.tapes && (feeds?.tapes.length ?? 0) > 0) {
          extras.push({ key: "tapes", label: "คลิป", node: <CafeCaseTapes tapes={feeds?.tapes ?? []} /> });
        }
        const sealed = cafeHasSealedFiles(show);
        const ending = sealed || show.closing;
        return (
          <>
            {highlights.map((part) => (
              <Fragment key={part.key}>
                <CafeKeyholeRule />
                {part.node}
              </Fragment>
            ))}
            {extras.length > 0 ? <CafeZoneBreak items={extras.map((part) => part.label)} /> : null}
            {extras.map((part, index) => (
              <Fragment key={part.key}>
                {index > 0 ? <CafeKeyholeRule /> : null}
                {part.node}
              </Fragment>
            ))}
            {ending ? <CafeKeyholeRule /> : null}
            {sealed ? <CafeSealedFiles /> : null}
            {show.closing ? <CafeClosingBlock cafe={cafe} /> : null}
          </>
        );
      })()}
      <ImageLightbox
        tone="cafe"
        useProtectedImage
        items={lightbox?.items ?? []}
        activeIndex={lightbox?.index ?? null}
        subtitle={lightbox?.group}
        counterLabel={lightbox?.group}
        onActiveIndexChange={(index) => {
          if (index === null || !lightbox) {
            setLightbox(null);
            return;
          }
          setLightbox({ ...lightbox, index });
        }}
      />
    </div>
  );
}
