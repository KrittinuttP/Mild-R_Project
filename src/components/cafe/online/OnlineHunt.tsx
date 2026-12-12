"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal, preload } from "react-dom";

import { LABEL, SERIF, TYPE } from "@/components/cafe/board/pieces";
import { GOLD_BUTTON, KeyholeSlot, WaxSeal } from "@/components/cafe/hunt/HuntFrame";
import { HuntCelebrate } from "@/components/cafe/hunt/HuntCelebrate";
import { HuntStampModal } from "@/components/cafe/hunt/HuntStampModal";
import { SceneViewer, type SceneMarker, type SeekSide } from "@/components/cafe/online/SceneViewer";
import { THAI_BREAK } from "@/components/common/ThaiPhrases";
import {
  markFound,
  onlineHunt,
  parseFound,
  readFoundRaw,
  readIntroSeen,
  resetFound,
  sceneById,
  setIntroSeen,
  subscribeFound,
  subscribeIntro,
  type OnlineEdge,
  type OnlineLink,
  type OnlineLinkIcon,
  type OnlineScene,
  type OnlineSpot,
} from "@/lib/cafe-online-hunt";
import { gsap, registerGsapPlugins, useGSAP } from "@/lib/gsap";
import { cn } from "@/lib/utils";

registerGsapPlugins();

const { spots, done } = onlineHunt;

/** Chibi Mild-R sticker on each clue mark (replaces the magnifier icon). */
const CLUE_STICKER = "/assets/cafe/online/clue-sticker.webp";
const CLUE_STICKER_2X = "/assets/cafe/online/clue-sticker@2x.webp";
/** Time on one scene before each hint step: the hidden Mild-R stickers move a little more at each. */
const HINT_STEPS_MS = [15_000, 30_000, 45_000];
const HINT_ANIMATION = ["", "motion-safe:animate-cafe-hint-1", "motion-safe:animate-cafe-hint-2", "motion-safe:animate-cafe-hint-3"];
const SPOT_IDS = spots.map((spot) => spot.id);
const FADE_MS = 280;
const TURNS = [-10, 7, -4, 11, -7];
const SCAN_MS = 1100;
/** Viewfinder of the scan overlay, and how much of the picture's width it shows. */
const FINDER = 220;
const FINDER_SHOWS = 0.3;

const pad = (n: number) => String(n).padStart(2, "0");

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The picture zoomed in on one clue, as in the QR scanner at the cafe. */
function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

/**
 * In full screen only the full-screen element (the viewer) is drawn, so the scan,
 * stamp and case-solved windows move into it there; otherwise they stay in place.
 */
function OverFullscreen({ children }: { children: ReactNode }) {
  const host = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenElement,
    () => null
  );
  return host ? createPortal(children, host) : children;
}

function ScanOverlay({ spot }: { spot: OnlineSpot }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scene = sceneById(spot.scene);
  const width = FINDER / FINDER_SHOWS;
  const height = (width * scene.height) / scene.width;
  const left = FINDER / 2 - (spot.x / 100) * width;
  const top = FINDER / 2 - (spot.y / 100) * height;

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo("[data-scan-finder]", { scale: 1.25, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.25, ease: "power2.out" });
        gsap.fromTo("[data-scan-line]", { top: "12%" }, { top: "88%", duration: 0.5, ease: "sine.inOut", repeat: -1, yoyo: true });
      });
      return () => media.revert();
    },
    { scope: rootRef }
  );

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[105] flex flex-col items-center justify-center gap-5 bg-cafe-deep/85 px-6"
      role="status"
      aria-live="polite"
    >
      <p className={LABEL}>Scanning Evidence</p>
      <div data-scan-finder className="relative" style={{ width: FINDER, height: FINDER }} aria-hidden>
        <div
          className="absolute inset-2.5 overflow-hidden bg-cafe-void bg-no-repeat"
          style={{
            backgroundImage: `url(${scene.src})`,
            backgroundSize: `${width}px ${height}px`,
            backgroundPosition: `${left - 10}px ${top - 10}px`,
          }}
        />
        {/* The Mild-R sticker the player tapped, scanned in the middle of the finder. */}
        <div className="absolute inset-2.5 flex items-center justify-center bg-cafe-void/45">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={CLUE_STICKER_2X}
            alt=""
            width={98}
            height={158}
            draggable={false}
            className="h-[158px] w-auto select-none [filter:drop-shadow(0_0_2px_rgba(255,255,255,0.95))_drop-shadow(0_0_14px_rgba(227,199,126,0.9))]"
          />
        </div>
        <span className="absolute top-0 left-0 size-8 border-t-4 border-l-4 border-cafe-gold-soft" />
        <span className="absolute top-0 right-0 size-8 border-t-4 border-r-4 border-cafe-gold-soft" />
        <span className="absolute bottom-0 left-0 size-8 border-b-4 border-l-4 border-cafe-gold-soft" />
        <span className="absolute right-0 bottom-0 size-8 border-r-4 border-b-4 border-cafe-gold-soft" />
        <span
          data-scan-line
          className="absolute inset-x-2.5 top-1/2 h-0.5 bg-cafe-gold-soft shadow-[0_0_14px_3px_rgba(227,199,126,0.7)]"
        />
      </div>
      <p className="text-base text-cafe-cream">กำลังสแกนมายด์…</p>
    </div>
  );
}

const LINK_ICON: Record<OnlineLinkIcon, string> = {
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  left: "M19 12H5M11 6l-6 6 6 6",
  right: "M5 12h14M13 6l6 6-6 6",
  door: "M6 21V4h10v17M4 21h16M13 12h.01",
  back: "M19 12H5M11 6l-6 6 6 6",
  look: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M20 20l-4-4",
};
const EDGE_ICON: Record<OnlineEdge, string> = {
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
};
/** Where each edge arrow sits in the frame: at the edges (the zoom tools are in the bar under the picture). */
const EDGE_PLACE: Record<OnlineEdge, string> = {
  left: "left-2 top-1/2 -translate-y-1/2 sm:left-3",
  right: "right-2 top-1/2 -translate-y-1/2 sm:right-3",
  up: "top-14 left-1/2 -translate-x-1/2 sm:top-3",
  down: "bottom-3 left-1/2 -translate-x-1/2",
};

/**
 * Sizes that follow the frame width (`cqw`, see SceneViewer): small on phones,
 * larger on wide screens. Tap height never drops under 44px.
 */
const SCALE_TEXT = "text-[length:clamp(13px,1.45cqw,16px)]";
const SCALE_ICON = "size-[clamp(16px,1.7cqw,19px)]";

/** Text buttons at the ends of the tool bar under the picture. */
const BAR_LINK =
  "inline-flex min-h-11 items-center text-[13px] font-semibold text-cafe-gold-soft underline underline-offset-4 hover:text-cafe-cream focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold sm:min-h-8";

/** Arrow at the frame edge (walk on): see-through glass pill, so it sits on the photo lightly. */
const EDGE_BUTTON =
  "flex min-h-11 items-center gap-1.5 rounded-full border border-cafe-gold-soft/70 bg-cafe-void/45 py-1.5 font-semibold whitespace-nowrap text-cafe-cream shadow-[0_4px_14px_rgba(0,0,0,0.35)] backdrop-blur-md transition hover:border-cafe-gold-soft hover:bg-cafe-void/70 hover:text-cafe-gold-soft focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold";

/**
 * Mark on a thing to look at closer: a small see-through gold disc with the gold magnifier picture
 * inside, no words, so it hides little of the photo. The button around it stays 44px so a finger still hits it.
 */
const LOOK_LENS = "/assets/cafe/online/look-lens.webp";
const LOOK_LENS_2X = "/assets/cafe/online/look-lens@2x.webp";
const LOOK_BUTTON =
  "group flex size-11 items-center justify-center rounded-full focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-cream";
const LOOK_DISC =
  "flex size-[clamp(30px,3.2cqw,36px)] items-center justify-center rounded-full border border-cafe-cream/70 bg-cafe-gold/45 shadow-[0_3px_10px_rgba(0,0,0,0.35),0_0_0_3px_rgba(227,199,126,0.18)] backdrop-blur-[3px] transition group-hover:scale-110 group-hover:bg-cafe-gold/75";

/** Arrow at a side of the frame: walk to the next part of the cafe. */
function EdgeLink({ link, onGo }: { link: OnlineLink & { edge: OnlineEdge }; onGo: () => void }) {
  const icon = (
    <svg viewBox="0 0 24 24" className={cn(SCALE_ICON, "shrink-0 fill-none stroke-current stroke-[2.4] [stroke-linecap:round] [stroke-linejoin:round]")} aria-hidden>
      <path d={EDGE_ICON[link.edge]} />
    </svg>
  );
  return (
    <button
      type="button"
      onClick={onGo}
      aria-label={link.label}
      className={cn(EDGE_BUTTON, SCALE_TEXT, "absolute max-w-[46%] px-3.5", EDGE_PLACE[link.edge])}
    >
      {link.edge === "right" ? null : icon}
      <span className="truncate">{link.label}</span>
      {link.edge === "right" ? icon : null}
    </button>
  );
}

/**
 * Pointer at the frame edge for a mark the cropped view leaves out (phones). `direct` = a way to
 * another scene: looks and works like an edge arrow. Otherwise (a thing to look at) it has a dashed
 * edge and slides the picture to the mark. `compact` (zoomed in) = just a small arrow, no words.
 */
function SeekLink({
  label,
  side,
  direct,
  compact,
  onGo,
}: {
  label: string;
  side: SeekSide;
  direct: boolean;
  compact: boolean;
  onGo: () => void;
}) {
  const icon = (
    <svg
      viewBox="0 0 24 24"
      className={cn(
        compact ? "size-4" : SCALE_ICON,
        "shrink-0 fill-none stroke-current stroke-[2.4] [stroke-linecap:round] [stroke-linejoin:round]"
      )}
      aria-hidden
    >
      <path d={EDGE_ICON[side]} />
    </svg>
  );
  if (compact) {
    // Zoomed in: just a small arrow at the edge. It says "slide this way" and does so when pressed.
    return (
      <button
        type="button"
        onClick={onGo}
        aria-label={`เลื่อนรูปไปที่ ${label}`}
        title={label}
        className="flex size-8 items-center justify-center rounded-full border border-cafe-gold-soft/70 bg-cafe-void/45 text-cafe-cream shadow-[0_3px_10px_rgba(0,0,0,0.35)] backdrop-blur-md transition hover:bg-cafe-void/70 hover:text-cafe-gold-soft focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold"
      >
        {icon}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onGo}
      aria-label={direct ? label : `เลื่อนรูปไปที่ ${label}`}
      className={cn(EDGE_BUTTON, SCALE_TEXT, "px-3", !direct && "border-dashed")}
    >
      {side === "right" ? null : icon}
      <span>{label}</span>
      {side === "right" ? icon : null}
    </button>
  );
}

/**
 * Mark on the picture. "look" (a board, the standee, a close-up) = a see-through gold disc with the magnifier, no words;
 * stairs and doors walk on, so they share the glass pill of the edge arrows.
 */
function LinkMark({ link, onGo }: { link: OnlineLink; onGo: () => void }) {
  const kind = link.icon ?? "door";
  const look = kind === "look";
  // Ways up / down / sideways use the same chevron as the arrows at the frame edge.
  const chevron = kind === "up" || kind === "down" || kind === "left" || kind === "right" ? kind : null;
  const icon = (
    <svg
      viewBox="0 0 24 24"
      className={cn(
        SCALE_ICON,
        "shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round]",
        chevron ? "stroke-[2.4]" : "stroke-2"
      )}
      aria-hidden
    >
      <path d={chevron ? EDGE_ICON[chevron] : LINK_ICON[kind]} />
    </svg>
  );
  if (look) {
    return (
      <button type="button" onClick={onGo} aria-label={link.label} title={link.label} className={LOOK_BUTTON}>
        <span className={LOOK_DISC}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={LOOK_LENS}
            srcSet={`${LOOK_LENS} 1x, ${LOOK_LENS_2X} 2x`}
            alt=""
            aria-hidden
            width={24}
            height={24}
            draggable={false}
            className="size-[72%] translate-x-[4%] translate-y-[4%] select-none"
          />
        </span>
      </button>
    );
  }
  return (
    <button type="button" onClick={onGo} className={cn(EDGE_BUTTON, SCALE_TEXT, "px-3.5")}>
      {chevron === "right" ? null : icon}
      {link.label}
      {chevron === "right" ? icon : null}
    </button>
  );
}

/** How to play: over the picture on the first visit; "วิธีเล่น" opens it again. */
function HowToPlay({ onStart }: { onStart: () => void }) {
  const steps = [
    {
      icon: (
        <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]" aria-hidden>
          <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V13M17 9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.8-2.4L4.3 14.2a1.6 1.6 0 0 1 2.4-2.1L8 13.5" />
        </svg>
      ),
      text: "ลากรูปดูรอบ ๆ ซูมได้ที่แถบด้านล่าง",
    },
    {
      icon: (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={CLUE_STICKER} alt="" aria-hidden width={22} height={36} className="h-9 w-auto" />
        </>
      ),
      text: "ตามหามายด์ที่ซ่อนอยู่ กดที่มายด์เพื่อสแกน",
    },
    {
      icon: (
        <span className={cn(EDGE_BUTTON, "min-h-0 px-2 py-0.5 text-xs")} aria-hidden>
          ‹ ห้อง
        </span>
      ),
      text: "กดปุ่มที่ขอบรูปหรือบันได เพื่อเดินไปห้องอื่น",
    },
  ];
  return (
    <div
      className="absolute inset-0 z-20 flex cursor-default items-center justify-center overflow-y-auto bg-cafe-void/70 p-3 backdrop-blur-[2px]"
      // Taps on the card must not drag the picture behind it.
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby="online-how-title"
        className="w-full max-w-[400px] bg-cafe-deep/95 px-5 py-4 text-cafe-cream ring-1 ring-cafe-gold/50 shadow-[0_20px_40px_rgba(0,0,0,0.5)]"
      >
        <p className={cn(LABEL, "text-[10.5px] sm:text-[10.5px]")}>How to play</p>
        <h2 id="online-how-title" className="mt-0.5 text-lg font-bold">
          วิธีเล่น
        </h2>
        <ol className="mt-3 flex flex-col gap-2.5">
          {steps.map((step, index) => (
            <li key={index} className="flex items-center gap-3 text-sm leading-[1.5]">
              <span className={cn(TYPE, "w-4 shrink-0 text-base font-bold text-cafe-gold-soft")}>{index + 1}</span>
              <span className="flex w-14 shrink-0 justify-center text-cafe-gold-soft">{step.icon}</span>
              <span>{step.text}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 border-t border-cafe-gold/30 pt-2.5 text-sm text-cafe-gold-soft">
          เจอมายด์ครบทั้ง 5 ไขคดีสำเร็จ
        </p>
        <button type="button" onClick={onStart} className={cn(GOLD_BUTTON, "mt-3 min-h-11 text-base font-bold")}>
          เริ่มสืบ
        </button>
      </div>
    </div>
  );
}

/**
 * Online case file: one scene picture with 5 clues. Tap a clue → short scan →
 * the cafe's stamp window; all 5 → the "case solved" screen with a link to the main website.
 */
export function OnlineHunt({ enterHref }: { enterHref: string }) {
  // Fetch the sticker with the page, so it is ready when the first photo fades in.
  preload(CLUE_STICKER, { as: "image" });
  const [sceneId, setSceneId] = useState(onlineHunt.start);
  const [fading, setFading] = useState(false);
  const scene: OnlineScene = sceneById(sceneId);
  const raw = useSyncExternalStore<string | null>(subscribeFound, readFoundRaw, () => null);
  const loading = raw === null;
  const found = loading ? [] : parseFound(raw);
  const complete = found.length === spots.length;
  // Server and first paint: treat as seen, so the card never flashes for returning players.
  const introSeen = useSyncExternalStore(subscribeIntro, readIntroSeen, () => true);

  const [scanning, setScanning] = useState<OnlineSpot | null>(null);
  const [stamped, setStamped] = useState<OnlineSpot | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const viewerRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // 15s / 30s / 45s on the same scene → its hidden stickers tilt, then hop, then hop and wave.
  // Changing scene starts the count again.
  const [hintAt, setHintAt] = useState({ scene: "", level: 0 });
  const hintLevel = hintAt.scene === sceneId ? hintAt.level : 0;
  useEffect(() => {
    const ids = HINT_STEPS_MS.map((ms, index) =>
      window.setTimeout(() => setHintAt({ scene: sceneId, level: index + 1 }), ms)
    );
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [sceneId]);

  const inspect = (spot: OnlineSpot) => {
    if (scanning || stamped || found.includes(spot.id)) return;
    setScanning(spot);
    timer.current = window.setTimeout(
      () => {
        markFound(spot.id);
        setScanning(null);
        setStamped(spot);
      },
      prefersReducedMotion() ? 250 : SCAN_MS
    );
  };

  const closeStamp = () => setStamped(null);
  const celebrateCopy = {
    message: (
      <>
        {done.message[0]}
        <br />
        {done.message[1]}
      </>
    ),
    primaryLabel: done.enter,
    primaryHref: enterHref,
    primaryNewTab: true,
    bookLabel: done.again,
  };
  /** The "case solved" screen again, from the panel under the photo. */
  const [showSolved, setShowSolved] = useState(false);

  const go = (to: string) => {
    if (fading) return;
    setFading(true);
    timer.current = window.setTimeout(
      () => {
        setSceneId(to);
        setFading(false);
      },
      prefersReducedMotion() ? 0 : FADE_MS
    );
  };

  const sceneSpots = spots.filter((spot) => spot.scene === scene.id);
  const markers: SceneMarker[] = loading
    ? []
    : [
        ...sceneSpots.map((spot) => {
          const got = found.includes(spot.id);
          return {
            key: spot.id,
            x: spot.x,
            y: spot.y,
            anchor: spot.stand ? ("bottom" as const) : undefined,
            node: got ? (
              // Found: the same sticker, greyed out like a disabled button.
              <span className="flex items-center justify-center p-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CLUE_STICKER}
                  srcSet={`${CLUE_STICKER} 1x, ${CLUE_STICKER_2X} 2x`}
                  alt=""
                  aria-hidden
                  width={42}
                  height={68}
                  draggable={false}
                  className="h-[calc(var(--pic-w)*0.062)] w-auto select-none [filter:grayscale(1)_brightness(0.6)_drop-shadow(0_1px_4px_rgba(0,0,0,0.5))]"
                />
                <span className="sr-only">เจอมายด์ตรงนี้แล้ว</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => inspect(spot)}
                aria-label="มายด์ซ่อนอยู่ตรงนี้ กดเพื่อสแกน"
                className="group relative flex min-h-11 min-w-11 items-center justify-center rounded-lg p-0.5 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-cream"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CLUE_STICKER}
                  srcSet={`${CLUE_STICKER} 1x, ${CLUE_STICKER_2X} 2x`}
                  alt=""
                  aria-hidden
                  width={42}
                  height={68}
                  draggable={false}
                  className={cn(
                    "h-[calc(var(--pic-w)*0.062)] w-auto select-none [filter:drop-shadow(0_0_1.5px_rgba(255,255,255,0.85))_drop-shadow(0_0_6px_rgba(227,199,126,0.55))_drop-shadow(0_2px_5px_rgba(0,0,0,0.5))] transition group-hover:scale-110",
                    HINT_ANIMATION[hintLevel]
                  )}
                />
              </button>
            ),
          };
        }),
        ...scene.links.flatMap((link) =>
          link.edge || link.x === undefined || link.y === undefined
            ? []
            : [
                {
                  key: `link-${link.to}`,
                  x: link.x,
                  y: link.y,
                  // A look disc sits right on its thing; a worded button near an edge opens into the picture.
                  align:
                    link.icon === "look"
                      ? ("center" as const)
                      : link.x < 30
                        ? ("start" as const)
                        : link.x > 70
                          ? ("end" as const)
                          : ("center" as const),
                  ui: true,
                  seek: link.label,
                  // Out of view on a phone: a way to another scene walks straight there; a thing to look at slides into view.
                  seekGo: link.icon === "look" ? undefined : () => go(link.to),
                  node: <LinkMark link={link} onGo={() => go(link.to)} />,
                },
              ]
        ),
        // Cut-outs of the photo over a hidden sticker (drawn last, so the sticker peeks from behind them).
        ...sceneSpots.flatMap((spot) =>
          spot.cover
            ? [
                {
                  key: `cover-${spot.id}`,
                  x: spot.cover.x,
                  y: spot.cover.y,
                  align: "start" as const,
                  anchor: "top" as const,
                  passThrough: true,
                  node: (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={spot.cover.src}
                      alt=""
                      aria-hidden
                      draggable={false}
                      className="pointer-events-none block h-auto max-w-none select-none"
                      style={{ width: `calc(var(--pic-w) * ${spot.cover.w / 100})` }}
                    />
                  ),
                },
              ]
            : []
        ),
      ];

  return (
    // 640px+: the width also follows the window height, so the whole picture and its tool bar fit on short laptop screens.
    <div className="mx-auto w-full max-w-[1120px] sm:max-w-[min(1120px,max(640px,calc((100svh_-_310px)_*_16_/_9)))]">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 sm:flex-nowrap">
        <div className="min-w-0 max-w-[640px]">
          <p className={LABEL}>{onlineHunt.eyebrow}</p>
          <h1 className="mt-1.5 text-[26px] leading-[1.3] font-bold text-cafe-cream sm:text-[32px]">
            {onlineHunt.title}
          </h1>
          {/* Phones: left out so the picture starts higher; the how-to-play card says the same. */}
          <p className="mt-1.5 hidden text-[15px] leading-[1.65] text-cafe-text sm:block">
            {/* Each piece between `|` stays whole ("ทั้ง 5" must not split at its space). */}
            {onlineHunt.lead.split(THAI_BREAK).map((piece, index) => (
              <span key={index} className="inline-block max-w-full whitespace-pre-wrap">
                {piece}
              </span>
            ))}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3" aria-label={`เจอมายด์แล้ว ${found.length} จาก ${spots.length}`}>
          <ul className="flex items-center gap-2" aria-hidden>
            {/* Seals fill from the left in the order found: the first Mild-R found is 01. */}
            {spots.map((spot, index) => (
              <li key={spot.id} className="size-8 sm:size-9">
                {index < found.length ? (
                  <WaxSeal label={pad(index + 1)} top="" turn={TURNS[index]} className="size-full" />
                ) : (
                  <KeyholeSlot className="size-full" />
                )}
              </li>
            ))}
          </ul>
          <span className={cn(TYPE, "text-lg font-bold text-cafe-gold-soft")} aria-hidden>
            {found.length} / {spots.length}
          </span>
        </div>
      </div>

      <div ref={viewerRef}>
        <SceneViewer
          sceneKey={scene.id}
          src={scene.src}
          width={scene.width}
          height={scene.height}
          alt={scene.alt}
          focus={scene.focus}
          markers={markers}
          fading={fading}
          controls={scene.links.map((link) =>
            link.edge ? (
              <EdgeLink key={`edge-${link.to}`} link={{ ...link, edge: link.edge }} onGo={() => go(link.to)} />
            ) : null
          )}
          overlay={
            introSeen ? null : (
              <HowToPlay
                onStart={() => {
                  setIntroSeen(true);
                  // Bring the whole picture on screen: on phones it starts half below the fold.
                  viewerRef.current?.scrollIntoView({
                    block: "center",
                    behavior: prefersReducedMotion() ? "auto" : "smooth",
                  });
                }}
              />
            )
          }
          seekButton={(pointer) => <SeekLink {...pointer} />}
          barStart={
            <button type="button" onClick={() => setIntroSeen(false)} className={BAR_LINK}>
              วิธีเล่น
            </button>
          }
          barEnd={
            found.length ? (
              <button
                type="button"
                onClick={() => {
                  if (!confirmReset) return setConfirmReset(true);
                  resetFound();
                  setConfirmReset(false);
                }}
                onBlur={() => setConfirmReset(false)}
                className={BAR_LINK}
              >
                {confirmReset ? "กดอีกครั้งเพื่อเริ่มใหม่" : "เริ่มเล่นใหม่"}
              </button>
            ) : null
          }
          badge={
            <span className="flex items-baseline gap-2 bg-cafe-deep/85 px-3 py-1.5 whitespace-nowrap ring-1 ring-cafe-gold/40">
              <span className="text-[15px] leading-tight font-bold text-cafe-cream">{scene.name}</span>
              <span className="text-[13px] text-cafe-gold-soft">· {scene.place}</span>
            </span>
          }
          className="-mx-5 mt-5 h-[min(62svh,500px)] shadow-[0_0_0_1px_rgba(201,161,74,0.35),0_26px_50px_rgba(0,0,0,0.55)] sm:mx-0 sm:aspect-video sm:h-auto"
        />
      </div>

      {complete ? (
        <div className="mt-6 flex flex-col items-center gap-3 border-y border-cafe-gold/30 bg-cafe-deep/70 px-5 py-6 text-center">
          <p className={cn(SERIF, "text-lg font-bold tracking-[0.14em] text-cafe-gold-soft")}>CASE SOLVED</p>
          <p className="text-[15px] leading-[1.7] text-cafe-text">{done.solvedNote}</p>
          <button
            type="button"
            onClick={() => setShowSolved(true)}
            className={cn(GOLD_BUTTON, "min-h-14 max-w-sm text-lg font-bold")}
          >
            {done.solvedButton}
          </button>
        </div>
      ) : null}

      <p className="mt-2 text-center text-xs text-cafe-muted">ความคืบหน้าเก็บไว้ในเบราว์เซอร์นี้</p>

      <OverFullscreen>
      {scanning ? <ScanOverlay spot={scanning} /> : null}
      {stamped ? (
        <HuntStampModal
          item={{ id: stamped.id, name: stamped.name, place: "", hint: "" }}
          // Numbered by the order found, not by the spot: the first one found reads "01 / 05".
          index={Math.max(0, found.indexOf(stamped.id))}
          stampedIds={found}
          itemIds={[...found, ...SPOT_IDS.filter((id) => !found.includes(id))]}
          primaryLabel="หามายด์ต่อ"
          unit=""
          scanIcon={false}
          bookLabel={null}
          savedText="ประทับตราลงแฟ้มเรียบร้อย"
          title="เจอมายด์แล้ว!"
          onPrimary={closeStamp}
          onBook={closeStamp}
          celebrate={celebrateCopy}
        />
      ) : null}
      {showSolved && !stamped ? (
        <HuntCelebrate
          total={SPOT_IDS.length}
          onPrimary={() => setShowSolved(false)}
          onBook={() => setShowSolved(false)}
          {...celebrateCopy}
        />
      ) : null}
      </OverFullscreen>
    </div>
  );
}
