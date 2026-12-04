"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Download, ExternalLink, Lock, LockOpen, Search, Trophy } from "lucide-react";

import { AdminConfirmDialog } from "@/components/admin/AdminConfirmDialog";
import { ThaiPhrases } from "@/components/common/ThaiPhrases";
import { DateTimeField } from "@/components/ui/date-time-field";
import { ADMIN_LUCKY_DRAW_LOGIN } from "@/lib/admin-next";
import {
  bangkokInputToIso,
  formatBangkokTime,
  hasDrawNumber,
  isoToBangkokInput,
} from "@/lib/lucky-draw";
import type { LuckyDrawAdminEntry } from "@/lib/lucky-draw-store";
import { R_EYEBROW_CLASS, R_PILL_ACTIVE_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";

const PAGE_PATH = "/admin/lucky-draw";
const WHEEL_URL = "https://wheelofnames.com/";
const PRIZE_DEFAULT = "Acrylic Standee 16 cm";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white/5 px-4 text-sm text-r-text ring-1 ring-white/10 hover:bg-white/10 disabled:opacity-50";
const FIELD =
  "min-h-11 w-full rounded-xl bg-white/5 px-3 text-sm text-r-text ring-1 ring-white/10 [color-scheme:dark] focus:outline-none focus:ring-r-acc";
const CARD = "rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/10";

type Props = {
  campaign: string;
  title: string;
  drawAt: string;
  initialEntries: LuckyDrawAdminEntry[];
  loadError: string | null;
  /** Bangkok `datetime-local` values from the URL ("" = open). */
  initialFrom: string;
  initialTo: string;
  /** Bangkok time the list was locked, "" = not locked. */
  initialLockedAt: string;
};

type Dialog =
  | { kind: "win"; entry: LuckyDrawAdminEntry; no: number }
  | { kind: "voidWinner"; entry: LuckyDrawAdminEntry }
  | null;

function pageHref(params: { from?: string; to?: string; locked?: string }) {
  const query = new URLSearchParams();
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.locked) query.set("locked", params.locked);
  const text = query.toString();
  return text ? `${PAGE_PATH}?${text}` : PAGE_PATH;
}

function contactText(entry: LuckyDrawAdminEntry) {
  return entry.contactChannel === "x" ? `X @${entry.contactHandle}` : `Discord ${entry.contactHandle}`;
}

/** One line for the wheel: the name must not break the line. */
function wheelName(name: string) {
  return name.replace(/\s+/g, " ").trim();
}

function csvCell(value: string) {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

const STATUS_LABEL: Record<LuckyDrawAdminEntry["status"], string> = {
  entered: "มีสิทธิ์",
  void: "void",
  won: "ผู้ชนะ",
};

/** /admin/lucky-draw · list hunt entries by time, lock the list, send "#n name" to the wheel, record the winner. */
export function AdminLuckyDrawClient({
  campaign,
  title,
  drawAt,
  initialEntries,
  loadError,
  initialFrom,
  initialTo,
  initialLockedAt,
}: Props) {
  const router = useRouter();
  const [entries, setEntries] = useState(initialEntries);
  const [fromInput, setFromInput] = useState(initialFrom);
  const [toInput, setToInput] = useState(initialTo);
  const [error, setError] = useState<string | null>(loadError);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [wheelText, setWheelText] = useState<string | null>(null);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [numberInput, setNumberInput] = useState("");
  const [numberError, setNumberError] = useState<string | null>(null);
  const [prizeLabel, setPrizeLabel] = useState(PRIZE_DEFAULT);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  // A new URL (search / lock) renders the page again with a fresh list; adopt it (render-time reset, no effect).
  const [seen, setSeen] = useState({ initialEntries, initialFrom, initialTo, loadError });
  if (
    seen.initialEntries !== initialEntries ||
    seen.initialFrom !== initialFrom ||
    seen.initialTo !== initialTo ||
    seen.loadError !== loadError
  ) {
    setSeen({ initialEntries, initialFrom, initialTo, loadError });
    setEntries(initialEntries);
    setFromInput(initialFrom);
    setToInput(initialTo);
    setError(loadError);
    setWheelText(null);
    setCopyNote(null);
  }

  const locked = initialLockedAt !== "";

  const numbers = useMemo(() => {
    const map = new Map<string, number>();
    let next = 0;
    for (const entry of entries) if (hasDrawNumber(entry)) map.set(entry.id, ++next);
    return map;
  }, [entries]);

  const counts = useMemo(() => {
    const entered = entries.filter((e) => e.status === "entered");
    return {
      all: entries.length,
      entered: entered.length,
      x: entered.filter((e) => e.contactChannel === "x").length,
      discord: entered.filter((e) => e.contactChannel === "discord").length,
      void: entries.filter((e) => e.status === "void").length,
    };
  }, [entries]);

  const winner = entries.find((e) => e.status === "won") ?? null;
  const pastWinners = entries.filter((e) => e.status === "void" && e.drawnAt !== null);

  function go(href: string) {
    router.replace(href, { scroll: false });
  }

  function search() {
    setError(null);
    if (fromInput && toInput && fromInput > toInput) {
      setError("เวลาเริ่มต้องไม่เกินเวลาสิ้นสุด");
      return;
    }
    go(pageHref({ from: fromInput, to: toInput }));
  }

  function clearRange() {
    setError(null);
    go(pageHref({}));
  }

  function lock() {
    setError(null);
    if (fromInput !== initialFrom || toInput !== initialTo) {
      setError("กดค้นหาช่วงเวลาที่เลือกก่อน แล้วค่อยล็อก");
      return;
    }
    if (counts.entered === 0) {
      setError("ยังไม่มีรายชื่อที่มีสิทธิ์สุ่มในช่วงนี้");
      return;
    }
    go(pageHref({ from: initialFrom, to: initialTo, locked: isoToBangkokInput(new Date().toISOString()) }));
  }

  function unlock() {
    setError(null);
    if (winner) {
      setError("มีผู้ชนะแล้ว ปลดล็อกไม่ได้ ถ้าจะเปลี่ยนให้ void ผู้ชนะก่อน");
      return;
    }
    go(pageHref({ from: initialFrom, to: initialTo }));
  }

  async function sendStatus(entry: LuckyDrawAdminEntry, status: "void" | "entered") {
    const res = await fetch("/api/admin/lucky-draw", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: entry.id, status }),
    });
    if (res.status === 401) {
      router.replace(ADMIN_LUCKY_DRAW_LOGIN);
      return null;
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; entry?: LuckyDrawAdminEntry };
    if (!res.ok || !data.entry) throw new Error(data.error ?? "อัปเดตไม่สำเร็จ");
    return data.entry;
  }

  async function toggleVoid(entry: LuckyDrawAdminEntry) {
    setError(null);
    setBusyId(entry.id);
    try {
      const updated = await sendStatus(entry, entry.status === "void" ? "entered" : "void");
      if (updated) setEntries((list) => list.map((e) => (e.id === updated.id ? updated : e)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "เชื่อมต่อไม่ได้ กรุณาลองใหม่");
    } finally {
      setBusyId(null);
    }
  }

  async function copyForWheel() {
    setCopyNote(null);
    if (!locked) {
      setCopyNote("ล็อกรายชื่อก่อนคัดลอก");
      return;
    }
    const lines = entries
      .filter((e) => e.status === "entered")
      .map((e) => `#${numbers.get(e.id)} ${wheelName(e.contactName)}`);
    const text = lines.join("\n");
    setWheelText(text);
    try {
      await navigator.clipboard.writeText(text);
      setCopyNote(`คัดลอกแล้ว ${lines.length} บรรทัด วางในช่อง Entries ของวงล้อได้เลย`);
    } catch {
      setCopyNote("คัดลอกอัตโนมัติไม่ได้ ให้เลือกข้อความด้านล่างแล้วคัดลอกเอง");
    }
  }

  function downloadCsv() {
    const header = ["no", "name", "channel", "handle", "sent_at_bangkok", "status"];
    const rows = entries.map((e) => [
      numbers.has(e.id) ? String(numbers.get(e.id)) : "",
      e.contactName,
      e.contactChannel,
      e.contactHandle,
      formatBangkokTime(e.createdAt),
      e.status,
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${campaign}-entries.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function pickNumber() {
    setNumberError(null);
    if (!locked) {
      setNumberError("ล็อกรายชื่อก่อน");
      return;
    }
    if (winner) {
      setNumberError("มีผู้ชนะแล้ว ถ้าจะเปลี่ยนให้ void ผู้ชนะก่อน");
      return;
    }
    if (!prizeLabel.trim()) {
      setNumberError("ใส่ชื่อรางวัลก่อน");
      return;
    }
    const no = Number.parseInt(numberInput.replace(/^#/, ""), 10);
    const entry = entries.find((e) => numbers.get(e.id) === no);
    if (!Number.isInteger(no) || !entry) {
      setNumberError("ไม่มีลำดับนี้ในรายชื่อที่ล็อกไว้");
      return;
    }
    if (entry.status !== "entered") {
      setNumberError(`#${no} ไม่มีสิทธิ์แล้ว ให้หมุนวงล้อใหม่`);
      return;
    }
    setDialogError(null);
    setDialog({ kind: "win", entry, no });
  }

  async function confirmDialog() {
    if (!dialog) return;
    setDialogBusy(true);
    setDialogError(null);
    try {
      if (dialog.kind === "win") {
        const res = await fetch("/api/admin/lucky-draw", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: dialog.entry.id,
            prizeLabel: prizeLabel.trim(),
            from: bangkokInputToIso(initialFrom),
            to: bangkokInputToIso(initialTo, true),
          }),
        });
        if (res.status === 401) {
          router.replace(ADMIN_LUCKY_DRAW_LOGIN);
          return;
        }
        const data = (await res.json().catch(() => ({}))) as { error?: string; entry?: LuckyDrawAdminEntry };
        if (!res.ok || !data.entry) throw new Error(data.error ?? "บันทึกไม่สำเร็จ");
        const updated = data.entry;
        setEntries((list) => list.map((e) => (e.id === updated.id ? updated : e)));
        setNumberInput("");
      } else {
        const updated = await sendStatus(dialog.entry, "void");
        if (!updated) return;
        setEntries((list) => list.map((e) => (e.id === updated.id ? updated : e)));
      }
      setDialog(null);
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "เชื่อมต่อไม่ได้ กรุณาลองใหม่");
    } finally {
      setDialogBusy(false);
    }
  }

  return (
    <div className="relative mx-auto max-w-6xl">
      <header>
        <p className={R_EYEBROW_CLASS}>Lucky draw</p>
        <h1 className="mt-1.5 font-[family-name:var(--font-display)] text-3xl text-r-text sm:text-4xl">
          <ThaiPhrases text={`สุ่ม|รางวัล · ${title}`} />
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-r-text-2/75">
          <ThaiPhrases text={`ประกาศผล ${drawAt} · ช่องทาง|ติดต่อ|จะเห็นเต็ม|เฉพาะ|ของผู้ชนะ ห้ามเปิด|หน้านี้|บนสตรีม`} />
        </p>
      </header>

      {/* Time range */}
      <section className={cn(CARD, "mt-6")} aria-label="ค้นหาตามช่วงเวลา">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <label className="block text-xs text-r-text-3">
            ส่งตั้งแต่ (เวลาไทย)
            <DateTimeField
              value={fromInput}
              disabled={locked}
              onChange={setFromInput}
              className="mt-1.5"
            />
          </label>
          <label className="block text-xs text-r-text-3">
            ถึง (รวมนาทีนั้น)
            <DateTimeField
              value={toInput}
              disabled={locked}
              onChange={setToInput}
              className="mt-1.5"
            />
          </label>
          <button type="button" disabled={locked} onClick={search} className={BUTTON}>
            <Search className="size-4" aria-hidden />
            ค้นหา
          </button>
          <button type="button" disabled={locked || (!initialFrom && !initialTo)} onClick={clearRange} className={BUTTON}>
            ทั้งหมด
          </button>
        </div>
        <p className="mt-2 text-xs text-r-text-3">
          {initialFrom || initialTo
            ? `แสดง ${initialFrom ? formatBangkokTime(bangkokInputToIso(initialFrom) ?? "") : "ตั้งแต่แรก"} – ${
                initialTo ? formatBangkokTime(bangkokInputToIso(initialTo) ?? "") : "ล่าสุด"
              }`
            : "แสดงทุกช่วงเวลา"}
          {" · "}
          <ThaiPhrases text="ล็อกแล้ว|รายชื่อ|ในช่วงนี้|จะเข้า|วงล้อ" />
        </p>
      </section>

      {/* Counts */}
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <span className={cn("rounded-full px-4 py-2", R_PILL_ACTIVE_CLASS)}>มีสิทธิ์ {counts.entered}</span>
        <span className="rounded-full bg-white/5 px-4 py-2 text-r-text-2">
          X {counts.x} · Discord {counts.discord}
        </span>
        <span className="rounded-full bg-white/5 px-4 py-2 text-r-text-2">void {counts.void}</span>
        <span className="rounded-full bg-white/5 px-4 py-2 text-r-text-2">ทั้งหมดในช่วง {counts.all}</span>
        <button type="button" onClick={downloadCsv} disabled={entries.length === 0} className={cn(BUTTON, "ml-auto")}>
          <Download className="size-4" aria-hidden />
          CSV
        </button>
      </div>

      {error ? (
        <p className="mt-4 rounded-2xl bg-r-pri/15 px-4 py-3 text-sm" role="alert">
          {error}
        </p>
      ) : null}

      {/* Steps */}
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <section className={CARD}>
          <p className="text-xs text-r-text-3">1 · คัดรายชื่อแล้วล็อก</p>
          {locked ? (
            <>
              <p className="mt-2 text-sm text-r-text">
                ล็อกแล้ว · {counts.entered} คน · {formatBangkokTime(bangkokInputToIso(initialLockedAt) ?? "")}
              </p>
              <button type="button" onClick={unlock} className={cn(BUTTON, "mt-3 w-full")}>
                <LockOpen className="size-4" aria-hidden />
                ปลดล็อก
              </button>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-r-text-2/80">
                <ThaiPhrases text="void|คนที่|ไม่มีสิทธิ์|ก่อน ล็อกแล้ว|จะ void|เพิ่ม|ไม่ได้" />
              </p>
              <button type="button" onClick={lock} className={cn(BUTTON, "mt-3 w-full")}>
                <Lock className="size-4" aria-hidden />
                ล็อกรายชื่อ
              </button>
            </>
          )}
        </section>

        <section className={CARD}>
          <p className="text-xs text-r-text-3">2 · ส่งเข้าวงล้อ</p>
          <p className="mt-2 text-sm text-r-text-2/80">ส่งแค่ #ลำดับ กับชื่อที่กรอก</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void copyForWheel()} className={cn(BUTTON, "flex-1")}>
              <Copy className="size-4" aria-hidden />
              คัดลอกรายชื่อ
            </button>
            <a
              href={WHEEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="เปิด Wheel of Names ในแท็บใหม่"
              className={BUTTON}
            >
              <ExternalLink className="size-4" aria-hidden />
            </a>
          </div>
          {copyNote ? (
            <p className="mt-2 text-xs text-r-text-2" role="status">
              {copyNote}
            </p>
          ) : null}
        </section>

        <section className={CARD}>
          <p className="text-xs text-r-text-3">3 · กรอกลำดับที่วงล้อหยุด</p>
          <div className="mt-2 flex gap-2">
            <input
              inputMode="numeric"
              placeholder="#3"
              value={numberInput}
              onChange={(e) => {
                setNumberInput(e.target.value);
                setNumberError(null);
              }}
              className={cn(FIELD, "w-20 shrink-0")}
              aria-label="ลำดับผู้ชนะ"
            />
            <button type="button" onClick={pickNumber} className={cn(BUTTON, "flex-1")}>
              <Trophy className="size-4" aria-hidden />
              บันทึก
            </button>
          </div>
          <label className="mt-2 block text-xs text-r-text-3">
            รางวัล
            <input
              value={prizeLabel}
              maxLength={80}
              onChange={(e) => setPrizeLabel(e.target.value)}
              className={cn(FIELD, "mt-1")}
            />
          </label>
          {numberError ? (
            <p className="mt-2 text-sm text-red-300" role="alert">
              {numberError}
            </p>
          ) : null}
        </section>
      </div>

      {wheelText !== null ? (
        <div className="mt-4">
          <p className="text-xs text-r-text-3">ข้อความที่คัดลอก</p>
          <textarea
            readOnly
            value={wheelText}
            rows={Math.min(8, Math.max(3, wheelText.split("\n").length))}
            onFocus={(e) => e.currentTarget.select()}
            className={cn(FIELD, "mt-1.5 py-2 font-mono text-xs")}
          />
        </div>
      ) : null}

      {winner ? (
        <section className="mt-4 rounded-2xl bg-amber-400/10 p-4 ring-1 ring-amber-300/30" aria-label="ผู้ชนะ">
          <p className="text-xs text-amber-200/80">ผู้ชนะ · {winner.prizeLabel}</p>
          <p className="mt-1 text-lg text-r-text">
            #{numbers.get(winner.id)} {winner.contactName}
          </p>
          <p className="mt-1 text-sm text-r-text-2">
            ติดต่อ {contactText(winner)} · บันทึก {winner.drawnAt ? formatBangkokTime(winner.drawnAt) : ""}
          </p>
          <button
            type="button"
            onClick={() => {
              setDialogError(null);
              setDialog({ kind: "voidWinner", entry: winner });
            }}
            className={cn(BUTTON, "mt-3")}
          >
            ไม่ตอบกลับ · void แล้วหมุนใหม่
          </button>
        </section>
      ) : null}

      {pastWinners.length ? (
        <p className="mt-3 text-xs text-r-text-3">
          เคยสุ่มได้แล้ว void:{" "}
          {pastWinners.map((e) => `#${numbers.get(e.id)} ${e.contactName}`).join(" · ")}
        </p>
      ) : null}

      {/* List */}
      {entries.length === 0 ? (
        <p className="mt-10 text-sm text-r-text-3">ยังไม่มีรายชื่อในช่วงเวลานี้</p>
      ) : (
        <ul className="mt-6 divide-y divide-white/10 overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
          {entries.map((entry) => {
            const no = numbers.get(entry.id);
            const canToggle = !locked && entry.status !== "won";
            return (
              <li
                key={entry.id}
                className={cn(
                  "flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3",
                  entry.status === "void" && "opacity-55",
                  entry.status === "won" && "bg-amber-400/10"
                )}
              >
                <span className="w-10 shrink-0 font-mono text-sm text-r-text-2">{no ? `#${no}` : "–"}</span>
                <span className="min-w-0 flex-1 basis-40 truncate text-sm text-r-text">{entry.contactName}</span>
                <span className="min-w-0 basis-40 truncate text-xs text-r-text-2">{contactText(entry)}</span>
                <span className="w-28 shrink-0 text-xs text-r-text-3">{formatBangkokTime(entry.createdAt)}</span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-xs",
                    entry.status === "entered" && "bg-emerald-500/15 text-emerald-200",
                    entry.status === "void" && "bg-white/5 text-r-text-3",
                    entry.status === "won" && "bg-amber-400/20 text-amber-100"
                  )}
                >
                  {STATUS_LABEL[entry.status]}
                </span>
                {canToggle ? (
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void toggleVoid(entry)}
                    className="ml-auto inline-flex min-h-11 items-center rounded-full bg-white/5 px-3 text-xs text-r-text ring-1 ring-white/10 hover:bg-white/10 disabled:opacity-50"
                  >
                    {busyId === entry.id ? "กำลังบันทึก…" : entry.status === "void" ? "คืนสิทธิ์" : "Void"}
                  </button>
                ) : (
                  <span className="ml-auto w-16" aria-hidden />
                )}
              </li>
            );
          })}
        </ul>
      )}

      <AdminConfirmDialog
        open={dialog !== null}
        tone={dialog?.kind === "voidWinner" ? "reject" : "approve"}
        title={
          dialog?.kind === "win"
            ? `บันทึก #${dialog.no} ${dialog.entry.contactName} เป็นผู้ชนะ?`
            : `void ผู้ชนะ ${dialog?.entry.contactName ?? ""}?`
        }
        description={
          dialog?.kind === "win"
            ? `รางวัล ${prizeLabel.trim()} · บันทึกแล้วจะเห็นช่องทางติดต่อเต็ม`
            : "ใช้เมื่อผู้ชนะไม่ตอบกลับ ลำดับเดิมยังอยู่ แล้วหมุนวงล้อใหม่ (ลบชื่อนี้ออกจากวงล้อก่อน)"
        }
        items={[]}
        confirmLabel={dialog?.kind === "win" ? "บันทึกผู้ชนะ" : "Void ผู้ชนะ"}
        busy={dialogBusy}
        error={dialogError}
        onConfirm={() => void confirmDialog()}
        onCancel={() => setDialog(null)}
      />
    </div>
  );
}
