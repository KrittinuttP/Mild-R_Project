import { LABEL, SERIF } from "@/components/cafe/board/pieces";
import { WaxSeal } from "@/components/cafe/hunt/HuntFrame";
import { MissionQrZoom } from "@/components/cafe/hunt/MissionQrZoom";
import { QrCodeSvg } from "@/components/cafe/hunt/QrCodeSvg";
import { SherlockSweetieLogo } from "@/components/cafe/SherlockSweetieLogo";
import type { MissionPosterData } from "@/lib/cafe-mission-posters";
import { cn } from "@/lib/utils";

/** Gold rule with something in the middle (a diamond, or a short label). */
function Rule({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 text-cafe-gold print:text-cafe-gold-deep",
        className
      )}
    >
      <span className="h-px flex-1 bg-current opacity-60" aria-hidden />
      {children}
      <span className="h-px flex-1 bg-current opacity-60" aria-hidden />
    </div>
  );
}

type MissionPosterProps = {
  poster: MissionPosterData;
  /** Pieces of evidence, drawn on the evidence mission instead of a QR. */
  evidenceCount: number;
  caseNo?: string;
  className?: string;
};

/**
 * Staff poster of one mission: logo, MISSION number and name (equal weight),
 * the QR a visitor scans to get the mission stamp, and what to hand over.
 * Dark on screen, white when printed (one per A4 page).
 */
export function MissionPoster({ poster, evidenceCount, caseNo, className }: MissionPosterProps) {
  const title = `MISSION ${poster.no}`;

  return (
    <article
      aria-label={`${title} ${poster.name}`}
      className={cn(
        "relative mx-auto w-full max-w-[420px] [container-type:inline-size] border border-cafe-gold bg-cafe-ground px-5 pt-7 pb-6 text-center text-cafe-cream shadow-[0_18px_40px_rgba(0,0,0,0.5)] [print-color-adjust:exact] sm:px-7 print:max-w-[150mm] print:border-cafe-gold-deep print:bg-white print:px-[12mm] print:py-[12mm] print:text-cafe-ink print:shadow-none",
        className
      )}
    >
      <span
        className="pointer-events-none absolute inset-1.5 border border-cafe-gold/45 print:border-cafe-gold-deep/50"
        aria-hidden
      />
      <span
        className={cn(
          SERIF,
          "absolute top-4 right-4 flex size-[58px] -rotate-12 items-center justify-center rounded-full bg-cafe-wax text-[10.5px] leading-[1.2] font-bold tracking-[0.08em] text-cafe-cream shadow-[0_0_0_3px_var(--color-cafe-ground),0_0_0_4px_var(--color-cafe-wax)] print:shadow-[0_0_0_3px_#fff,0_0_0_4px_var(--color-cafe-wax)]"
        )}
      >
        STAFF
        <br />
        ONLY
      </span>

      <SherlockSweetieLogo
        subtitle={false}
        label="Mild-R: Sherlock Sweetie"
        className="text-[26px] print:text-[34px] print:[&_span]:text-cafe-gold-deep"
      />

      <Rule className="mt-4">
        <span className="text-[11px]" aria-hidden>
          ◆
        </span>
      </Rule>

      <p
        className={cn(
          SERIF,
          "mt-4 text-[clamp(22px,9cqw,36px)] leading-[1.1] font-bold tracking-[0.04em] whitespace-nowrap text-cafe-gold print:text-[44px] print:text-cafe-gold-deep"
        )}
      >
        {title}
        <span className="text-[0.4em] font-normal text-cafe-muted print:text-cafe-ink-muted">
          {" "}
          / {poster.totalNo}
        </span>
      </p>
      <h2 className="mt-1.5 text-[clamp(19px,8cqw,32px)] leading-[1.3] font-bold whitespace-nowrap text-cafe-cream print:text-[40px] print:text-cafe-ink">
        {poster.name}
      </h2>

      {poster.by === "evidence" ? (
        <>
          <ul
            aria-label={`หลักฐาน ${evidenceCount} ชิ้น`}
            className="mt-6 flex justify-center gap-1.5"
          >
            {Array.from({ length: evidenceCount }, (_, index) => (
              <li key={index} className="size-[46px] print:size-[18mm]">
                <WaxSeal label={String(index + 1).padStart(2, "0")} className="size-full" />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[15px] font-semibold text-cafe-gold-soft print:text-[18px] print:text-cafe-gold-deep">
            ดูสมุดหลักฐานของลูกค้า ครบ {evidenceCount}/{evidenceCount}
          </p>
        </>
      ) : poster.qrUrl ? (
        <>
          <MissionQrZoom
            title={title}
            name={poster.name}
            className="mx-auto mt-6 w-[min(62%,220px)] print:w-[84mm]"
            qr={
              <QrCodeSvg
                value={poster.qrUrl}
                label={`QR ${title} ${poster.name}`}
                className="block aspect-square w-full"
              />
            }
          />
          <p className="mt-5 text-[15px] font-semibold text-cafe-gold-soft print:text-[18px] print:text-cafe-gold-deep">
            สแกนรับตราภารกิจ
          </p>
        </>
      ) : (
        <p
          role="alert"
          className="mx-auto mt-6 max-w-[280px] border border-dashed border-cafe-gold/60 px-3 py-4 text-sm leading-[1.6] text-cafe-text"
        >
          ยังสร้าง QR ไม่ได้ ดูสาเหตุที่ด้านบนของหน้า
        </p>
      )}

      <Rule className="mt-5">
        <span className="text-[13px] font-semibold tracking-[0.08em] print:text-[15px]">รับทันที</span>
      </Rule>
      <ul className="mt-3 flex flex-wrap justify-center gap-1.5">
        {poster.rewards.map((reward) => (
          <li
            key={reward}
            className="rounded-full border border-cafe-gold/70 bg-cafe-gold/10 px-3 py-1 text-[13px] leading-[1.4] text-cafe-cream print:border-cafe-gold-deep print:bg-cafe-cream-light print:px-4 print:text-[15px] print:text-cafe-ink"
          >
            {reward}
          </li>
        ))}
      </ul>

      {caseNo ? (
        <p className={cn(LABEL, "mt-5 text-[10.5px] text-cafe-muted sm:text-[10.5px] print:text-cafe-ink-muted")}>
          {caseNo}
        </p>
      ) : null}
    </article>
  );
}
