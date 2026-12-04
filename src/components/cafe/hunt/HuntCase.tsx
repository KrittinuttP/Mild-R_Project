"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

import { LABEL, SERIF } from "@/components/cafe/board/pieces";
import { BOOK_PATH, CASE_PATH } from "@/components/cafe/hunt/HuntBook";
import { HuntEntryForm } from "@/components/cafe/hunt/HuntEntryForm";
import { WaxSeal } from "@/components/cafe/hunt/HuntFrame";
import { HuntMissionModal } from "@/components/cafe/hunt/HuntMissionModal";
import { HuntNote, type HuntNoteVariant } from "@/components/cafe/hunt/HuntNote";
import { HuntNotice } from "@/components/cafe/hunt/HuntNotice";
import { HuntScanner } from "@/components/cafe/hunt/HuntScanner";
import { HuntTicket } from "@/components/cafe/hunt/HuntTicket";
import {
  HUNT_STICKY_BAR,
  HuntScanButton,
  HuntStorageAlerts,
  HuntStorageWarning,
  useInAppBrowser,
} from "@/components/cafe/hunt/HuntWallParts";
import { useHuntScanner } from "@/components/cafe/hunt/useHuntScanner";
import { useHuntState } from "@/components/cafe/hunt/useHuntState";
import { ThaiPhrases } from "@/components/common/ThaiPhrases";
import {
  isCafeMissionDone,
  type CafeHuntItem,
  type CafeHuntMission,
} from "@/lib/cafe-hunt";
import { addHuntMissionStamp, EMPTY_HUNT_STATE } from "@/lib/cafe-hunt-storage";
import { cn } from "@/lib/utils";

/** How the visitor got here when a phone camera app opened a staff-mission QR link. */
export type HuntCaseArrival =
  | { kind: "mission"; missionId: string; token: string }
  | { kind: "invalid" };

type HuntCaseProps = {
  /** Set by /cafe/hunt/[code]: mark the mission (or report) once the notice is accepted. */
  arrival?: HuntCaseArrival;
  huntTitle: string;
  cafeTitle: string;
  drawAt: string;
  prize: string;
  items: CafeHuntItem[];
  missions: CafeHuntMission[];
  caseNo?: string;
};

const SEAL_TURNS = [-8, 6, -5, 9];

/**
 * Case file: the missions in any order, what is still open, then the prize
 * draw form (once every mission is done) or the ticket.
 */
export function HuntCase({
  arrival,
  huntTitle,
  cafeTitle,
  drawAt,
  prize,
  items,
  missions,
  caseNo,
}: HuntCaseProps) {
  const { state, broken } = useHuntState();
  const current = state ?? EMPTY_HUNT_STATE;
  const inApp = useInAppBrowser();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const closeNotice = useCallback(() => setNoticeOpen(false), []);
  /** Mission marked on arrival from a camera-app scan; result window open while set. */
  const [arrivalMission, setArrivalMission] = useState<number | null>(null);
  const [caseNote, setCaseNote] = useState<{
    variant: HuntNoteVariant;
    number?: number;
  } | null>(null);
  const arrivalHandled = useRef(false);

  const { scannerOpen, openScanner, closeScanner } = useHuntScanner((next) => {
    // The entry form sits at the top once every mission is done.
    if (next === "form") window.scrollTo({ top: 0 });
  });
  const startScan = useCallback(() => {
    setCaseNote(null);
    openScanner();
  }, [openScanner]);

  // Arrived from a phone camera app with a staff QR: mark the mission straight
  // away (after the storage notice on a first visit), then show the case
  // file's own address so Back and reload do not repeat the scan.
  const noticeAccepted = Boolean(state?.noticeAcceptedAt);
  useEffect(() => {
    if (!arrival || arrivalHandled.current || !noticeAccepted) return;
    arrivalHandled.current = true;
    window.history.replaceState(null, "", CASE_PATH);

    const index =
      arrival.kind === "mission"
        ? missions.findIndex((mission) => mission.id === arrival.missionId)
        : -1;
    if (arrival.kind === "mission" && index >= 0) {
      if (addHuntMissionStamp(arrival.missionId, arrival.token) === "new") {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, after the visitor accepted the notice
        setArrivalMission(index);
      } else {
        setCaseNote({ variant: "missionDone", number: index + 1 });
      }
      return;
    }
    setCaseNote({ variant: "invalid" });
  }, [arrival, missions, noticeAccepted]);

  const total = missions.length;
  const doneIds = missions
    .filter((mission) => isCafeMissionDone(mission, current))
    .map((mission) => mission.id);
  const count = doneIds.length;
  const allDone = total > 0 && count === total;
  const entry = current.entry;
  const evidenceCount = items.filter((item) => current.stamps[item.id]).length;

  const heading = entry
    ? "ได้สิทธิ์ลุ้นรับรางวัลแล้ว"
    : allDone
      ? "Case Closed!"
      : "แฟ้มคดี";

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {caseNo ? <p className={LABEL}>{caseNo}</p> : null}
          <h1 className="mt-1.5 text-[28px] leading-[1.25] font-bold text-cafe-cream">
            {heading}
          </h1>
          <p className="mt-1 text-[14px] leading-[1.6] text-cafe-muted">
            {entry
              ? "ขอบคุณที่ช่วยทำภารกิจจนครบ ผู้ช่วยนักสืบฮันนี่"
              : allDone
                ? "กรอกข้อมูลด้านล่างเพื่อรับสิทธิ์ลุ้นรับรางวัล"
                : "ทำภารกิจไหนก่อนก็ได้"}
          </p>
        </div>
        {entry ? null : allDone ? (
          // The ticket carries the ENTERED seal once the form is sent.
          <WaxSeal top="CLOSED" label="✓" turn={8} className="mb-1.5 size-[84px]" />
        ) : (
          <div className="shrink-0 text-right" aria-live="polite">
            <p className={cn(SERIF, "text-[40px] leading-none font-bold whitespace-nowrap text-cafe-gold-soft")}>
              {count}
              <span className="text-lg font-normal text-cafe-muted"> / {total}</span>
            </p>
            <p className="mt-1.5 text-[13px] text-cafe-muted">ภารกิจสำเร็จ</p>
          </div>
        )}
      </div>

      {caseNote ? (
        <HuntNote
          variant={caseNote.variant}
          number={caseNote.number}
          onClose={() => setCaseNote(null)}
          className="mt-6"
        />
      ) : null}

      <HuntStorageAlerts broken={broken} inApp={inApp && !entry} />

      {entry ? (
        <div className="mt-[30px]">
          <HuntTicket
            entry={entry}
            huntTitle={huntTitle}
            cafeTitle={cafeTitle}
            drawAt={drawAt}
            total={items.length}
            saved={Boolean(current.ticketSavedAt)}
          />
        </div>
      ) : allDone ? (
        <div className="mt-[30px]">
          <HuntEntryForm
            tokens={items.map((item) => current.stamps[item.id]?.token ?? "")}
            missionTokens={missions
              .filter((mission) => mission.by === "staff")
              .map((mission) => current.missions[mission.id]?.token ?? "")}
          />
        </div>
      ) : null}

      <ol aria-label="ภารกิจทั้งหมด" className="mt-[26px] flex flex-col gap-3">
        {missions.map((mission, index) => {
          const no = String(index + 1).padStart(2, "0");
          const done = doneIds.includes(mission.id);
          return (
            <li
              key={mission.id}
              className={cn(
                "relative flex items-center gap-3.5 px-4 py-3.5 text-cafe-ink shadow-[0_10px_22px_rgba(0,0,0,0.4)]",
                done ? "bg-cafe-gold-pale" : "bg-cafe-cream"
              )}
            >
              <p
                className={cn(
                  SERIF,
                  "w-[46px] shrink-0 text-[34px] leading-none font-bold text-cafe-gold-deep"
                )}
                aria-hidden
              >
                {no}
              </p>
              <div className="min-w-0 flex-1">
                <h2 className="text-[18px] leading-[1.3] font-bold">
                  <span className="sr-only">ภารกิจ {no} </span>
                  {mission.name}
                </h2>
                <p className="mt-0.5 text-[13.5px] leading-[1.6] text-cafe-ink-soft">
                  <ThaiPhrases text={mission.how} />
                </p>
                {mission.by === "evidence" ? (
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span
                      className="flex gap-[5px]"
                      role="img"
                      aria-label={`เก็บหลักฐานแล้ว ${evidenceCount} จาก ${items.length} ชิ้น`}
                    >
                      {items.map((item) => (
                        <span
                          key={item.id}
                          className={cn(
                            "size-3 rounded-full",
                            current.stamps[item.id]
                              ? "bg-cafe-wax"
                              : "border-[1.5px] border-dashed border-cafe-gold-deep"
                          )}
                        />
                      ))}
                    </span>
                    <Link
                      href={BOOK_PATH}
                      className="inline-flex min-h-11 items-center text-[14px] font-bold text-cafe-wax underline underline-offset-4 transition hover:text-cafe-wax-dark focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold-deep"
                    >
                      เปิดสมุดสะสมหลักฐาน
                    </Link>
                  </div>
                ) : done ? null : (
                  <p className="mt-1 text-[12.5px] leading-[1.6] font-semibold text-cafe-gold-deep">
                    เสร็จแล้ว สแกน QR จากพนักงาน
                  </p>
                )}
              </div>
              {done ? (
                <WaxSeal
                  label={no}
                  top="DONE"
                  turn={SEAL_TURNS[index % SEAL_TURNS.length]}
                  className="size-[54px]"
                />
              ) : (
                <span
                  className="size-[50px] shrink-0 rounded-full border-2 border-dashed border-cafe-gold-deep/55"
                  aria-hidden
                />
              )}
              <span className="sr-only">{done ? "สำเร็จแล้ว" : "ยังไม่สำเร็จ"}</span>
            </li>
          );
        })}
      </ol>

      {allDone || entry ? null : (
        <section
          aria-label="สิทธิ์ลุ้นรับรางวัล"
          className="mt-4 flex items-center gap-[13px] border border-dashed border-cafe-gold/55 px-3.5 py-[13px]"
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
              ครบ {total} ภารกิจ ลุ้นรับ {prize}
            </p>
            <p className="mt-0.5 text-[12.5px] leading-[1.6] text-cafe-muted">
              ฟอร์มลงชื่อจะเปิดทันทีที่ครบ
            </p>
          </div>
        </section>
      )}

      {entry ? null : <HuntStorageWarning onReadAll={() => setNoticeOpen(true)} />}

      {allDone || entry ? null : (
        // Sticks to the bottom of the screen while the file scrolls; ends with the file.
        <div className={HUNT_STICKY_BAR}>
          <HuntScanButton label="สแกน QR" onClick={startScan} />
          <p className="mt-2.5 text-center text-[12.5px] leading-[1.6] text-cafe-muted">
            ใช้ได้ทั้ง QR หลักฐาน และ QR ภารกิจจากพนักงาน
          </p>
        </div>
      )}

      {scannerOpen ? (
        <HuntScanner items={items} missions={missions} onClose={closeScanner} />
      ) : null}
      {arrivalMission !== null && missions[arrivalMission] ? (
        <HuntMissionModal
          mission={missions[arrivalMission]}
          index={arrivalMission}
          doneIds={doneIds}
          missionIds={missions.map((mission) => mission.id)}
          primaryLabel={allDone ? "กรอกชื่อลุ้นรับรางวัล" : "ดูแฟ้มคดี"}
          onPrimary={() => {
            setArrivalMission(null);
            if (allDone) window.scrollTo({ top: 0 });
          }}
          secondaryLabel={allDone ? undefined : "สแกน QR ต่อ"}
          onSecondary={() => {
            setArrivalMission(null);
            startScan();
          }}
          onDismiss={() => setArrivalMission(null)}
        />
      ) : null}
      {noticeOpen ? <HuntNotice required={false} onClose={closeNotice} /> : null}
    </>
  );
}
