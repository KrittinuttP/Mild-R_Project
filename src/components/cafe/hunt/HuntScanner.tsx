"use client";

import { useEffect, useRef, useState } from "react";

import { Pin, SERIF } from "@/components/cafe/board/pieces";
import { GOLD_BUTTON } from "@/components/cafe/hunt/HuntFrame";
import { checkHuntToken } from "@/components/cafe/hunt/hunt-check";
import { HuntMissionModal } from "@/components/cafe/hunt/HuntMissionModal";
import { HuntNote, type HuntNoteVariant } from "@/components/cafe/hunt/HuntNote";
import { HuntStampModal } from "@/components/cafe/hunt/HuntStampModal";
import type { HuntScannerNext } from "@/components/cafe/hunt/useHuntScanner";
import { useHuntState } from "@/components/cafe/hunt/useHuntState";
import {
  isCafeMissionDone,
  type CafeHuntItem,
  type CafeHuntMission,
} from "@/lib/cafe-hunt";
import {
  addHuntMissionStamp,
  addHuntStamp,
  EMPTY_HUNT_STATE,
} from "@/lib/cafe-hunt-storage";
import { gsap, registerGsapPlugins, useGSAP } from "@/lib/gsap";
import { cn } from "@/lib/utils";

registerGsapPlugins();

type ScanState = "starting" | "scanning" | "blocked" | "unsupported";
type Facing = "environment" | "user";

/** Time between two decode attempts. Lower = faster but hotter phone. */
const SCAN_EVERY_MS = 180;
/** Frames are shrunk to this many pixels on the long side before decoding. */
const DECODE_EDGE = 640;
/** How long a result note stays, and how long the same code is ignored. */
const NOTE_MS = 3500;

const TOKEN_PATH = /^\/cafe\/hunt\/([^/?#]+)\/?$/;
/** Same rule as CAFE_HUNT_TOKENS: 16+ characters, no spaces or slashes. */
const PLAIN_TOKEN = /^[A-Za-z0-9_-]{16,}$/;

/**
 * Evidence and staff-mission QR codes hold a link to /cafe/hunt/<code>. Only the path is read,
 * so a printed code keeps working when the site moves to another domain.
 * The code itself is checked by the page it opens, not here.
 */
function huntTokenFromQr(text: string): string | null {
  const value = text.trim();
  // A QR holding only the code (no link) is accepted too.
  if (PLAIN_TOKEN.test(value)) return value;
  try {
    const url = new URL(text.trim(), window.location.origin);
    const match = url.pathname.match(TOKEN_PATH);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

type DetectedCode = {
  rawValue: string;
  boundingBox?: { x: number; y: number; width: number; height: number };
};

type Detector = {
  detect(source: CanvasImageSource): Promise<DetectedCode[]>;
};

/** Share of the frame's short side that matches the on-screen aim box. */
const AIM_FRACTION = 0.5;

/**
 * The sheet shows several codes at once. Reading the whole camera picture
 * can return the neighbour, so only the square in the middle is decoded.
 */
function aimCrop(video: HTMLVideoElement) {
  const side = Math.round(
    Math.min(video.videoWidth, video.videoHeight) * AIM_FRACTION
  );
  return {
    sx: Math.round((video.videoWidth - side) / 2),
    sy: Math.round((video.videoHeight - side) / 2),
    side,
  };
}

function closestCode(
  codes: DetectedCode[],
  width: number,
  height: number
): string | null {
  if (codes.length === 0) return null;
  const cx = width / 2;
  const cy = height / 2;
  let best = codes[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const code of codes) {
    const box = code.boundingBox;
    const x = box ? box.x + box.width / 2 : cx;
    const y = box ? box.y + box.height / 2 : cy;
    const dist = (x - cx) ** 2 + (y - cy) ** 2;
    if (dist < bestDist) {
      best = code;
      bestDist = dist;
    }
  }
  return best.rawValue;
}

/** Built-in QR reader (Chrome on Android, among others). null where missing. */
function nativeDetector(): Detector | null {
  const Ctor = (
    window as unknown as {
      BarcodeDetector?: new (options: { formats: string[] }) => Detector;
    }
  ).BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

const ROUND_BUTTON =
  "flex size-[46px] items-center justify-center rounded-full bg-cafe-void/75 transition hover:bg-cafe-void focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold";
const OUTLINE_BUTTON =
  "flex min-h-[50px] items-center justify-center gap-2 border-[1.5px] border-cafe-gold/65 px-3 text-[15px] text-cafe-cream transition hover:border-cafe-gold focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold aria-pressed:bg-cafe-gold aria-pressed:text-cafe-ink";

type HuntScannerProps = {
  items: CafeHuntItem[];
  missions: CafeHuntMission[];
  /** `form`: every mission is done. `case`: go (back) to the case file. */
  onClose: (next?: HuntScannerNext) => void;
};

type Note = { variant: HuntNoteVariant; number?: number; key: number };

/**
 * Full-screen camera that reads evidence and staff-mission QR codes inside the page, so every
 * stamp lands in this same browser (scanning with another app can open a
 * different browser with its own storage). Frames never leave the phone.
 */
export function HuntScanner({ items, missions, onClose }: HuntScannerProps) {
  const { state: hunt } = useHuntState();
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);

  const [state, setState] = useState<ScanState>("starting");
  const [facing, setFacing] = useState<Facing>("environment");
  const [attempt, setAttempt] = useState(0);
  const [canSwitch, setCanSwitch] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  /** Index of the piece just stamped; the result window is open while set. */
  const [stampedIndex, setStampedIndex] = useState<number | null>(null);
  /** Index of the staff mission just marked done; its window is open while set. */
  const [missionIndex, setMissionIndex] = useState<number | null>(null);
  /** No new scans while a code is being checked or the result window is open. */
  const busyRef = useRef(false);
  /** The code just handled, ignored until `until` so one QR is read once. */
  const lastRef = useRef<{ text: string; until: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    let noteTimer = 0;

    const showNote = (variant: HuntNoteVariant, number?: number) => {
      setNote({ variant, number, key: Date.now() });
      window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => setNote(null), NOTE_MS);
    };

    const settle = (text: string) => {
      busyRef.current = false;
      lastRef.current = { text, until: Date.now() + NOTE_MS };
    };

    const onText = (text: string) => {
      if (busyRef.current) return;
      const last = lastRef.current;
      if (last && last.text === text && Date.now() < last.until) return;

      const token = huntTokenFromQr(text);
      if (!token) {
        showNote("other");
        settle(text);
        return;
      }

      // Ask the server which piece this code is, then stamp right here.
      busyRef.current = true;
      setChecking(true);
      void checkHuntToken(token).then((result) => {
        if (cancelled) return;
        setChecking(false);

        if (result.kind === "mission") {
          const index = missions.findIndex(
            (mission) => mission.id === result.missionId
          );
          if (index < 0) {
            showNote("invalid");
          } else if (addHuntMissionStamp(result.missionId, token) === "new") {
            navigator.vibrate?.(80);
            setNote(null);
            setMissionIndex(index);
            // Stays busy until the result window is closed.
            lastRef.current = { text, until: Number.POSITIVE_INFINITY };
            return;
          } else {
            showNote("missionDone", index + 1);
          }
          settle(text);
          return;
        }

        const item = result.kind === "found" ? items[result.index] : undefined;
        if (result.kind === "found" && item) {
          if (addHuntStamp(item.id, token) === "new") {
            navigator.vibrate?.(80);
            setNote(null);
            setStampedIndex(result.index);
            // Stays busy until the result window is closed.
            lastRef.current = { text, until: Number.POSITIVE_INFINITY };
            return;
          }
          showNote("already", result.index + 1);
        } else {
          showNote(result.kind === "unreachable" ? "unreachable" : "invalid");
        }
        settle(text);
      });
    };

    const start = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setState("unsupported");
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } },
          audio: false,
        });
      } catch (error) {
        if (cancelled) return;
        const name = error instanceof DOMException ? error.name : "";
        setState(
          name === "NotAllowedError" || name === "SecurityError"
            ? "blocked"
            : "unsupported"
        );
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);

      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      const capabilities = track?.getCapabilities?.() as
        | { torch?: boolean }
        | undefined;
      setTorchAvailable(Boolean(capabilities?.torch));
      setTorchOn(false);

      const devices = await navigator.mediaDevices
        .enumerateDevices()
        .catch(() => [] as MediaDeviceInfo[]);
      if (cancelled) return;
      setCanSwitch(
        devices.filter((device) => device.kind === "videoinput").length > 1
      );
      setState("scanning");

      let detector = nativeDetector();
      // The library is only downloaded where the browser has no QR reader.
      let decode = detector ? null : (await import("jsqr")).default;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });

      const tick = async () => {
        if (cancelled) return;
        let text: string | null = null;

        if (
          !busyRef.current &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          context
        ) {
          try {
            const { sx, sy, side } = aimCrop(video);
            const edge = Math.min(side, DECODE_EDGE);
            canvas.width = edge;
            canvas.height = edge;
            context.drawImage(video, sx, sy, side, side, 0, 0, edge, edge);
            if (detector) {
              const codes = await detector.detect(canvas);
              text = closestCode(codes, edge, edge);
            } else if (decode) {
              const frame = context.getImageData(0, 0, edge, edge);
              text =
                decode(frame.data, edge, edge, {
                  inversionAttempts: "dontInvert",
                })?.data ?? null;
            }
          } catch {
            // A built-in reader that fails once is not trusted again.
            if (detector) {
              detector = null;
              decode = (await import("jsqr")).default;
            }
          }
        }

        if (cancelled) return;
        if (text) onText(text);
        timer = window.setTimeout(() => void tick(), SCAN_EVERY_MS);
      };
      void tick();
    };

    void start();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(noteTimer);
      busyRef.current = false;
      stream?.getTracks().forEach((track) => track.stop());
      trackRef.current = null;
    };
  }, [facing, attempt, items, missions]);

  // Keep the page behind still, and let Escape close the camera.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      // While the result window is open, Escape belongs to it.
      if (event.key === "Escape" && stampedIndex === null && missionIndex === null) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, stampedIndex, missionIndex]);

  // Scan line sweeping the frame.
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.to("[data-scan-line]", {
          // From the top inset (14px) to the bottom inset of the frame.
          y: (_index: number, line: HTMLElement) =>
            (line.parentElement?.clientHeight ?? 0) - 31,
          duration: 1.2,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        });
      });
      return () => media.revert();
    },
    { scope: rootRef, dependencies: [state, checking], revertOnUpdate: true }
  );

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
    }
  }

  const failed = state === "blocked" || state === "unsupported";
  const itemIds = items.map((item) => item.id);
  const stampedIds = itemIds.filter((id) => hunt?.stamps[id]);
  const count = stampedIds.length;
  const total = items.length;
  const stampedItem = stampedIndex === null ? undefined : items[stampedIndex];
  const doneMission = missionIndex === null ? undefined : missions[missionIndex];
  const held = hunt ?? EMPTY_HUNT_STATE;
  const missionIds = missions.map((mission) => mission.id);
  const doneIds = missions
    .filter((mission) => isCafeMissionDone(mission, held))
    .map((mission) => mission.id);
  const allDone = missions.length > 0 && doneIds.length === missions.length;

  function scanNext() {
    setStampedIndex(null);
    setMissionIndex(null);
    busyRef.current = false;
    const last = lastRef.current;
    // The same code is probably still in front of the camera.
    if (last) last.until = Date.now() + NOTE_MS;
  }

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="สแกน QR"
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-cafe-deep font-[family-name:var(--font-cafe-thai)] text-cafe-cream"
    >
      <video
        ref={videoRef}
        className={cn(
          "absolute inset-0 size-full object-cover",
          // Front camera is mirrored so moving the code feels natural.
          facing === "user" && "-scale-x-100",
          failed && "hidden"
        )}
        playsInline
        muted
        aria-hidden
      />

      <header className="relative z-10 flex items-center justify-between gap-3 px-4 pt-[max(14px,env(safe-area-inset-top))] pb-3.5">
        <button
          type="button"
          onClick={() => onClose()}
          autoFocus
          aria-label="ปิดกล้อง"
          className={ROUND_BUTTON}
        >
          <svg
            viewBox="0 0 24 24"
            className="size-[22px] fill-none stroke-cafe-cream stroke-[2.2] [stroke-linecap:round]"
            aria-hidden
          >
            <path d="M6 6 L18 18 M18 6 L6 18" />
          </svg>
        </button>
        <p className="text-lg font-bold">สแกน QR</p>
        <p
          className={cn(
            SERIF,
            "min-w-[46px] rounded-full bg-cafe-void/75 px-2.5 pt-1.5 pb-1 text-center text-sm font-bold text-cafe-gold-soft"
          )}
          aria-label={`เก็บแล้ว ${count} จาก ${total} จุด`}
        >
          {count}/{total}
        </p>
      </header>

      {failed ? (
        <div className="relative z-10 flex-1 overflow-y-auto px-5 pt-4 pb-8">
          <div
            className="mx-auto flex size-[120px] items-center justify-center rounded-[22px] border-[3px] border-dashed border-cafe-gold/45"
            aria-hidden
          >
            <svg
              viewBox="0 0 48 48"
              className="size-[58px] fill-none stroke-cafe-gold stroke-[3] [stroke-linecap:round] [stroke-linejoin:round]"
            >
              <path d="M8 14 h32 v24 H8 z M18 14 l3 -6 h6 l3 6" />
              <circle cx="24" cy="26" r="7" />
              <path d="M6 42 L42 6" className="stroke-cafe-wax-light" />
            </svg>
          </div>

          <section className="relative mx-auto mt-7 max-w-md bg-cafe-cream px-[18px] pt-[22px] pb-5 text-cafe-ink shadow-[0_14px_28px_rgba(0,0,0,0.45)]">
            <Pin />
            <h2 className="text-[22px] leading-[1.35] font-bold text-cafe-wax">
              เปิดกล้องในหน้าเว็บไม่ได้
            </h2>
            <p className="mt-2 text-[15px] leading-[1.6] text-cafe-ink-soft">
              {state === "blocked"
                ? "เบราว์เซอร์ยังไม่ได้รับอนุญาตให้ใช้กล้อง"
                : "เบราว์เซอร์นี้เปิดกล้องในหน้าเว็บไม่ได้"}
            </p>
            {state === "blocked" ? (
              <>
                <p className="mt-4 text-[15px] font-semibold">วิธีอนุญาตใช้กล้อง</p>
                <p className="mt-1.5 text-sm leading-[1.7] text-cafe-ink-soft">
                  เปิดการตั้งค่าของเว็บไซต์นี้จากแถบที่อยู่เว็บ
                  หาหัวข้อกล้อง แล้วเลือกอนุญาต จากนั้นกดลองอีกครั้ง
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setState("starting");
                    setAttempt((value) => value + 1);
                  }}
                  className={cn(GOLD_BUTTON, "mt-[18px] min-h-[54px] text-[17px] font-bold shadow-[0_8px_18px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,240,200,0.5)] focus-visible:outline-cafe-ink")}
                >
                  ลองเปิดกล้องอีกครั้ง
                </button>
              </>
            ) : null}
          </section>

          <section className="mx-auto mt-5 max-w-md border-l-[3px] border-cafe-gold bg-cafe-void/85 px-4 py-3.5">
            <p className="text-[15px] font-semibold text-cafe-cream">
              ทางสำรอง: ใช้แอปกล้องของมือถือ
            </p>
            <p className="mt-1 text-sm leading-[1.6] text-cafe-text">
              เปิดแอปกล้อง เล็งที่ QR แล้วแตะลิงก์ที่ขึ้นมา ตราจะเก็บได้เหมือนกัน
              แต่ต้องเปิดใน Safari หรือ Chrome ตัวเดียวกับที่ใช้อยู่ทุกครั้ง
            </p>
          </section>
        </div>
      ) : (
        <>
          <div className="relative z-0 flex flex-1 items-center justify-center">
            <div className="relative size-[min(68vw,280px)] rounded-[14px] shadow-[0_0_0_200vmax_rgba(5,14,11,0.66)]">
              {(
                [
                  "top-0 left-0 rounded-tl-[14px] border-t-[5px] border-l-[5px]",
                  "top-0 right-0 rounded-tr-[14px] border-t-[5px] border-r-[5px]",
                  "bottom-0 left-0 rounded-bl-[14px] border-b-[5px] border-l-[5px]",
                  "right-0 bottom-0 rounded-br-[14px] border-r-[5px] border-b-[5px]",
                ] as const
              ).map((corner) => (
                <span
                  key={corner}
                  className={cn("absolute size-[46px] border-cafe-gold", corner)}
                  aria-hidden
                />
              ))}
              {checking ? (
                <span
                  role="status"
                  className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2.5 border-2 border-cafe-gold bg-cafe-void px-4 py-2.5 text-[15px] font-semibold whitespace-nowrap shadow-[0_10px_24px_rgba(0,0,0,0.5)]"
                >
                  <span
                    className="size-[18px] animate-spin rounded-full border-[3px] border-cafe-gold/30 border-t-cafe-gold motion-reduce:animate-none"
                    aria-hidden
                  />
                  กำลังตรวจ QR…
                </span>
              ) : state === "scanning" ? (
                <span
                  data-scan-line
                  className="absolute inset-x-3.5 top-3.5 h-[3px] rounded-full bg-cafe-gold-soft shadow-[0_0_14px_3px_rgba(227,199,126,0.75)]"
                  aria-hidden
                />
              ) : null}
              <span
                className={cn(
                  SERIF,
                  "absolute -top-[34px] left-1/2 -translate-x-1/2 bg-cafe-cream px-2.5 pt-[3px] pb-px text-[11px] font-bold tracking-[0.16em] whitespace-nowrap text-cafe-gold-deep"
                )}
                aria-hidden
              >
                EVIDENCE FRAME
              </span>
            </div>

            {note ? (
              <HuntNote
                key={note.key}
                variant={note.variant}
                number={note.number}
                className="absolute inset-x-5 bottom-4 mx-auto max-w-md"
              />
            ) : null}
          </div>

          <div className="relative z-10 border-t-[3px] border-cafe-gold bg-cafe-deep px-5 pt-[22px] pb-[max(26px,env(safe-area-inset-bottom))]">
            <div className="mx-auto max-w-md">
              <p className="text-xl leading-[1.35] font-bold" aria-live="polite">
                {state === "starting"
                  ? "กำลังเปิดกล้อง…"
                  : checking
                    ? "เจอ QR แล้ว ถือนิ่งไว้สักครู่"
                    : "เล็งกล้องไปที่ QR หลักฐาน หรือ QR ภารกิจ"}
              </p>
              <p className="mt-1.5 text-sm leading-[1.6] text-cafe-muted">
                ไม่ต้องกดอะไร เจอ QR แล้วระบบจะประทับตราให้เอง
              </p>

              {torchAvailable || canSwitch ? (
                <div
                  className={cn(
                    "mt-[18px] grid gap-2.5",
                    torchAvailable && canSwitch ? "grid-cols-2" : "grid-cols-1"
                  )}
                >
                  {torchAvailable ? (
                    <button
                      type="button"
                      aria-pressed={torchOn}
                      onClick={() => void toggleTorch()}
                      className={OUTLINE_BUTTON}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
                        aria-hidden
                      >
                        <path d="M7 2 h10 l-2 6 h-6 z M9 8 v13 h6 V8 M12 12 v3" />
                      </svg>
                      {torchOn ? "ปิดไฟฉาย" : "เปิดไฟฉาย"}
                    </button>
                  ) : null}
                  {canSwitch ? (
                    <button
                      type="button"
                      onClick={() => {
                        setState("starting");
                        setFacing((value) =>
                          value === "environment" ? "user" : "environment"
                        );
                      }}
                      className={OUTLINE_BUTTON}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
                        aria-hidden
                      >
                        <path d="M4 7 h16 v12 H4 z M9 7 l1.5 -3 h3 L15 7" />
                        <circle cx="12" cy="13" r="3.5" />
                      </svg>
                      สลับกล้อง
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </>
      )}
      {stampedItem && stampedIndex !== null ? (
        <HuntStampModal
          item={stampedItem}
          index={stampedIndex}
          stampedIds={stampedIds}
          itemIds={itemIds}
          allDone={allDone}
          onPrimary={() =>
            count === total ? onClose(allDone ? "form" : "case") : scanNext()
          }
          onBook={() => onClose()}
        />
      ) : null}
      {doneMission && missionIndex !== null ? (
        <HuntMissionModal
          mission={doneMission}
          index={missionIndex}
          doneIds={doneIds}
          missionIds={missionIds}
          primaryLabel={allDone ? "กรอกชื่อลุ้นรับรางวัล" : "ดูแฟ้มภารกิจ"}
          onPrimary={() => onClose(allDone ? "form" : "case")}
          secondaryLabel={allDone ? undefined : "สแกน QR ต่อ"}
          onSecondary={scanNext}
          onDismiss={() => onClose(allDone ? "form" : "case")}
        />
      ) : null}
    </div>
  );
}
