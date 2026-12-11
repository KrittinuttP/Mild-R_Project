"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { LABEL, SERIF, TYPE } from "@/components/cafe/board/pieces";
import { GOLD_BUTTON, KeyholeSlot, WaxSeal } from "@/components/cafe/hunt/HuntFrame";
import { HuntStampModal } from "@/components/cafe/hunt/HuntStampModal";
import { THAI_BREAK } from "@/components/common/ThaiPhrases";
import {
  markFound,
  onlineHunt,
  parseFound,
  readFoundRaw,
  resetFound,
  subscribeFound,
  type OnlineSpot,
} from "@/lib/cafe-online-hunt";
import { gsap, registerGsapPlugins, useGSAP } from "@/lib/gsap";
import { cn } from "@/lib/utils";

registerGsapPlugins();

const { scene, spots, done } = onlineHunt;
const SPOT_IDS = spots.map((spot) => spot.id);
const RATIO = scene.width / scene.height;
/** Below 640px the scene keeps this height and scrolls sideways, so the clues stay big enough to tap. */
const PHONE_HEIGHT = 400;
const TURNS = [-10, 7, -4, 11, -7];
const SCAN_MS = 1100;
/** Viewfinder of the scan overlay, and how far it zooms into the scene. */
const FINDER = 220;
const ZOOM = 2.6;

const pad = (n: number) => String(n).padStart(2, "0");

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The picture zoomed in on one clue, as in the QR scanner at the cafe. */
function ScanOverlay({ spot }: { spot: OnlineSpot }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const width = FINDER * ZOOM;
  const height = width / RATIO;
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
        <span className="absolute top-0 left-0 size-8 border-t-4 border-l-4 border-cafe-gold-soft" />
        <span className="absolute top-0 right-0 size-8 border-t-4 border-r-4 border-cafe-gold-soft" />
        <span className="absolute bottom-0 left-0 size-8 border-b-4 border-l-4 border-cafe-gold-soft" />
        <span className="absolute right-0 bottom-0 size-8 border-r-4 border-b-4 border-cafe-gold-soft" />
        <span
          data-scan-line
          className="absolute inset-x-2.5 top-1/2 h-0.5 bg-cafe-gold-soft shadow-[0_0_14px_3px_rgba(227,199,126,0.7)]"
        />
      </div>
      <p className="text-base text-cafe-cream">กำลังสแกนหลักฐาน…</p>
    </div>
  );
}

/**
 * Online case file: one scene picture with 5 clues. Tap a clue → short scan →
 * the cafe's stamp window; all 5 → the "case solved" screen with a link to the main website.
 */
export function OnlineHunt({ enterHref }: { enterHref: string }) {
  const raw = useSyncExternalStore<string | null>(subscribeFound, readFoundRaw, () => null);
  const loading = raw === null;
  const found = loading ? [] : parseFound(raw);
  const complete = found.length === spots.length;

  const [scanning, setScanning] = useState<OnlineSpot | null>(null);
  const [stamped, setStamped] = useState<OnlineSpot | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Phone: the scene is wider than the screen. Start in the middle; the mini map follows the scroll.
  const stripRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 1 });
  const measure = () => {
    const el = stripRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return setView({ left: 0, width: 1 });
    setView({ left: el.scrollLeft / el.scrollWidth, width: el.clientWidth / el.scrollWidth });
  };
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
    };
  }, []);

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

  return (
    <div className="mx-auto w-full max-w-[1120px]">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-[640px]">
          <p className={LABEL}>{onlineHunt.eyebrow}</p>
          <h1 className="mt-1.5 text-[26px] leading-[1.3] font-bold text-cafe-cream sm:text-[32px]">
            {onlineHunt.title}
          </h1>
          <p className="mt-1.5 text-[15px] leading-[1.65] text-cafe-text">
            {/* Each piece between `|` stays whole ("ครบ 5 จุด" must not split at its spaces). */}
            {onlineHunt.lead.split(THAI_BREAK).map((piece, index) => (
              <span key={index} className="inline-block max-w-full whitespace-pre-wrap">
                {piece}
              </span>
            ))}
          </p>
        </div>
        <div className="flex items-center gap-3" aria-label={`เก็บแล้ว ${found.length} จาก ${spots.length} จุด`}>
          <ul className="flex items-center gap-2" aria-hidden>
            {spots.map((spot, index) => (
              <li key={spot.id} className="size-8 sm:size-9">
                {found.includes(spot.id) ? (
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

      {/* The scene. Phone: fixed height, scrolls sideways. Wider: the whole picture. */}
      <div
        ref={stripRef}
        onScroll={measure}
        className="-mx-5 mt-5 overflow-x-auto overscroll-x-contain sm:mx-0 sm:overflow-visible"
      >
        <div
          className="relative h-[var(--phone-h)] w-[var(--phone-w)] shadow-[0_0_0_1px_rgba(201,161,74,0.35),0_26px_50px_rgba(0,0,0,0.55)] sm:h-auto sm:w-full sm:rounded-[4px]"
          style={
            {
              aspectRatio: `${scene.width} / ${scene.height}`,
              "--phone-h": `${PHONE_HEIGHT}px`,
              "--phone-w": `${Math.round(PHONE_HEIGHT * RATIO)}px`,
            } as React.CSSProperties
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={scene.src}
            alt={scene.alt}
            width={scene.width}
            height={scene.height}
            draggable={false}
            className="absolute inset-0 size-full object-cover select-none sm:rounded-[4px]"
          />
          {loading
            ? null
            : spots.map((spot, index) => {
                const got = found.includes(spot.id);
                const place = { left: `${spot.x}%`, top: `${spot.y}%` };
                return got ? (
                  <span
                    key={spot.id}
                    className="absolute size-10 -translate-x-1/2 -translate-y-1/2 sm:size-11"
                    style={place}
                  >
                    <WaxSeal label={pad(index + 1)} top="" turn={TURNS[index]} className="size-full" />
                    <span className="sr-only">{`หลักฐานชิ้นที่ ${index + 1}: ${spot.name} (เก็บแล้ว)`}</span>
                  </span>
                ) : (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => inspect(spot)}
                    aria-label={`ตรวจจุดที่น่าสงสัย ${index + 1}`}
                    className="group absolute flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-cream"
                    style={place}
                  >
                    <span
                      className="absolute inset-0 rounded-full bg-cafe-gold-soft/25 motion-safe:animate-ping"
                      aria-hidden
                    />
                    <span
                      className="relative flex size-12 items-center justify-center rounded-full bg-cafe-void/35 shadow-[0_0_0_2px_var(--color-cafe-gold-soft),0_0_0_8px_rgba(227,199,126,0.2),0_0_22px_6px_rgba(227,199,126,0.35)] transition group-hover:scale-110"
                      aria-hidden
                    >
                      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-cafe-gold-soft stroke-[2.2] [stroke-linecap:round]">
                        <circle cx="10.5" cy="10.5" r="6" />
                        <path d="M15 15 L20 20" />
                      </svg>
                    </span>
                  </button>
                );
              })}
        </div>
      </div>

      {/* Phone only: where in the scene the screen is looking. */}
      <div className="mt-3 flex items-center gap-3 sm:hidden" aria-hidden>
        <span
          className="relative h-[90px] w-40 shrink-0 bg-cover bg-center opacity-85"
          style={{ backgroundImage: `url(${scene.src})` }}
        >
          <span
            className="absolute inset-y-0 shadow-[0_0_0_2px_var(--color-cafe-gold-soft),0_0_0_999px_rgba(4,10,8,0.45)]"
            style={{ left: `${view.left * 100}%`, width: `${view.width * 100}%` }}
          />
        </span>
        <span className="text-[13px] leading-[1.6] text-cafe-muted">
          ปัดซ้าย–ขวาเพื่อดูทั้งฉาก
          <br />
          หรือหมุนจอเป็นแนวนอน
        </span>
      </div>

      <ul className="mt-4 grid gap-2.5 sm:grid-cols-5">
        {spots.map((spot, index) => {
          const got = found.includes(spot.id);
          return (
            <li
              key={spot.id}
              className={cn(
                "flex min-w-0 items-center gap-3 border-t-2 bg-cafe-deep/60 px-3.5 py-3",
                got ? "border-cafe-gold" : "border-cafe-gold/25"
              )}
            >
              <span className="size-11 shrink-0">
                {got ? (
                  <WaxSeal label={pad(index + 1)} top="" turn={TURNS[index]} className="size-full" />
                ) : (
                  <KeyholeSlot className="size-full" />
                )}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className={cn("truncate text-[15px]", got ? "font-bold text-cafe-cream" : "text-cafe-muted")}>
                  {got ? spot.name : `ชิ้นที่ ${index + 1}`}
                </span>
                <span className="text-xs text-cafe-muted">{got ? "เก็บแล้ว" : "ยังไม่พบ"}</span>
              </span>
            </li>
          );
        })}
      </ul>

      {complete ? (
        <div className="mt-6 flex flex-col items-center gap-3 border-y border-cafe-gold/30 bg-cafe-deep/70 px-5 py-6 text-center">
          <p className={cn(SERIF, "text-lg font-bold tracking-[0.14em] text-cafe-gold-soft")}>CASE SOLVED</p>
          <p className="text-[15px] leading-[1.7] text-cafe-text">{done.message[1]}</p>
          <a
            href={enterHref}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(GOLD_BUTTON, "min-h-14 max-w-sm text-lg font-bold")}
          >
            {done.enter}
          </a>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[13px] text-cafe-muted">
        <span>ความคืบหน้าเก็บไว้ในเบราว์เซอร์นี้</span>
        {found.length ? (
          <button
            type="button"
            onClick={() => {
              if (!confirmReset) return setConfirmReset(true);
              resetFound();
              setConfirmReset(false);
            }}
            onBlur={() => setConfirmReset(false)}
            className="inline-flex min-h-11 items-center font-semibold text-cafe-gold-soft underline underline-offset-4 hover:text-cafe-cream focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold"
          >
            {confirmReset ? "กดอีกครั้งเพื่อเริ่มใหม่" : "เริ่มเล่นใหม่"}
          </button>
        ) : null}
      </div>

      {scanning ? <ScanOverlay spot={scanning} /> : null}
      {stamped ? (
        <HuntStampModal
          item={{ id: stamped.id, name: stamped.name, place: "", hint: "" }}
          index={spots.indexOf(stamped)}
          stampedIds={found}
          itemIds={SPOT_IDS}
          primaryLabel="หาจุดต่อไป"
          scanIcon={false}
          bookLabel={null}
          savedText="ประทับตราลงแฟ้มเรียบร้อย"
          onPrimary={closeStamp}
          onBook={closeStamp}
          celebrate={{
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
          }}
        />
      ) : null}
    </div>
  );
}
