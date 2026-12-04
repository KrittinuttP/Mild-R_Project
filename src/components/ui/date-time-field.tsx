"use client";

import { useId, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { DayPicker } from "@daypicker/react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Date / date-time picker for team pages: the field shows `yyyy/mm/dd HH:mm`,
 * the popover is a DayPicker calendar plus hour/minute selects.
 *
 * Values in and out are the same strings `<input type="datetime-local">` and
 * `<input type="date">` use ("2026-12-06T15:30" / "2026-12-06", "" = empty),
 * so a native input can be swapped for this without touching the data.
 * Times are wall-clock values; the caller decides the time zone (Bangkok).
 */

export type DateTimeFieldMode = "datetime" | "date";

type Props = {
  value: string;
  onChange: (value: string) => void;
  mode?: DateTimeFieldMode;
  disabled?: boolean;
  /** Shown when empty. Defaults to the format. */
  placeholder?: string;
  /** Minutes in the minute list. A saved value off the step is still listed. */
  minuteStep?: number;
  /** Label for screen readers when the field has no visible <label>. */
  "aria-label"?: string;
  className?: string;
};

type Parts = { y: number; m: number; d: number; hh: number; mm: number };

const VALUE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (n: number) => String(n).padStart(2, "0");

function parseValue(value: string): Parts | null {
  const match = VALUE_RE.exec(value);
  if (!match) return null;
  const [, y, m, d, hh = "00", mm = "00"] = match;
  return { y: Number(y), m: Number(m), d: Number(d), hh: Number(hh), mm: Number(mm) };
}

function formatValue(parts: Parts, mode: DateTimeFieldMode) {
  const date = `${parts.y}-${pad(parts.m)}-${pad(parts.d)}`;
  return mode === "date" ? date : `${date}T${pad(parts.hh)}:${pad(parts.mm)}`;
}

/** What the field shows: 2026/12/06 15:30 */
function displayValue(parts: Parts, mode: DateTimeFieldMode) {
  const date = `${parts.y}/${pad(parts.m)}/${pad(parts.d)}`;
  return mode === "date" ? date : `${date} ${pad(parts.hh)}:${pad(parts.mm)}`;
}

/** Calendar days are local Date objects; only their y/m/d are read back. */
const toDate = (p: Pick<Parts, "y" | "m" | "d">) => new Date(p.y, p.m - 1, p.d);

function todayParts(): Parts {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate(), hh: 0, mm: 0 };
}

const SELECT =
  "h-9 rounded-lg bg-white/5 px-2 text-sm text-r-text ring-1 ring-white/10 [color-scheme:dark] focus:outline-none focus:ring-r-acc";
const NAV_BUTTON =
  "inline-flex size-9 items-center justify-center rounded-lg text-r-text-2 hover:bg-white/10 hover:text-r-text";

export function DateTimeField({
  value,
  onChange,
  mode = "datetime",
  disabled = false,
  placeholder,
  minuteStep = 5,
  "aria-label": ariaLabel,
  className,
}: Props) {
  const parts = parseValue(value);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Parts | null>(parts);
  const [month, setMonth] = useState(() => toDate(parts ?? todayParts()));
  const headingId = useId();

  function handleOpenChange(next: boolean) {
    if (next) {
      // Start from the saved value every time the popover opens.
      const current = parseValue(value);
      setDraft(current);
      setMonth(toDate(current ?? todayParts()));
    }
    setOpen(next);
  }

  function shiftMonth(step: number) {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + step, 1));
  }

  function pickDay(day: Date | undefined) {
    if (!day) return;
    setDraft((d) => ({
      y: day.getFullYear(),
      m: day.getMonth() + 1,
      d: day.getDate(),
      hh: d?.hh ?? 0,
      mm: d?.mm ?? 0,
    }));
  }

  function setTime(key: "hh" | "mm", next: number) {
    setDraft((d) => ({ ...(d ?? todayParts()), [key]: next }));
  }

  function apply() {
    if (draft) onChange(formatValue(draft, mode));
    setOpen(false);
  }

  function clear() {
    onChange("");
    setOpen(false);
  }

  const minutes = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => i * minuteStep);
  if (draft && !minutes.includes(draft.mm)) minutes.push(draft.mm);
  minutes.sort((a, b) => a - b);

  const emptyText = placeholder ?? (mode === "date" ? "yyyy/mm/dd" : "yyyy/mm/dd --:--");

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          "flex min-h-11 w-full items-center gap-2 rounded-xl bg-white/5 px-3 text-left text-sm ring-1 ring-white/10 hover:bg-white/[0.08] focus:outline-none focus-visible:ring-r-acc disabled:cursor-not-allowed disabled:opacity-50 data-[popup-open]:ring-r-pri/60",
          className
        )}
      >
        <CalendarDays className="size-4 shrink-0 text-r-text-2" aria-hidden />
        <span className={cn("font-mono tabular-nums", parts ? "text-r-text" : "text-r-text-3")}>
          {parts ? displayValue(parts, mode) : emptyText}
        </span>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Positioner
          sideOffset={8}
          align="start"
          // Bottom room keeps the popup clear of the admin phone tab bar (68px).
          collisionPadding={{ top: 8, right: 8, bottom: 80, left: 8 }}
          className="z-50"
        >
          <Popover.Popup
            aria-labelledby={headingId}
            className="w-[19rem] rounded-2xl bg-[var(--r-panel)] p-3 text-r-text shadow-2xl ring-1 ring-white/10 outline-none"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => shiftMonth(-1)} className={NAV_BUTTON} aria-label="เดือนก่อน">
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <p id={headingId} className="text-sm font-semibold" aria-live="polite">
                {MONTHS[month.getMonth()]} {month.getFullYear()}
              </p>
              <button type="button" onClick={() => shiftMonth(1)} className={NAV_BUTTON} aria-label="เดือนถัดไป">
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>

            <DayPicker
              mode="single"
              month={month}
              onMonthChange={setMonth}
              selected={draft ? toDate(draft) : undefined}
              onSelect={pickDay}
              hideNavigation
              showOutsideDays
              fixedWeeks
              weekStartsOn={0}
              formatters={{ formatWeekdayName: (day) => WEEKDAYS[day.getDay()] }}
              classNames={{
                root: "mt-2",
                months: "",
                month: "",
                month_caption: "sr-only",
                month_grid: "w-full border-collapse",
                weekdays: "",
                weekday: "pb-1 text-center text-xs font-normal text-r-text-3",
                week: "",
                day: "p-0.5 text-center",
                day_button:
                  "inline-flex size-9 items-center justify-center rounded-lg text-sm tabular-nums hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-r-acc",
                selected: "[&>button]:bg-r-pri/20 [&>button]:font-semibold [&>button]:text-r-text [&>button]:ring-1 [&>button]:ring-r-pri/70",
                today: "[&>button]:text-r-acc [&>button]:underline [&>button]:underline-offset-4",
                outside: "[&>button]:text-r-text-3/50",
                disabled: "[&>button]:opacity-40",
              }}
            />

            <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
              {mode === "datetime" ? (
                <>
                  <Clock className="size-4 shrink-0 text-r-text-2" aria-hidden />
                  <select
                    aria-label="ชั่วโมง"
                    value={draft?.hh ?? 0}
                    onChange={(e) => setTime("hh", Number(e.target.value))}
                    className={SELECT}
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {pad(h)}
                      </option>
                    ))}
                  </select>
                  <span className="text-r-text-3">:</span>
                  <select
                    aria-label="นาที"
                    value={draft?.mm ?? 0}
                    onChange={(e) => setTime("mm", Number(e.target.value))}
                    className={SELECT}
                  >
                    {minutes.map((m) => (
                      <option key={m} value={m}>
                        {pad(m)}
                      </option>
                    ))}
                  </select>
                </>
              ) : null}
              <span className="flex-1" />
              <button
                type="button"
                onClick={clear}
                className="h-9 rounded-full px-3 text-sm text-r-text-2 hover:bg-white/10 hover:text-r-text"
              >
                ล้าง
              </button>
              <button
                type="button"
                onClick={apply}
                disabled={!draft}
                className="h-9 rounded-full bg-r-pri px-4 text-sm font-semibold text-r-on-pri hover:brightness-110 disabled:opacity-50"
              >
                ตกลง
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
