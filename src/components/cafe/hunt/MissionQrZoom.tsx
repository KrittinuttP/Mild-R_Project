"use client";

import { useEffect, useState, type ReactNode } from "react";

import { SERIF } from "@/components/cafe/board/pieces";
import { cn } from "@/lib/utils";

const CORNERS = [
  "-top-1.5 -left-1.5 border-t-2 border-l-2",
  "-top-1.5 -right-1.5 border-t-2 border-r-2",
  "-bottom-1.5 -left-1.5 border-b-2 border-l-2",
  "-right-1.5 -bottom-1.5 border-r-2 border-b-2",
] as const;

type MissionQrZoomProps = {
  /** The QR drawn on the server; shown in the poster and again in the large view. */
  qr: ReactNode;
  /** "MISSION 01" */
  title: string;
  /** Mission name, shown above the large QR so staff hand over the right one. */
  name: string;
  className?: string;
};

/** The poster's QR: tap it to fill the screen (easier to scan from a phone held up by staff). */
export function MissionQrZoom({ qr, title, name, className }: MissionQrZoomProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`ขยาย QR ${title} ${name}`}
        className={cn(
          "relative block cursor-zoom-in bg-cafe-cream-light p-2.5 text-cafe-gold transition hover:brightness-105 focus-visible:outline-[3px] focus-visible:outline-offset-[10px] focus-visible:outline-cafe-gold print:cursor-auto print:text-cafe-gold-deep",
          className
        )}
      >
        {CORNERS.map((corner) => (
          <span
            key={corner}
            className={cn("absolute size-[18px] border-current", corner)}
            aria-hidden
          />
        ))}
        {qr}
        <span
          className="absolute -right-3.5 -bottom-3.5 flex size-8 items-center justify-center rounded-full bg-cafe-gold text-cafe-ink shadow-[0_4px_10px_rgba(0,0,0,0.4)] print:hidden"
          aria-hidden
        >
          <svg
            viewBox="0 0 24 24"
            className="size-[18px] fill-none stroke-current stroke-2 [stroke-linecap:round]"
          >
            <circle cx="10.5" cy="10.5" r="6" />
            <path d="M15 15 L20 20 M10.5 8 v5 M8 10.5 h5" />
          </svg>
        </span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`QR ${title} ${name} ขนาดใหญ่`}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[120] flex cursor-zoom-out flex-col items-center justify-center bg-cafe-cream-light px-5 py-6 text-center font-[family-name:var(--font-cafe-thai)] text-cafe-ink print:hidden"
        >
          <p
            className={cn(
              SERIF,
              "text-[clamp(24px,7vw,40px)] leading-[1.1] font-bold tracking-[0.04em] text-cafe-gold-deep"
            )}
          >
            {title}
          </p>
          <p className="mt-1 text-[clamp(22px,6.4vw,36px)] leading-[1.3] font-bold whitespace-nowrap">
            {name}
          </p>
          <div className="mt-4 w-[min(88vw,62dvh)]">{qr}</div>
          <button
            type="button"
            autoFocus
            onClick={() => setOpen(false)}
            className="mt-4 flex min-h-12 items-center justify-center border-[1.5px] border-cafe-ink px-6 text-[15.5px] font-semibold transition hover:bg-cafe-ink hover:text-cafe-cream focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold-deep"
          >
            ปิด
          </button>
        </div>
      ) : null}
    </>
  );
}
