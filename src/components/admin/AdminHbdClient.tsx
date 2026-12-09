"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Cake,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ExternalLink,
  Keyboard,
  ListChecks,
  Lock,
  Trash2,
  XCircle,
} from "lucide-react";

import { AdminConfirmDialog } from "@/components/admin/AdminConfirmDialog";
import { ReviewFocusMode } from "@/components/admin/review/ReviewFocusMode";
import {
  REVIEW_FOCUS,
  ReviewButton,
  ReviewCheck,
  ReviewIconButton,
  ReviewSelectBar,
} from "@/components/admin/review/ReviewSelectBar";
import { ToastDock, useUndoToast } from "@/components/admin/review/useUndoToast";
import { notifyPendingChanged } from "@/components/admin/shell/AdminShell";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { HbdSubmissionRow } from "@/lib/hbd-submissions-store";
import { HBD_AVATAR_DEFAULT } from "@/lib/hbd-upload";
import { R_CTA_OUTLINE_CLASS, R_CTA_PRIMARY_CLASS, R_EYEBROW_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";

const DISPLAY = "font-[family-name:var(--font-display)]";

type Tab = "pending" | "approved" | "hidden";
type ItemAction = "approve" | "reject" | "hide" | "unhide";
/** Approve / reject waiting for "ยืนยัน" in the dialog: the cards shown when it opened. */
type ConfirmState = { action: "approve" | "reject"; rows: HbdSubmissionRow[]; scope: "one" | "all" };

const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "รออนุมัติ" },
  { key: "approved", label: "อนุมัติแล้ว" },
  { key: "hidden", label: "ซ่อน / ปฏิเสธ" },
];

const EMPTY_HINT: Record<Tab, string> = {
  pending: "รอแฟนคลับส่งการ์ดคำอวยพรจากหน้า /hbd/2026/upload",
  approved: "ยังไม่มีรายการที่ได้รับการอนุมัติ",
  hidden: "รายการที่ซ่อนหรือปฏิเสธจะมาอยู่ที่นี่ กดแสดงอีกครั้งได้",
};

const ACTION_BUTTON_CLASS =
  "inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs transition disabled:opacity-50";

export function AdminHbdClient() {
  const [unlocked, setUnlocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>("pending");
  const [items, setItems] = useState<HbdSubmissionRow[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HbdSubmissionRow | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmProgress, setConfirmProgress] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  /** `?focus=<id>` from the Discord alert: scroll to that card in "รออนุมัติ" and highlight it. */
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusGone, setFocusGone] = useState(false);
  const focusHandled = useRef(false);
  /** Ticked cards (ids) for the bottom action bar; cleared when the list reloads. */
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [focusMode, setFocusMode] = useState(false);
  const undoToast = useUndoToast();
  const selectedRows = items.filter((item) => selected.has(item.id));
  /** Snapshot taken when focus mode opens, so approving doesn't reshuffle the queue. */
  const [focusQueue, setFocusQueue] = useState<HbdSubmissionRow[]>([]);

  const load = useCallback(async (status: Tab) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/hbd/admin/submissions?status=${status}`
      );
      const data = (await res.json()) as {
        submissions?: HbdSubmissionRow[];
        pendingCount?: number;
        error?: string;
      };
      if (!res.ok) {
        if (res.status === 401) {
          setUnlocked(false);
          return;
        }
        setError(data.error ?? "โหลดไม่สำเร็จ");
        return;
      }
      setItems(data.submissions ?? []);
      setPendingCount(data.pendingCount ?? 0);
      setSelected(new Set());
    } catch {
      setError("เครือข่ายมีปัญหา");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/unlock");
        const data = (await res.json()) as { unlocked?: boolean };
        if (cancelled) return;
        const ok = Boolean(data.unlocked);
        setUnlocked(ok);
        if (ok) await load("pending");
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    // Read after mount: the URL is not known while rendering on the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one read of the address bar
    setFocusId(new URLSearchParams(window.location.search).get("focus"));
  }, []);

  useEffect(() => {
    if (!focusId || focusHandled.current || checking || !unlocked || loading || tab !== "pending") return;
    focusHandled.current = true;
    const el = document.getElementById(`hbd-item-${focusId}`);
    if (el) {
      // Jump straight there (a smooth scroll can be cut short while the page settles).
      el.scrollIntoView({ block: "center" });
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the list is only known after it loads
      setFocusGone(true);
    }
  }, [focusId, checking, unlocked, loading, tab, items]);

  async function switchTab(next: Tab) {
    setTab(next);
    await load(next);
  }

  async function remove(item: HbdSubmissionRow) {
    setActingId(item.id);
    setError(null);
    try {
      const res = await fetch(`/api/hbd/admin/submissions/${item.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "ลบไม่สำเร็จ");
        return;
      }
      setDeleteTarget(null);
      await load(tab);
    } catch {
      setError("เครือข่ายมีปัญหา");
    } finally {
      setActingId(null);
    }
  }

  function openConfirm(action: ConfirmState["action"], rows: HbdSubmissionRow[], scope: ConfirmState["scope"]) {
    setConfirmError(null);
    setConfirmProgress(null);
    setConfirm({ action, rows, scope });
  }

  /**
   * One card at a time through the existing per-card API. Keeps going after a
   * failure; the failed cards stay in the dialog so "ยืนยัน" retries only them.
   */
  async function runConfirm() {
    if (!confirm) return;
    const { action, rows } = confirm;
    const verb = action === "approve" ? "Approve" : "Reject";
    const failed: HbdSubmissionRow[] = [];
    setConfirmBusy(true);
    setConfirmError(null);
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      setConfirmProgress(rows.length > 1 ? `กำลัง ${verb} ${index + 1} / ${rows.length}…` : `กำลัง ${verb}…`);
      try {
        const res = await fetch(`/api/hbd/admin/submissions/${row.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        if (res.status === 401) {
          setConfirmBusy(false);
          setConfirm(null);
          setUnlocked(false);
          return;
        }
        if (!res.ok) failed.push(row);
      } catch {
        failed.push(row);
      }
    }
    setConfirmBusy(false);
    setConfirmProgress(null);
    await load(tab);
    const done = rows.length - failed.length;
    if (failed.length) {
      const names = failed.slice(0, 5).map((row) => row.display_name).join(", ");
      setConfirmError(
        `${verb} สำเร็จ ${done} · ไม่สำเร็จ ${failed.length} (${names}${failed.length > 5 ? " …" : ""}) — กดยืนยันอีกครั้งเพื่อลองใหม่เฉพาะใบที่ไม่สำเร็จ`
      );
      setConfirm({ ...confirm, rows: failed });
      return;
    }
    setConfirm(null);
    notifyPendingChanged();
    if (action === "approve") showApprovedToast(rows);
    else undoToast.show(`ปฏิเสธแล้ว ${done} ใบ · ดูได้ในแท็บ ซ่อน / ปฏิเสธ`);
  }

  /** One status change through the per-card API, without reloading. */
  async function post(id: string, action: ItemAction): Promise<boolean> {
    try {
      const res = await fetch(`/api/hbd/admin/submissions/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.status === 401) setUnlocked(false);
      return res.ok;
    } catch {
      return false;
    }
  }

  /** Hide / unhide several cards, then offer the reverse step in the toast. */
  async function runVisibility(rows: HbdSubmissionRow[], action: "hide" | "unhide") {
    if (rows.length === 0) return;
    setActingId(rows.length === 1 ? rows[0].id : "bulk");
    setError(null);
    const results = await Promise.all(rows.map((row) => post(row.id, action)));
    setActingId(null);
    const okRows = rows.filter((_, index) => results[index]);
    if (okRows.length < rows.length) setError(`ทำไม่สำเร็จ ${rows.length - okRows.length} ใบ ลองใหม่อีกครั้ง`);
    await load(tab);
    notifyPendingChanged();
    if (okRows.length === 0) return;
    const reverse = action === "hide" ? "unhide" : "hide";
    undoToast.show(action === "hide" ? `ซ่อนแล้ว ${okRows.length} ใบ` : `แสดงบนเว็บอีกครั้ง ${okRows.length} ใบ`, {
      label: "ย้อนกลับ",
      run: async () => {
        await Promise.all(okRows.map((row) => post(row.id, reverse)));
        await load(tab);
        notifyPendingChanged();
      },
    });
  }

  /** Approve can't go back to "รออนุมัติ": the reverse step is hiding it from the site. */
  function showApprovedToast(rows: HbdSubmissionRow[]) {
    undoToast.show(`อนุมัติแล้ว ${rows.length} ใบ`, {
      label: "ซ่อนจากหน้าเว็บ",
      run: async () => {
        await Promise.all(rows.map((row) => post(row.id, "hide")));
        await load(tab);
        notifyPendingChanged();
      },
    });
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (checking) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <span className="size-3 rounded-full bg-r-pri animate-ping" />
        <p className="text-sm font-medium tracking-[0.2em] text-r-text-2/70 uppercase">
          Checking clearance…
        </p>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="mx-auto max-w-md pt-8">
        <div className="relative overflow-hidden rounded-3xl border border-r-text-2/15 r-card p-7 text-center shadow-[0_20px_50px_rgba(0,0,0,0.6)] sm:p-9">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-r-pri/40 bg-r-pri/15 text-r-pri shadow-[0_0_20px_rgba(242,67,125,0.3)]">
            <Lock className="size-6" />
          </div>
          <h1 className={cn(DISPLAY, "mt-4 text-2xl font-normal text-r-text")}>
            HBD Approvals
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-r-text-2/80">
            หน้านี้ต้องใส่รหัสทีมก่อน
          </p>
          <Link
            href="/admin"
            className={cn(
              R_CTA_PRIMARY_CLASS,
              "mt-6 inline-flex w-full items-center justify-center font-semibold"
            )}
          >
            ไปใส่รหัสทีม
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      {/* 🌟 Header */}
      <div className="border-b border-r-text-2/12 pb-6">
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Cake className="size-4 text-r-pri" />
              <p className={R_EYEBROW_CLASS}>Birthday · 12 Dec 2026</p>
            </div>
            <h1 className={cn(DISPLAY, "mt-1.5 text-3xl font-normal text-r-text sm:text-4xl")}>
              HBD Submissions
            </h1>
          </div>

          <Link
            href="/upload/hbd"
            target="_blank"
            className={cn(
              R_CTA_OUTLINE_CLASS,
              "h-9 px-4 text-sm",
              "inline-flex items-center gap-1.5 text-xs"
            )}
          >
            <span>ดูหน้าอัปโหลด</span>
            <ExternalLink className="size-3.5" />
          </Link>
        </div>
      </div>

      {/* 🏷️ Segmented Pill Tabs */}
      <div className="mt-6 flex items-center gap-1.5 rounded-2xl bg-white/[0.03] ring-1 ring-r-line ring-inset p-1.5 shadow-inner sm:gap-2">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => switchTab(key)}
            className={cn(
              "flex-1 rounded-xl px-2 py-2 text-xs font-semibold tracking-wide transition sm:px-4 sm:text-sm",
              tab === key
                ? "border border-r-pri/60 bg-r-pri/25 text-r-text shadow-[0_0_16px_rgba(242,67,125,0.3)]"
                : "text-r-text-2/65 hover:text-r-text"
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <span>{label}</span>
              {key === "pending" && pendingCount > 0 ? (
                <span className="rounded-full bg-r-pri px-2 py-0.2 text-[0.68rem] font-bold text-white shadow-sm">
                  {pendingCount}
                </span>
              ) : null}
            </span>
          </button>
        ))}
      </div>

      {error ? (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
          <span className="size-1.5 rounded-full bg-red-400" />
          {error}
        </div>
      ) : null}


      {!loading && items.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/[0.03] p-2.5 pl-4 ring-1 ring-r-line ring-inset">
          <p className="text-xs text-r-text-2">
            {tab === "pending" ? `รออนุมัติ ${items.length} ใบ` : `${items.length} ใบ`}
            <span className="hidden sm:inline"> · ติ๊กการ์ดเพื่อจัดการหลายใบพร้อมกัน</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={confirmBusy || actingId !== null}
              onClick={() => setSelected(new Set(items.map((item) => item.id)))}
              className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs text-r-text-2 ring-1 ring-r-line ring-inset transition hover:text-r-text disabled:opacity-50", REVIEW_FOCUS)}
            >
              <ListChecks className="size-3.5" aria-hidden />
              เลือกทั้งหมด
            </button>
            {tab === "pending" ? (
              <button
                type="button"
                disabled={confirmBusy || actingId !== null}
                onClick={() => {
                  setSelected(new Set());
                  setFocusQueue(items);
                  setFocusMode(true);
                }}
                className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl bg-r-acc/15 px-3 text-xs font-semibold text-r-acc ring-1 ring-r-acc/40 ring-inset transition hover:bg-r-acc/25 disabled:opacity-50", REVIEW_FOCUS)}
              >
                <Keyboard className="size-3.5" aria-hidden />
                ตรวจทีละใบ
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {focusGone ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] ring-1 ring-r-line ring-inset p-3.5 text-xs text-r-text-2/80">
          การ์ดจากลิงก์ใน Discord ไม่ได้อยู่ในรายการรออนุมัติแล้ว (อาจถูกอนุมัติ ซ่อน หรือลบไปแล้ว)
        </p>
      ) : null}

      {/* 📋 Submissions List */}
      {loading ? (
        <div className="flex min-h-[30vh] flex-col items-center justify-center gap-3">
          <span className="size-2.5 rounded-full bg-r-pri animate-ping" />
          <p className="text-xs tracking-widest text-r-text-2/60 uppercase">
            กำลังโหลดข้อมูล…
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-r-text-2/20 bg-white/[0.03] px-6 py-16 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-r-text-2/15 bg-r-bg text-r-text-2/50">
            <Cake className="size-6" />
          </div>
          <p className={cn(DISPLAY, "mt-4 text-lg font-normal text-r-text")}>
            ยังไม่มีรายการในสถานะนี้
          </p>
          <p className="mt-1.5 text-xs text-r-text-2/65">{EMPTY_HINT[tab]}</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {items.map((item) => (
            <li
              key={item.id}
              id={`hbd-item-${item.id}`}
              data-focus={item.id === focusId && tab === "pending" ? "" : undefined}
              data-selected={selected.has(item.id) ? "" : undefined}
              className="group scroll-mt-24 overflow-hidden rounded-3xl r-card p-5 shadow-lg ring-1 ring-transparent transition ring-inset hover:ring-r-pri/30 data-[focus]:ring-2 data-[focus]:ring-r-acc/70 data-[selected]:bg-r-acc/[0.05] data-[selected]:ring-2 data-[selected]:ring-r-acc/60"
            >
              <div className="flex flex-col gap-5 sm:flex-row">
                {/* 🖼️ Card Preview */}
                <div className="relative shrink-0 overflow-hidden rounded-2xl border border-r-text-2/15 bg-r-bg sm:w-44">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.card_url}
                    alt=""
                    className="h-auto w-full object-contain transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute top-1 left-1">
                    <ReviewCheck
                      checked={selected.has(item.id)}
                      onChange={() => toggleSelected(item.id)}
                      label={`เลือกการ์ดของ ${item.display_name}`}
                    />
                  </div>
                </div>

                {/* 📝 Content & User Info */}
                <div className="flex min-w-0 flex-1 flex-col justify-between">
                  <div>
                    {/* User Profile Bar */}
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.avatar_url || HBD_AVATAR_DEFAULT}
                        alt=""
                        className="size-11 rounded-full border border-r-pri/40 object-cover shadow-sm"
                      />
                      <div className="min-w-0">
                        <p className={cn(DISPLAY, "truncate text-base font-normal text-r-text")}>
                          {item.display_name}
                        </p>
                        <p className="text-xs text-r-pri">
                          {item.contact_channel === "x" ? "X (Twitter)" : "Discord"} ·{" "}
                          <span className="font-mono text-r-text-2/80">{item.contact_handle}</span>
                        </p>
                      </div>
                    </div>

                    {/* Message */}
                    <div className="mt-3.5 rounded-2xl bg-white/[0.03] ring-1 ring-r-line ring-inset p-3.5">
                      {item.message ? (
                        <p className="text-xs leading-relaxed text-r-text-2/90 sm:text-sm">
                          {item.message}
                        </p>
                      ) : (
                        <p className="text-xs italic text-r-text-2/45">
                          (ไม่มีข้อความคำอวยพรเพิ่มเติม)
                        </p>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[0.68rem] text-r-text-2/50">
                      <Clock className="size-3 text-r-pri" />
                      <span>{new Date(item.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).replace("Sept", "Sep")}</span>
                      {tab === "hidden" ? (
                        <span
                          className={cn(
                            "ml-1 rounded-full border px-2 py-0.5 font-semibold",
                            item.status === "rejected"
                              ? "border-red-500/40 bg-red-500/10 text-red-200"
                              : "border-r-text-2/25 bg-r-text-2/10 text-r-text-2/80"
                          )}
                        >
                          {item.status === "rejected" ? "ปฏิเสธแล้ว" : "ซ่อนอยู่"}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* 🔘 Action Buttons */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-r-text-2/10 pt-3.5">
                    {tab === "pending" ? (
                      <>
                        <ReviewIconButton
                          tone="approve"
                          showLabel
                          disabled={actingId !== null || confirmBusy}
                          onClick={() => openConfirm("approve", [item], "one")}
                          icon={<CheckCircle2 className="size-4" aria-hidden />}
                          label="อนุมัติ"
                        />
                        <ReviewIconButton
                          tone="reject"
                          showLabel
                          disabled={actingId !== null || confirmBusy}
                          onClick={() => openConfirm("reject", [item], "one")}
                          icon={<XCircle className="size-4" aria-hidden />}
                          label="ปฏิเสธ"
                        />
                      </>
                    ) : tab === "approved" ? (
                      <ReviewIconButton
                        tone="neutral"
                        showLabel
                        disabled={actingId !== null}
                        onClick={() => void runVisibility([item], "hide")}
                        icon={<EyeOff className="size-4" aria-hidden />}
                        label="ซ่อน"
                      />
                    ) : (
                      <ReviewIconButton
                        tone="approve"
                        showLabel
                        disabled={actingId !== null}
                        onClick={() => void runVisibility([item], "unhide")}
                        icon={<Eye className="size-4" aria-hidden />}
                        label="แสดงอีกครั้ง"
                      />
                    )}
                    <span className="ml-auto">
                      <ReviewIconButton
                        tone="danger"
                        disabled={actingId !== null}
                        onClick={() => setDeleteTarget(item)}
                        icon={<Trash2 className="size-4" aria-hidden />}
                        label="ลบถาวร"
                      />
                    </span>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ReviewSelectBar
        count={selectedRows.length}
        total={items.length}
        onSelectAll={() => setSelected(new Set(items.map((item) => item.id)))}
        onClear={() => setSelected(new Set())}
      >
        {tab === "pending" ? (
          <>
            <ReviewButton
              tone="reject"
              disabled={confirmBusy || actingId !== null}
              onClick={() => openConfirm("reject", selectedRows, "one")}
              icon={<XCircle className="size-4" aria-hidden />}
              label={`ปฏิเสธ ${selectedRows.length}`}
            />
            <ReviewButton
              tone="approve"
              disabled={confirmBusy || actingId !== null}
              onClick={() => openConfirm("approve", selectedRows, "one")}
              icon={<CheckCircle2 className="size-4" aria-hidden />}
              label={`อนุมัติ ${selectedRows.length}`}
            />
          </>
        ) : tab === "approved" ? (
          <ReviewButton
            tone="neutral"
            disabled={actingId !== null}
            onClick={() => void runVisibility(selectedRows, "hide")}
            icon={<EyeOff className="size-4" aria-hidden />}
            label={`ซ่อน ${selectedRows.length}`}
          />
        ) : (
          <ReviewButton
            tone="approve"
            disabled={actingId !== null}
            onClick={() => void runVisibility(selectedRows, "unhide")}
            icon={<Eye className="size-4" aria-hidden />}
            label={`แสดงอีกครั้ง ${selectedRows.length}`}
          />
        )}
      </ReviewSelectBar>

      {focusMode ? null : <ToastDock raised={selectedRows.length > 0}>{undoToast.node}</ToastDock>}

      {focusMode ? (
        <ReviewFocusMode
          open
          title="ตรวจทีละใบ · คำอวยพร HBD"
          items={focusQueue}
          getId={(row) => row.id}
          approveNote="อนุมัติแล้วการ์ดขึ้นหน้ารวมคำอวยพร /hbd/2026 ทันที (ซ่อนทีหลังได้)"
          rejectNote="การ์ดจะไม่แสดงบนเว็บ ไปอยู่แท็บ ซ่อน / ปฏิเสธ"
          onApprove={async (row) => {
            const ok = await post(row.id, "approve");
            if (ok) {
              notifyPendingChanged();
              showApprovedToast([row]);
            }
            return ok;
          }}
          onReject={async (row) => {
            const ok = await post(row.id, "reject");
            if (ok) {
              notifyPendingChanged();
              undoToast.show(`ปฏิเสธการ์ดของ ${row.display_name} แล้ว`);
            }
            return ok;
          }}
          onClose={() => {
            setFocusMode(false);
            void load(tab);
          }}
          toast={undoToast.node}
          renderItem={(row) => (
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={row.card_url}
                alt={`การ์ดของ ${row.display_name}`}
                className="mx-auto max-h-[52dvh] w-auto rounded-2xl bg-black/20 object-contain ring-1 ring-r-line md:max-h-[70dvh]"
              />
              <div>
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={row.avatar_url || HBD_AVATAR_DEFAULT}
                    alt=""
                    className="size-11 rounded-full object-cover ring-1 ring-r-pri/40"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-r-text">{row.display_name}</p>
                    <p className="text-xs text-r-text-3">
                      {row.contact_channel === "x" ? "X" : "Discord"} · <span className="font-mono">{row.contact_handle}</span>
                    </p>
                  </div>
                </div>
                <p className="mt-4 rounded-2xl bg-white/[0.03] p-4 text-sm leading-relaxed whitespace-pre-line text-r-text-2 ring-1 ring-r-line ring-inset">
                  {row.message || "(ไม่มีข้อความเพิ่มเติม)"}
                </p>
              </div>
            </div>
          )}
        />
      ) : null}

      <AdminConfirmDialog
        open={confirm !== null}
        tone={confirm?.action ?? "approve"}
        title={
          confirm
            ? `${confirm.action === "approve" ? "Approve" : "Reject"} ${
                confirm.rows.length > 1 ? `การ์ด${confirm.scope === "all" ? "ทั้งหมด " : " "}${confirm.rows.length} ใบ` : "การ์ดใบนี้"
              }?`
            : ""
        }
        description={
          confirm?.action === "reject"
            ? "การ์ดจะไม่แสดงบนเว็บ (ดูได้ในแท็บ ซ่อน / ปฏิเสธ และกดแสดงอีกครั้งได้)"
            : "การ์ดจะขึ้นหน้ารวมคำอวยพร /hbd/2026"
        }
        items={(confirm?.rows ?? []).map((row) => ({ id: row.id, name: row.display_name, imageUrl: row.card_url }))}
        confirmLabel={
          confirm
            ? `ยืนยัน ${confirm.action === "approve" ? "Approve" : "Reject"}${confirm.rows.length > 1 ? ` ${confirm.rows.length} ใบ` : ""}`
            : ""
        }
        busy={confirmBusy}
        progress={confirmProgress}
        error={confirmError}
        onConfirm={() => void runConfirm()}
        onCancel={() => {
          setConfirm(null);
          setConfirmError(null);
        }}
      />

      {/* 🗑️ Delete confirmation */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && actingId === null) setDeleteTarget(null);
        }}
      >
        <DialogContent className="border-r-text-2/15 bg-r-bg text-r-text">
          <DialogHeader>
            <DialogTitle className={cn(DISPLAY, "text-lg font-normal")}>
              ลบคำอวยพรนี้ถาวร?
            </DialogTitle>
            <DialogDescription className="text-r-text-2/75">
              การ์ดของ{" "}
              <span className="font-semibold text-r-text">
                {deleteTarget?.display_name}
              </span>{" "}
              และรูปที่อัปโหลดจะถูกลบออกจากระบบ กู้คืนไม่ได้ — ถ้าแค่ไม่อยากให้แสดง ใช้ “ซ่อน” แทน
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="border-r-text-2/10 bg-white/[0.03]">
            <button
              type="button"
              disabled={actingId !== null}
              onClick={() => setDeleteTarget(null)}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                ACTION_BUTTON_CLASS,
                "border-r-text-2/25 bg-transparent text-r-text-2 hover:bg-r-text-2/10"
              )}
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={actingId !== null}
              onClick={() => deleteTarget && remove(deleteTarget)}
              className={cn(
                buttonVariants({ size: "sm" }),
                ACTION_BUTTON_CLASS,
                "border border-red-500/60 bg-red-500/25 font-semibold text-red-100 hover:bg-red-500/40 hover:text-white"
              )}
            >
              <Trash2 className="size-3.5" />
              {actingId !== null ? "กำลังลบ…" : "ลบถาวร"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
