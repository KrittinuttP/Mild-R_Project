"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, ChevronLeft, PartyPopper, SkipForward, X, XCircle } from "lucide-react";

import { REVIEW_FOCUS, REVIEW_TONE } from "@/components/admin/review/ReviewSelectBar";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Outcome = "approved" | "rejected";

type ReviewFocusModeProps<T> = {
  open: boolean;
  title: string;
  /** Snapshot of the queue when focus mode opened. */
  items: T[];
  getId: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  /** What approving does, shown under the buttons. */
  approveNote: string;
  /** What rejecting does; shown again in the confirm step. */
  rejectNote: string;
  /** Approve right away (the page shows an undo toast). Resolve false on failure. */
  onApprove: (item: T) => Promise<boolean>;
  /** Runs only after the inline confirm step. Resolve false on failure. */
  onReject: (item: T) => Promise<boolean>;
  onClose: () => void;
  /** The page's undo toast, drawn inside the dialog so it stays clickable. */
  toast?: ReactNode;
};

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="hidden h-5 min-w-5 items-center justify-center rounded bg-black/30 px-1 font-sans text-[10px] text-r-text-3 ring-1 ring-r-line md:inline-flex">
      {children}
    </kbd>
  );
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

/**
 * One item at a time, full screen. A = approve now, R = reject (asks once more), → skip, ← back.
 * Approve runs at once because the page offers an undo; reject keeps a confirm step.
 */
export function ReviewFocusMode<T>({
  open,
  title,
  items,
  getId,
  renderItem,
  approveNote,
  rejectNote,
  onApprove,
  onReject,
  onClose,
  toast,
}: ReviewFocusModeProps<T>) {
  const [done, setDone] = useState<Record<string, Outcome>>({});
  const [index, setIndex] = useState(0);
  const [confirmReject, setConfirmReject] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const queue = useMemo(() => items.filter((item) => !done[getId(item)]), [items, done, getId]);
  const position = queue.length === 0 ? 0 : Math.min(index, queue.length - 1);
  const current = queue[position] ?? null;
  const reviewed = items.length - queue.length;

  function move(step: number) {
    if (busy || queue.length === 0) return;
    setConfirmReject(false);
    setError(null);
    setIndex((value) => (Math.min(value, queue.length - 1) + step + queue.length) % queue.length);
  }

  async function approve() {
    if (!current || busy) return;
    setConfirmReject(false);
    setBusy(true);
    setError(null);
    const ok = await onApprove(current);
    setBusy(false);
    if (!ok) {
      setError("อนุมัติไม่สำเร็จ ลองใหม่อีกครั้ง");
      return;
    }
    setDone((value) => ({ ...value, [getId(current)]: "approved" }));
  }

  async function reject() {
    if (!current || busy) return;
    if (!confirmReject) {
      setConfirmReject(true);
      return;
    }
    setBusy(true);
    setError(null);
    const ok = await onReject(current);
    setBusy(false);
    setConfirmReject(false);
    if (!ok) {
      setError("ปฏิเสธไม่สำเร็จ ลองใหม่อีกครั้ง");
      return;
    }
    setDone((value) => ({ ...value, [getId(current)]: "rejected" }));
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "a") {
        event.preventDefault();
        void approve();
      } else if (key === "r") {
        event.preventDefault();
        void reject();
      } else if (key === "enter" && confirmReject) {
        event.preventDefault();
        void reject();
      } else if (key === "arrowright" || key === "j") {
        event.preventDefault();
        move(1);
      } else if (key === "arrowleft" || key === "k") {
        event.preventDefault();
        move(-1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const approvedCount = Object.values(done).filter((value) => value === "approved").length;
  const rejectedCount = reviewed - approvedCount;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return;
        if (confirmReject) {
          // Esc first leaves the reject confirm step, then closes.
          setConfirmReject(false);
          return;
        }
        if (!busy) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/80"
        className="top-0 left-0 flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-r-bg p-0 text-r-text ring-0 sm:max-w-none"
      >
        <header className="flex h-14 flex-none items-center gap-3 border-b border-r-line px-4 sm:px-6">
          <DialogTitle className="min-w-0 flex-1 truncate text-sm font-semibold text-r-text">{title}</DialogTitle>
          <span className="text-xs text-r-text-3 tabular-nums">
            {queue.length > 0 ? `ใบที่ ${position + 1} / ${queue.length} · ตรวจแล้ว ${reviewed}` : `ตรวจแล้ว ${reviewed}`}
          </span>
          <button
            type="button"
            onClick={() => !busy && onClose()}
            aria-label="ออกจากโหมดตรวจทีละใบ"
            className={cn("flex size-10 items-center justify-center rounded-full text-r-text-3 hover:text-r-text", REVIEW_FOCUS)}
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div aria-hidden className="h-0.5 flex-none bg-r-line">
          <div className="h-full bg-r-acc transition-[width]" style={{ width: `${items.length ? (reviewed / items.length) * 100 : 0}%` }} />
        </div>

        {current ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              <div className="mx-auto max-w-3xl">{renderItem(current)}</div>
            </div>

            <footer className="flex-none border-t border-r-line bg-black/20 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6">
              <div className="mx-auto max-w-3xl">
                {confirmReject ? (
                  <p role="alert" className="mb-2.5 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-100 ring-1 ring-red-500/30">
                    {rejectNote} กด “ยืนยันปฏิเสธ” (หรือ R / Enter อีกครั้ง) · Esc เพื่อยกเลิก
                  </p>
                ) : error ? (
                  <p role="alert" className="mb-2.5 text-xs text-red-200">
                    {error}
                  </p>
                ) : (
                  <p className="mb-2.5 text-xs text-r-text-3">{approveNote}</p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => move(-1)}
                    disabled={busy || queue.length < 2}
                    aria-label="ใบก่อนหน้า"
                    className={cn("inline-flex h-12 items-center gap-1 rounded-xl px-3 text-sm ring-1 ring-inset disabled:opacity-40", REVIEW_TONE.neutral, REVIEW_FOCUS)}
                  >
                    <ChevronLeft className="size-4" aria-hidden />
                    <Kbd>←</Kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => void reject()}
                    disabled={busy}
                    className={cn(
                      "inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold ring-1 ring-inset disabled:opacity-50",
                      confirmReject ? "bg-red-500/30 text-red-50 ring-red-400/70" : REVIEW_TONE.reject,
                      REVIEW_FOCUS
                    )}
                  >
                    <XCircle className="size-4" aria-hidden />
                    {confirmReject ? "ยืนยันปฏิเสธ" : "ปฏิเสธ"}
                    <Kbd>R</Kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => void approve()}
                    disabled={busy}
                    className={cn(
                      "inline-flex h-12 flex-[1.4] items-center justify-center gap-2 rounded-xl bg-r-acc text-sm font-semibold text-r-on-acc transition hover:brightness-110 disabled:opacity-50",
                      REVIEW_FOCUS
                    )}
                  >
                    <CheckCircle2 className="size-4" aria-hidden />
                    {busy && !confirmReject ? "กำลังบันทึก…" : "อนุมัติ"}
                    <kbd className="hidden h-5 min-w-5 items-center justify-center rounded bg-black/15 px-1 font-sans text-[10px] md:inline-flex">A</kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => move(1)}
                    disabled={busy || queue.length < 2}
                    aria-label="ข้ามไปใบถัดไป"
                    className={cn("inline-flex h-12 items-center gap-1 rounded-xl px-3 text-sm ring-1 ring-inset disabled:opacity-40", REVIEW_TONE.neutral, REVIEW_FOCUS)}
                  >
                    <SkipForward className="size-4" aria-hidden />
                    <Kbd>→</Kbd>
                  </button>
                </div>
              </div>
            </footer>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <PartyPopper className="size-10 text-r-acc" aria-hidden />
            <p className="text-lg font-semibold text-r-text">ตรวจครบแล้ว</p>
            <p className="text-sm text-r-text-2">
              อนุมัติ {approvedCount} · ปฏิเสธ {rejectedCount}
            </p>
            <button
              type="button"
              onClick={onClose}
              className={cn("mt-2 inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold ring-1 ring-inset", REVIEW_TONE.neutral, REVIEW_FOCUS)}
            >
              กลับไปที่รายการ
            </button>
          </div>
        )}

        {toast ? <div className="pointer-events-none absolute inset-x-0 bottom-28 flex justify-center px-4">{toast}</div> : null}
      </DialogContent>
    </Dialog>
  );
}
