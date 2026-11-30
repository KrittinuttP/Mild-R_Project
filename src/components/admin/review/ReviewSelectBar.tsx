"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

export const REVIEW_FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

/** Shared look for approve / reject / hide buttons in the bar and on cards. */
export const REVIEW_TONE = {
  approve: "bg-r-acc/15 text-r-acc ring-r-acc/40 hover:bg-r-acc/25",
  reject: "bg-red-500/10 text-red-200 ring-red-500/40 hover:bg-red-500/20",
  neutral: "bg-white/[0.04] text-r-text-2 ring-r-line hover:bg-white/[0.08] hover:text-r-text",
  danger: "text-red-300/80 ring-transparent hover:bg-red-500/15 hover:text-red-200",
} as const;

export type ReviewTone = keyof typeof REVIEW_TONE;

/**
 * Bar that appears while cards are selected: "เลือก n รายการ" + the bulk actions for this tab.
 * Sits above the phone tab bar and the toast.
 */
export function ReviewSelectBar({
  count,
  total,
  onSelectAll,
  onClear,
  children,
}: {
  count: number;
  total: number;
  onSelectAll: () => void;
  onClear: () => void;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[76px] z-40 flex justify-center px-3 md:bottom-6">
      <div
        role="toolbar"
        aria-label="จัดการรายการที่เลือก"
        className="pointer-events-auto flex w-full max-w-2xl flex-wrap items-center gap-2 rounded-2xl bg-[var(--r-panel)] px-3 py-2.5 shadow-2xl ring-1 ring-r-line sm:flex-nowrap sm:px-4"
      >
        <button
          type="button"
          onClick={onClear}
          aria-label="ยกเลิกที่เลือก"
          className={cn("flex size-9 flex-none items-center justify-center rounded-full text-r-text-3 hover:text-r-text", REVIEW_FOCUS)}
        >
          <X className="size-4" aria-hidden />
        </button>
        <p className="min-w-0 flex-1 text-sm text-r-text">
          เลือก <span className="font-semibold tabular-nums">{count}</span> รายการ
          {count < total ? (
            <button
              type="button"
              onClick={onSelectAll}
              className={cn("ml-2 rounded text-xs text-r-text-3 underline underline-offset-4 hover:text-r-text", REVIEW_FOCUS)}
            >
              เลือกทั้งหมด {total}
            </button>
          ) : null}
        </p>
        <div className="flex w-full gap-2 sm:w-auto">{children}</div>
      </div>
    </div>
  );
}

export function ReviewButton({
  tone,
  onClick,
  disabled,
  icon,
  label,
  className,
  title,
}: {
  tone: ReviewTone;
  onClick: () => void;
  disabled?: boolean;
  icon: ReactNode;
  label: string;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold ring-1 ring-inset transition disabled:opacity-50 sm:flex-none",
        REVIEW_TONE[tone],
        REVIEW_FOCUS,
        className
      )}
    >
      {icon}
      {label}
    </button>
  );
}

/** Square icon button for a card; the label is the tooltip and the accessible name. */
export function ReviewIconButton({
  tone,
  onClick,
  disabled,
  icon,
  label,
  showLabel,
}: {
  tone: ReviewTone;
  onClick: () => void;
  disabled?: boolean;
  icon: ReactNode;
  label: string;
  /** Also show the label next to the icon from `sm` up. */
  showLabel?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl text-sm ring-1 ring-inset transition disabled:opacity-50",
        showLabel ? "px-2.5 sm:px-3.5" : "px-2.5",
        REVIEW_TONE[tone],
        REVIEW_FOCUS
      )}
    >
      {icon}
      {showLabel ? <span className="hidden font-semibold sm:inline">{label}</span> : null}
    </button>
  );
}

/** Round tick in a card's corner for multi-select. */
export function ReviewCheck({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label
      className={cn(
        "flex size-10 flex-none cursor-pointer items-center justify-center rounded-full",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-r-acc"
      )}
    >
      <input type="checkbox" checked={checked} onChange={onChange} aria-label={label} className="peer sr-only" />
      <span
        aria-hidden
        className={cn(
          "flex size-6 items-center justify-center rounded-full ring-[1.5px] ring-inset transition",
          checked ? "bg-r-acc text-r-on-acc ring-r-acc" : "bg-black/30 ring-r-text-3/70"
        )}
      >
        {checked ? (
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
          </svg>
        ) : null}
      </span>
    </label>
  );
}
