"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { LABEL, SERIF } from "@/components/cafe/board/pieces";
import { NAME_ART } from "@/components/cafe/hunt/HuntCelebrate";
import {
  GOLD_BUTTON,
  KeyholePlate,
  WALL_LINK,
  WaxSeal,
} from "@/components/cafe/hunt/HuntFrame";
import { HuntNote, type HuntNoteVariant } from "@/components/cafe/hunt/HuntNote";
import { HuntNotice } from "@/components/cafe/hunt/HuntNotice";
import { HuntThreadStrip } from "@/components/cafe/hunt/HuntThreadStrip";
import { HuntScanner } from "@/components/cafe/hunt/HuntScanner";
import { HuntStampModal } from "@/components/cafe/hunt/HuntStampModal";
import {
  HUNT_STICKY_BAR,
  HuntScanButton,
  HuntStorageAlerts,
  HuntStorageWarning,
  useInAppBrowser,
} from "@/components/cafe/hunt/HuntWallParts";
import { useHuntScanner } from "@/components/cafe/hunt/useHuntScanner";
import { useHuntState } from "@/components/cafe/hunt/useHuntState";
import {
  isCafeMissionDone,
  type CafeHuntItem,
  type CafeHuntMission,
} from "@/lib/cafe-hunt";
import { addHuntStamp, EMPTY_HUNT_STATE } from "@/lib/cafe-hunt-storage";
import { cn } from "@/lib/utils";

export const CASE_PATH = "/cafe/hunt";
export const BOOK_PATH = "/cafe/hunt/evidence";

/** How the visitor got here when a phone camera app opened an evidence QR link. */
export type HuntArrival =
  | { kind: "found"; index: number; token: string }
  | { kind: "invalid" };

type HuntBookProps = {
  /** Set by /cafe/hunt/[code]: stamp (or report) once the notice is accepted. */
  arrival?: HuntArrival;
  items: CafeHuntItem[];
  missions: CafeHuntMission[];
  caseNo?: string;
};

/**
 * Stamp book of the evidence mission: every piece and what is still missing.
 * The prize draw form lives on the case file (/cafe/hunt), which opens it
 * once every mission is done.
 */
export function HuntBook({ arrival, items, missions, caseNo }: HuntBookProps) {
  const router = useRouter();
  const { state, broken } = useHuntState();
  const current = state ?? EMPTY_HUNT_STATE;
  const inApp = useInAppBrowser();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const closeNotice = useCallback(() => setNoticeOpen(false), []);
  /** Piece stamped on arrival from a camera-app scan; result window open while set. */
  const [arrivalStamp, setArrivalStamp] = useState<number | null>(null);
  const [bookNote, setBookNote] = useState<{
    variant: HuntNoteVariant;
    number?: number;
  } | null>(null);
  const arrivalHandled = useRef(false);

  const { scannerOpen, openScanner, closeScanner } = useHuntScanner((next) => {
    // Both targets are the case file; its form sits at the top once it is open.
    if (next) router.push(CASE_PATH);
  });
  const startScan = useCallback(() => {
    setBookNote(null);
    openScanner();
  }, [openScanner]);

  // Arrived from a phone camera app: stamp straight away (after the storage
  // notice on a first visit), then show the book's own address so Back and
  // reload do not repeat the scan.
  const noticeAccepted = Boolean(state?.noticeAcceptedAt);
  useEffect(() => {
    if (!arrival || arrivalHandled.current || !noticeAccepted) return;
    arrivalHandled.current = true;
    window.history.replaceState(null, "", BOOK_PATH);

    const item = arrival.kind === "found" ? items[arrival.index] : undefined;
    if (arrival.kind === "found" && item) {
      if (addHuntStamp(item.id, arrival.token) === "new") {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, after the visitor accepted the notice
        setArrivalStamp(arrival.index);
      } else {
        setBookNote({ variant: "already", number: arrival.index + 1 });
      }
      return;
    }
    setBookNote({ variant: "invalid" });
  }, [arrival, items, noticeAccepted]);

  const total = items.length;
  const count = items.filter((item) => current.stamps[item.id]).length;
  const complete = total > 0 && count === total;
  const entry = current.entry;
  const allDone =
    missions.length > 0 &&
    missions.every((mission) => isCafeMissionDone(mission, current));
  const missionNo = String(
    missions.findIndex((mission) => mission.by === "evidence") + 1
  ).padStart(2, "0");

  // One piece left: fetch the celebration art now so it is ready on the last scan.
  useEffect(() => {
    if (total > 0 && count === total - 1) new window.Image().src = NAME_ART;
  }, [count, total]);

  const progress = complete
    ? "ครบทุกจุด"
    : count === 0
      ? "ยังไม่ได้เริ่ม"
      : `เหลืออีก ${total - count} จุด`;

  return (
    <>
      <Link href={CASE_PATH} className={cn(WALL_LINK, "-mt-2 mb-1 gap-1.5")}>
        <span aria-hidden>←</span> แฟ้มภารกิจ
      </Link>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className={LABEL}>
            {caseNo ? `${caseNo} · ` : ""}Mission {missionNo}
          </p>
          <h1 className="mt-1.5 text-[28px] leading-[1.25] font-bold text-cafe-cream">
            {complete ? "เก็บหลักฐานครบแล้ว" : "สมุดสะสมหลักฐาน"}
          </h1>
          {complete ? (
            <p className="mt-1 text-[14px] leading-[1.6] text-cafe-muted">
              ภารกิจ {missionNo} สำเร็จ แจ้งทีมงานเพื่อรับของรางวัล
            </p>
          ) : null}
        </div>
        {complete ? (
          <WaxSeal top="SOLVED" label="✓" turn={8} className="mb-1.5 size-[84px]" />
        ) : (
          <div className="shrink-0 text-right" aria-live="polite">
            <p className={cn(SERIF, "text-[40px] leading-none font-bold whitespace-nowrap text-cafe-gold-soft")}>
              {count}
              <span className="text-lg font-normal text-cafe-muted"> / {total}</span>
            </p>
            <p className="mt-1.5 text-[13px] text-cafe-muted">{progress}</p>
          </div>
        )}
      </div>

      {bookNote ? (
        <HuntNote
          variant={bookNote.variant}
          number={bookNote.number}
          onClose={() => setBookNote(null)}
          className="mt-6"
        />
      ) : null}

      <HuntStorageAlerts broken={broken} inApp={inApp && !entry} />

      {count === 0 ? (
        <section
          aria-labelledby="hunt-steps-title"
          className="relative mt-[26px] -rotate-[0.5deg] bg-cafe-cream px-[18px] pt-5 pb-[18px] text-cafe-ink shadow-[0_14px_28px_rgba(0,0,0,0.45)]"
        >
          <KeyholePlate className="-top-3 left-[22px]" />
          <p className={cn(LABEL, "pl-[34px] text-[10.5px] text-cafe-gold-deep sm:text-[10.5px]")}>
            How to play
          </p>
          <h2 id="hunt-steps-title" className="mt-0.5 pl-[34px] text-[19px] font-bold">
            ขั้นตอนการร่วมกิจกรรม
          </h2>
          <ol className="mt-2.5 flex flex-col gap-[9px] text-sm leading-[1.65] text-cafe-ink-soft">
            {[
              <>
                ตามหา <strong className="font-bold text-cafe-ink">QR หลักฐาน {total} จุด</strong>{" "}
                ที่ซ่อนอยู่ในร้าน สแกนจุดไหนก่อนก็ได้
              </>,
              <>
                กด <strong className="font-bold text-cafe-ink">สแกน QR หลักฐาน</strong>{" "}
                ด้านล่าง เล็งกล้องไปที่ QR ระบบจะประทับตราให้ทันที
              </>,
              <>
                ครบ {total} จุด{" "}
                <strong className="font-bold text-cafe-ink">ภารกิจ {missionNo} สำเร็จ</strong>
              </>,
            ].map((step, index) => (
              <li key={index} className="flex gap-[11px]">
                <span
                  className={cn(
                    SERIF,
                    "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-cafe-gold-deep text-[11px] font-bold text-cafe-gold-deep"
                  )}
                  aria-hidden
                >
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <HuntThreadStrip
        items={items}
        stamps={current.stamps}
        ready={state !== null}
        paused={scannerOpen || arrivalStamp !== null}
      />

      {entry ? null : <HuntStorageWarning onReadAll={() => setNoticeOpen(true)} />}

      {complete ? null : (
        <section
          aria-label="สิ่งที่ได้เมื่อเก็บครบ"
          className="mt-3.5 flex items-center gap-[13px] border border-dashed border-cafe-gold/55 px-3.5 py-[13px]"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6 shrink-0 fill-none stroke-cafe-gold stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
            aria-hidden
          >
            <rect x="5" y="11" width="14" height="10" rx="1" />
            <path d="M8 11 V8 a4 4 0 0 1 8 0 v3" />
          </svg>
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold text-cafe-cream">
              {count === 0
                ? `ครบ ${total} จุด ภารกิจ ${missionNo} สำเร็จ`
                : `อีก ${total - count} จุด ภารกิจ ${missionNo} สำเร็จ`}
            </p>
            <p className="mt-0.5 text-[12.5px] leading-[1.6] text-cafe-muted">
              ครบ {missions.length} ภารกิจ ลงชื่อลุ้นรับรางวัลได้ที่แฟ้มภารกิจ
            </p>
          </div>
        </section>
      )}

      {/* Sticks to the bottom of the screen while the book scrolls; ends with the book. */}
      <div className={HUNT_STICKY_BAR}>
        {complete ? (
          <Link
            href={CASE_PATH}
            className={cn(GOLD_BUTTON, "min-h-[58px] text-lg font-bold")}
          >
            {allDone && !entry ? "กรอกชื่อลุ้นรับรางวัล" : "กลับไปแฟ้มภารกิจ"}
          </Link>
        ) : (
          <>
            <HuntScanButton label="สแกน QR หลักฐาน" onClick={startScan} />
            <p className="mt-2.5 text-center text-[12.5px] leading-[1.6] text-cafe-muted">
              เปิดกล้องในหน้านี้ ตราจะอยู่ในเบราว์เซอร์เดียวกันเสมอ
            </p>
          </>
        )}
      </div>

      {scannerOpen ? (
        <HuntScanner items={items} missions={missions} onClose={closeScanner} />
      ) : null}
      {arrivalStamp !== null && items[arrivalStamp] ? (
        <HuntStampModal
          item={items[arrivalStamp]}
          index={arrivalStamp}
          stampedIds={items
            .filter((item) => current.stamps[item.id])
            .map((item) => item.id)}
          itemIds={items.map((item) => item.id)}
          allDone={allDone}
          onPrimary={() => {
            setArrivalStamp(null);
            if (complete) {
              router.push(CASE_PATH);
            } else {
              startScan();
            }
          }}
          onBook={() => setArrivalStamp(null)}
        />
      ) : null}
      {noticeOpen ? <HuntNotice required={false} onClose={closeNotice} /> : null}
    </>
  );
}
