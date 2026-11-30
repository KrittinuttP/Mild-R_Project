"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Undo2, X } from "lucide-react";

import { cn } from "@/lib/utils";

const SHOW_MS = 8_000;

type UndoToastState = {
  id: number;
  message: string;
  /** Label of the reverse step, e.g. "ซ่อนจากหน้าเว็บ". Only for actions that can be reversed. */
  undoLabel?: string;
  onUndo?: () => Promise<void> | void;
};

/** One toast at a time: what just happened + (when it can be reversed) a button to reverse it. */
export function useUndoToast() {
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const [busy, setBusy] = useState(false);
  const counter = useRef(0);

  useEffect(() => {
    if (!toast || busy) return;
    const timer = window.setTimeout(() => setToast((current) => (current?.id === toast.id ? null : current)), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [toast, busy]);

  const show = useCallback((message: string, undo?: { label: string; run: () => Promise<void> | void }) => {
    counter.current += 1;
    setToast({ id: counter.current, message, undoLabel: undo?.label, onUndo: undo?.run });
  }, []);

  const dismiss = useCallback(() => setToast(null), []);

  async function undo() {
    if (!toast?.onUndo || busy) return;
    setBusy(true);
    try {
      await toast.onUndo();
    } finally {
      setBusy(false);
      setToast(null);
    }
  }

  const node = toast ? (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-[var(--r-panel)] px-4 py-3 text-sm text-r-text shadow-2xl ring-1 ring-r-line"
    >
      <CheckCircle2 className="size-4 flex-none text-r-acc" aria-hidden />
      <span className="min-w-0 flex-1">{toast.message}</span>
      {toast.onUndo && toast.undoLabel ? (
        <button
          type="button"
          onClick={() => void undo()}
          disabled={busy}
          className={cn(
            "inline-flex h-8 flex-none items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-r-acc ring-1 ring-r-acc/40 ring-inset transition hover:bg-r-acc/10 disabled:opacity-60",
            "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc"
          )}
        >
          <Undo2 className="size-3.5" aria-hidden />
          {busy ? "กำลังทำ…" : toast.undoLabel}
        </button>
      ) : null}
      <button
        type="button"
        onClick={dismiss}
        aria-label="ปิด"
        className="flex size-8 flex-none items-center justify-center rounded-full text-r-text-3 hover:text-r-text"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  ) : null;

  return { show, dismiss, node };
}

/** Fixed spot for the toast: above the phone tab bar, bottom-centre on larger screens. */
export function ToastDock({ children, raised }: { children: React.ReactNode; raised?: boolean }) {
  if (!children) return null;
  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4",
        raised ? "bottom-[156px] md:bottom-24" : "bottom-[84px] md:bottom-6"
      )}
    >
      {children}
    </div>
  );
}
