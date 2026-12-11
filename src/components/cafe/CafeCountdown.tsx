"use client";

import { useEffect, useRef, useState } from "react";

import { useNow } from "@/hooks/useNow";
import { gsap, registerGsapPlugins } from "@/lib/gsap";
import { cn } from "@/lib/utils";

registerGsapPlugins();

const SERIF = "font-[family-name:var(--font-cafe-serif)]";
const DISPLAY = "font-[family-name:var(--font-display)]";

type Remain = {
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

type Phase = "pending" | "open" | "closed";

/**
 * Each digit in a 1ch box. Libre Baskerville's figures are proportional (tabular-nums does
 * nothing), so a ticking clock changed width every second and the chip around it jumped.
 * `1ch` is the width of "0", the widest figure in that face (equal in monospace faces).
 */
function FixedDigits({ text }: { text: string }) {
  return (
    <>
      {Array.from(text).map((ch, i) =>
        ch >= "0" && ch <= "9" ? (
          <span key={i} className="inline-block w-[1ch] text-center">
            {ch}
          </span>
        ) : (
          ch
        )
      )}
    </>
  );
}

function pad(value: number, size: number) {
  return String(Math.max(0, value)).padStart(size, "0");
}

/** Calendar months, then remaining days / clock from the leftover ms. */
function diffTo(targetMs: number, nowMs: number): Remain {
  if (targetMs <= nowMs) {
    return { months: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }

  const target = new Date(targetMs);
  const now = new Date(nowMs);

  let months =
    (target.getFullYear() - now.getFullYear()) * 12 +
    (target.getMonth() - now.getMonth());

  const afterMonths = new Date(now);
  afterMonths.setMonth(afterMonths.getMonth() + months);

  if (afterMonths.getTime() > targetMs) {
    months -= 1;
    afterMonths.setTime(now.getTime());
    afterMonths.setMonth(afterMonths.getMonth() + months);
  }

  const total = Math.max(
    0,
    Math.floor((targetMs - afterMonths.getTime()) / 1000)
  );

  return {
    months: Math.max(0, months),
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

function phaseAt(now: number, start: number, end?: number): Phase {
  if (now < start) return "pending";
  if (end !== undefined && now >= end) return "closed";
  return "open";
}

function FlipCard({ value, label }: { value: string; label: string }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  const faceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  useEffect(() => {
    if (value === shownRef.current) return;
    const el = faceRef.current;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (!el || reduce) {
      setShown(value);
      return;
    }

    const tl = gsap.timeline();
    tl.to(el, {
      rotateX: 86,
      duration: 0.16,
      ease: "power2.in",
      transformOrigin: "50% 0%",
    })
      .add(() => setShown(value))
      .set(el, { rotateX: -72 })
      .to(el, {
        rotateX: 0,
        duration: 0.22,
        ease: "power2.out",
      });

    return () => {
      tl.kill();
    };
  }, [value]);

  return (
    <div className="min-w-0 text-center" style={{ perspective: "820px" }}>
      <p className="mb-1.5 text-[0.5rem] tracking-[0.16em] text-cafe-gold uppercase sm:text-[0.58rem] sm:tracking-[0.2em]">
        {label}
      </p>
      <div className="relative overflow-hidden border border-cafe-gold/40 bg-cafe-void">
        <div
          className="pointer-events-none absolute inset-x-0 top-1/2 z-[1] h-px bg-cafe-gold/40"
          aria-hidden
        />
        <div
          ref={faceRef}
          className={cn(
            DISPLAY,
            "px-0.5 py-2 text-[clamp(1.15rem,4.8vw,1.85rem)] leading-none font-normal tabular-nums text-cafe-cream-light will-change-transform sm:py-2.5"
          )}
        >
          {shown}
        </div>
      </div>
    </div>
  );
}

function UnitCell({
  label,
  value,
  live,
}: {
  label: string;
  value: string;
  live: boolean;
}) {
  return (
    <div className="bg-cafe-void px-1 py-2 sm:px-2 sm:py-2.5">
      <FlipCard
        value={live ? value : pad(0, value.length)}
        label={label}
      />
    </div>
  );
}

type CafeCountdownProps = {
  startsAt: string;
  endsAt?: string;
  /** No outer chrome — for embedding inside the overview dossier */
  embedded?: boolean;
  /** One line, e.g. `51 วัน 03:12:45`, using the same clock as the card. */
  variant?: "card" | "inline";
  /** Inline only: shown before the time while counting down (e.g. "อีก"); hidden once the case opens or closes. */
  pendingPrefix?: React.ReactNode;
  className?: string;
};

export function CafeCountdown({
  startsAt,
  endsAt,
  embedded = false,
  variant = "card",
  pendingPrefix,
  className,
}: CafeCountdownProps) {
  const startMs = Date.parse(startsAt);
  const endMs = endsAt ? Date.parse(endsAt) : Number.NaN;
  const valid = Number.isFinite(startMs);
  const now = useNow(1000, valid);

  if (!valid) return null;

  const current = now ?? startMs;
  const phase = phaseAt(
    current,
    startMs,
    Number.isFinite(endMs) ? endMs : undefined
  );
  const remain = diffTo(startMs, current);

  if (variant === "inline") {
    const total =
      now === null
        ? null
        : Math.max(0, Math.floor((startMs - now) / 1000));
    const days = total === null ? 0 : Math.floor(total / 86400);
    const hours = total === null ? 0 : Math.floor((total % 86400) / 3600);
    const minutes = total === null ? 0 : Math.floor((total % 3600) / 60);
    const seconds = total === null ? 0 : total % 60;
    const pending =
      total === null
        ? "\u00a0"
        : `${days} วัน ${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}`;

    return (
      <span
        className={cn(
          "inline-block min-w-[12ch] font-[family-name:var(--font-cafe-type)] text-lg font-bold tabular-nums text-cafe-ink",
          className
        )}
        aria-live="polite"
        aria-label="นับถอยหลังถึงเวลาเปิดเคส"
      >
        {now === null
          ? "\u00a0"
          : phase === "pending"
            ? (
                <>
                  {pendingPrefix}
                  <FixedDigits text={pending} />
                </>
              )
            : phase === "open"
              ? "Case Open"
              : "Case Closed"}
      </span>
    );
  }
  const live = now !== null;

  const span = [
    { label: "Months", value: pad(remain.months, 2) },
    { label: "Days", value: pad(remain.days, 2) },
  ];
  const clockUnits = [
    { label: "Hours", value: pad(remain.hours, 2) },
    { label: "Mins", value: pad(remain.minutes, 2) },
    { label: "Secs", value: pad(remain.seconds, 2) },
  ];

  const clock =
    phase === "pending" ? (
      <div
        className="border-t border-cafe-gold/30"
        aria-live="polite"
        aria-label="นับถอยหลังถึงเวลาเปิดเคส"
      >
        <div className="grid grid-cols-2 gap-px bg-cafe-gold/30">
          {span.map((unit) => (
            <UnitCell
              key={unit.label}
              label={unit.label}
              value={unit.value}
              live={live}
            />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-px border-t border-cafe-gold/30 bg-cafe-gold/30">
          {clockUnits.map((unit) => (
            <UnitCell
              key={unit.label}
              label={unit.label}
              value={unit.value}
              live={live}
            />
          ))}
        </div>
      </div>
    ) : (
      <div className="border-t border-cafe-gold/30 px-4 py-4 text-center">
        <p
          className={cn(
            DISPLAY,
            "text-lg font-normal tracking-tight text-cafe-cream sm:text-xl"
          )}
        >
          {phase === "open" ? "Case Open" : "Case Closed"}
        </p>
        <p className="mt-1 text-[0.58rem] tracking-[0.18em] text-cafe-gold-soft uppercase">
          {phase === "open" ? "Doors are live" : "File archived"}
        </p>
      </div>
    );

  if (embedded) return clock;

  return (
    <div className="mt-3 border border-cafe-gold/40 bg-cafe-void">
      <div className="flex items-center justify-between gap-2 px-3 py-2 pl-4 sm:px-4">
        <div>
          <p className="text-[0.52rem] tracking-[0.2em] text-cafe-gold uppercase sm:text-[0.58rem]">
            T-Minus · Doors Open
          </p>
          <p className={cn(SERIF, "text-base text-cafe-cream sm:text-lg")}>
            Time Card
          </p>
        </div>
        <span className="shrink-0 rotate-[-7deg] border border-cafe-gold/50 px-1.5 py-0.5 text-[0.52rem] tracking-[0.16em] text-cafe-gold-soft uppercase">
          {phase === "pending" ? "Sealed" : phase === "open" ? "Live" : "Closed"}
        </span>
      </div>
      {clock}
    </div>
  );
}
