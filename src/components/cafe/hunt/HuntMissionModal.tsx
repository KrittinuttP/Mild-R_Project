"use client";

import { useEffect, useRef } from "react";

import { LABEL } from "@/components/cafe/board/pieces";
import { GOLD_BUTTON, WaxSeal } from "@/components/cafe/hunt/HuntFrame";
import type { CafeHuntMission } from "@/lib/cafe-hunt";
import { gsap, registerGsapPlugins, useGSAP } from "@/lib/gsap";
import { cn } from "@/lib/utils";

registerGsapPlugins();

type HuntMissionModalProps = {
  mission: CafeHuntMission;
  /** 0-based position of the mission just completed. */
  index: number;
  /** Missions done on this browser, including this one. */
  doneIds: string[];
  missionIds: string[];
  /** Label + action of the gold button ("ดูแฟ้มภารกิจ", or the form once all are done). */
  primaryLabel: string;
  onPrimary: () => void;
  /** Optional second button, e.g. "scan another QR". */
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** Escape. */
  onDismiss: () => void;
};

/**
 * Shown right after a staff QR marks a mission as done. Stays until a button
 * is pressed, so the visitor (and the staff member) see which mission it was.
 */
export function HuntMissionModal({
  mission,
  index,
  doneIds,
  missionIds,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  onDismiss,
}: HuntMissionModalProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const label = String(index + 1).padStart(2, "0");
  const total = missionIds.length;
  const count = missionIds.filter((id) => doneIds.includes(id)).length;
  const allDone = total > 0 && count === total;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  // The seal is pressed onto the paper.
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline()
          .fromTo(
            "[data-mission-seal]",
            { scale: 1.35, autoAlpha: 0, rotation: 16 },
            { scale: 1, autoAlpha: 1, rotation: 0, duration: 0.24, ease: "power3.in" }
          )
          .fromTo(
            "[data-mission-sheet]",
            { scale: 1 },
            {
              keyframes: [
                { scale: 0.985, duration: 0.06 },
                { scale: 1, duration: 0.18, ease: "power2.out" },
              ],
              clearProps: "scale",
            }
          );
      });
      return () => media.revert();
    },
    { scope: rootRef }
  );

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-cafe-deep/80 px-6 py-10 font-[family-name:var(--font-cafe-thai)]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hunt-mission-title"
        data-mission-sheet
        className="relative w-full max-w-sm -rotate-[0.6deg] bg-cafe-cream text-cafe-ink shadow-[0_24px_50px_rgba(0,0,0,0.6)]"
      >
        <div className="flex items-center justify-between bg-cafe-ink px-4 pt-[11px] pb-[9px]">
          <span className={cn(LABEL, "text-[10.5px] sm:text-[10.5px]")}>Mission Complete</span>
          <span className={cn(LABEL, "text-[10.5px] text-cafe-gold-pale sm:text-[10.5px]")}>
            {label} / {String(total).padStart(2, "0")}
          </span>
        </div>

        <div className="px-[22px] pt-[26px] pb-[22px] text-center">
          <div data-mission-seal className="mx-auto size-[132px]">
            <WaxSeal label={label} top="DONE" turn={-10} className="size-[132px]" />
          </div>

          <p className={cn(LABEL, "mt-3.5 text-[10.5px] text-cafe-gold-deep sm:text-[10.5px]")}>
            Mission {label}
          </p>
          <h2
            id="hunt-mission-title"
            className="mt-0.5 text-2xl leading-[1.3] font-bold break-words"
          >
            {mission.name}
          </h2>
          <p className="mt-1 text-sm text-cafe-ink-muted">
            ภารกิจสำเร็จ รับของรางวัลจากทีมงานได้เลย
          </p>

          <div className="mt-4 flex justify-center gap-[7px]" aria-hidden>
            {missionIds.map((id) => (
              <span
                key={id}
                className={cn(
                  "size-3 rounded-full",
                  doneIds.includes(id)
                    ? "bg-cafe-wax"
                    : "border-[1.5px] border-dashed border-cafe-gold-deep"
                )}
              />
            ))}
          </div>
          <p className="mt-1.5 text-[13.5px] text-cafe-ink-soft">
            {allDone
              ? `Case Closed! ครบ ${total} ภารกิจแล้ว`
              : `สำเร็จ ${count} จาก ${total} ภารกิจ`}
          </p>

          <button
            type="button"
            autoFocus
            onClick={onPrimary}
            className={cn(
              GOLD_BUTTON,
              "mt-5 min-h-14 text-lg font-bold shadow-[0_8px_18px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,240,200,0.5)] focus-visible:outline-cafe-ink"
            )}
          >
            {primaryLabel}
          </button>
          {secondaryLabel && onSecondary ? (
            <button
              type="button"
              onClick={onSecondary}
              className="mt-2.5 flex min-h-[50px] w-full items-center justify-center border-[1.5px] border-cafe-ink px-4 text-[15.5px] font-semibold text-cafe-ink transition hover:bg-cafe-ink hover:text-cafe-cream focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold-deep"
            >
              {secondaryLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
