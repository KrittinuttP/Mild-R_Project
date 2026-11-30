"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { downloadZip } from "client-zip";
import { Check, CheckCircle2, Download, Eye, EyeOff, FolderDown, Keyboard, ListChecks, X, XCircle } from "lucide-react";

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
import {
  ImageLightbox,
  type ImageLightboxItem,
} from "@/components/media/ImageLightbox";
import { buttonVariants } from "@/components/ui/button";
import { ADMIN_FANART_LOGIN } from "@/lib/admin-next";
import type { FanartSubmissionRow, FanartSubmissionStatus } from "@/lib/fanart-submissions-store";
import {
  FANART_CONSENT_SUMMARY,
  contactLabel,
  creditHref,
  creditLabel,
  creditOfRow,
  formatMegabytes,
  FANART_AVATAR_DEFAULT,
  type FanartPictureCredit,
} from "@/lib/fanart-upload";
import { R_EYEBROW_CLASS, R_PILL_ACTIVE_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";

type Tab = "pending" | "approved" | "hidden" | "all";
type Action = "approve" | "reject" | "hide" | "unhide" | "delete";

const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "รออนุมัติ" },
  { key: "approved", label: "อนุมัติแล้ว" },
  { key: "hidden", label: "ซ่อนไว้" },
  { key: "all", label: "ทั้งหมด" },
];

const EMPTY_TEXT: Record<Tab, string> = {
  pending: "ยังไม่มีรูปที่รออนุมัติ",
  approved: "ยังไม่มีรูปที่อนุมัติแล้ว",
  hidden: "ไม่มีรูปที่ซ่อนไว้",
  all: "ยังไม่มีรูปที่ส่งมา",
};

/** Status labels for the "ทั้งหมด" overview. Rejected has no tab of its own. */
const STATUS_INFO: Record<FanartSubmissionStatus, { label: string; note: string; badge: string; tab: Tab | null }> = {
  pending: { label: "รออนุมัติ", note: "ยังไม่ขึ้นเว็บ", badge: "bg-r-pri text-r-on-pri", tab: "pending" },
  approved: { label: "อนุมัติแล้ว", note: "ขึ้นหน้าแฟนอาร์ตอยู่", badge: "bg-r-acc text-r-on-acc", tab: "approved" },
  hidden: { label: "ซ่อนไว้", note: "อนุมัติแล้วแต่ไม่แสดงบนเว็บ", badge: "bg-black/70 text-r-text ring-1 ring-white/25", tab: "hidden" },
  rejected: { label: "ปฏิเสธแล้ว", note: "ไม่ขึ้นเว็บ · ลบไฟล์ต้นฉบับแล้ว", badge: "bg-red-600/90 text-white", tab: null },
};

const STATUS_ORDER: FanartSubmissionStatus[] = ["pending", "approved", "hidden", "rejected"];

const WORKING_VERB: Record<Action, string> = {
  approve: "กำลังอนุมัติ",
  reject: "กำลังปฏิเสธ",
  hide: "กำลังซ่อน",
  unhide: "กำลังเอากลับขึ้นเว็บ",
  delete: "กำลังลบ",
};

const DONE_TEXT: Record<Action, (count: number) => string> = {
  approve: (count) => `อนุมัติแล้ว ${count} รูป · ขึ้นหน้าแฟนอาร์ตแล้ว`,
  reject: (count) => `ปฏิเสธแล้ว ${count} รูป · ลบต้นฉบับแล้ว`,
  hide: (count) => `ซ่อนแล้ว ${count} รูป · ดูได้ที่แท็บ "ซ่อนไว้"`,
  unhide: (count) => `เอากลับขึ้นหน้าแฟนอาร์ตแล้ว ${count} รูป`,
  delete: (count) => `ลบถาวรแล้ว ${count} รูป`,
};

/** English dates, Bangkok time (site rule). */
const DATE_TIME_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Bangkok",
});
const DATE_TIME = { format: (d: Date) => DATE_TIME_FMT.format(d).replace("Sept", "Sep") };

/** Paper sizes at 250 dpi: long edge × short edge in pixels. */
const PRINT_SIZES: [string, number, number][] = [
  ["A3", 4134, 2923],
  ["A4", 2923, 2067],
  ["A5", 2067, 1457],
  ["A6", 1457, 1033],
];

function printFit(width: number | null, height: number | null): string | null {
  if (!width || !height) return null;
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const fit = PRINT_SIZES.find(([, l, s]) => long >= l && short >= s);
  return fit ? `พิมพ์ได้ถึง ${fit[0]}` : "เล็กกว่า A6";
}

const TYPE_LABEL: Record<string, string> = {
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
};

const PRIMARY = cn(
  buttonVariants({ size: "sm" }),
  "h-9 bg-r-pri px-3 text-r-on-pri hover:bg-r-pri-hover"
);
const OUTLINE = cn(
  buttonVariants({ variant: "outline", size: "sm" }),
  "h-9 border-r-text-2/25 bg-transparent px-3 text-r-text-2 hover:bg-r-text-2/10 hover:text-r-text"
);
/** Second click of a delete: removes the picture for good, so it looks different. */
const DANGER = "border-[#ff8fa6] text-[#ff8fa6] hover:text-[#ff8fa6]";

function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-3.5 flex-none animate-spin rounded-full border-2 border-current border-t-transparent",
        className
      )}
    />
  );
}

/** Approve / reject waiting for "ยืนยัน" in the dialog. `key` is the busy key used by act(). */
type ConfirmState = { action: "approve" | "reject"; rows: FanartSubmissionRow[]; key: string; scope: "one" | "batch" | "all" | "selected" };

/** Approve / reject in progress: which pictures, and how many are done. */
type Working = { key: string; ids: string[]; action: Action; done: number };

type Batch = { key: string; first: FanartSubmissionRow; items: FanartSubmissionRow[] };

/** Pictures sent together share a batch id; older submissions are one picture each. */
function groupByBatch(rows: FanartSubmissionRow[]): Batch[] {
  const batches = new Map<string, Batch>();
  for (const row of rows) {
    const key = row.batch_id ?? row.id;
    const batch = batches.get(key);
    if (batch) batch.items.push(row);
    else batches.set(key, { key, first: row, items: [row] });
  }
  for (const batch of batches.values()) {
    batch.items.sort((a, b) => (a.original_path ?? "").localeCompare(b.original_path ?? ""));
    batch.first = batch.items[0];
  }
  return [...batches.values()];
}

/** WebP opens in fewer print shops: convert in the browser to PNG (same pixels). */
async function webpToPng(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  canvas.width = 0;
  canvas.height = 0;
  if (!png) throw new Error("encode failed");
  return png;
}

async function fetchBlob(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("download failed");
  return response.blob();
}

async function saveAsPng(url: string, fileName: string) {
  const png = await webpToPng(await fetchBlob(url));
  saveUrl(URL.createObjectURL(png), fileName.replace(/\.webp$/i, ".png"), true);
}

type ZipFile = {
  id: string;
  url: string;
  type: string | null;
  name: string;
  sender: string;
  credit: string;
  creditUrl: string;
};

/** Credit of a picture: a name + optional @X / link (older rows: see creditOfRow). */
function creditOf(row: FanartSubmissionRow): FanartPictureCredit {
  return creditOfRow(row);
}

/** "เครดิต name · @x" in one line. */
function creditText(credit: FanartPictureCredit): string {
  return `เครดิต ${credit.name}${credit.link ? ` · ${creditLabel(credit.link)}` : ""}`;
}

/** Badge that tells the team when a credit is worth a second look. */
function creditFlag(row: FanartSubmissionRow): { text: string; warn: boolean } | null {
  const credit = creditOf(row);
  if (credit.name !== row.display_name) return { text: "เครดิตคนวาด · ควรเช็ค", warn: true };
  if (credit.link?.type === "url") return { text: "ลิงก์ · กดเปิดดูได้", warn: false };
  return null;
}

/** credits.txt inside the ZIP: what to print next to each picture. */
function creditsText(files: ZipFile[]): string {
  const lines = files.map(
    (file) =>
      `${file.name}\n  เครดิต: ${file.credit}${file.creditUrl ? ` (${file.creditUrl})` : ""}\n  ส่งโดย: ${file.sender}`
  );
  return `เครดิตแฟนอาร์ต Mild-R\n\n${lines.join("\n\n")}\n`;
}
type ZipRequest = { ids: string[] } | { status: "approved" };

/** Safe file / folder name part (same rule as the originals ZIP on the server). */
function safeFileName(text: string) {
  return text.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/[. ]+$/, "").slice(0, 80) || "fanart";
}

/** Original IDs per request: the server signs at most 200 links at a time. */
const ORIGINALS_PER_REQUEST = 200;

function today() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }).replaceAll("-", "");
}

function saveUrl(href: string, fileName: string, revoke = false) {
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  if (revoke) setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

export function AdminFanartClient() {
  const router = useRouter();
  const [unlocked, setUnlocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>("pending");
  const [items, setItems] = useState<FanartSubmissionRow[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** Id waiting for a second click to delete for good. */
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  /** "กำลังรวมไฟล์ 3 / 12" while a ZIP is being built. */
  const [zipProgress, setZipProgress] = useState<string | null>(null);
  const [working, setWorking] = useState<Working | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmRunning, setConfirmRunning] = useState(false);
  /** Short "approved 2 pictures" message after an action. */
  /** Ticked pictures (ids) for the bottom action bar; cleared when the list reloads. */
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [focusQueue, setFocusQueue] = useState<FanartSubmissionRow[] | null>(null);
  const undoToast = useUndoToast();
  /** Status chip in the "ทั้งหมด" tab. */
  const [statusFilter, setStatusFilter] = useState<Set<FanartSubmissionStatus>>(() => new Set());
  /** Picture to scroll to after "ไปที่แท็บ…" from the overview; `flashId` rings it for a moment. */
  const [jumpId, setJumpId] = useState<string | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(false);
  /** Index into the pictures of this tab shown in the lightbox. */
  const [viewing, setViewing] = useState<number | null>(null);

  /** The session ran out (12 h) while this page was open: log in again, then come back. */
  const toLogin = useCallback(() => {
    setUnlocked(false);
    router.replace(ADMIN_FANART_LOGIN);
  }, [router]);

  const load = useCallback(async (status: Tab) => {
    setError(null);
    const res = await fetch(`/api/fanart/admin/submissions?status=${status}`);
    if (res.status === 401) {
      toLogin();
      return;
    }
    const data = (await res.json()) as {
      submissions?: FanartSubmissionRow[];
      pendingCount?: number;
      error?: string;
    };
    if (!res.ok) {
      setError(data.error ?? "โหลดไม่สำเร็จ");
      return;
    }
    setItems(data.submissions ?? []);
    setPendingCount(data.pendingCount ?? 0);
    setSelected(new Set());
    setUnlocked(true);
  }, [toLogin]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/unlock");
        const data = (await res.json()) as { unlocked?: boolean };
        if (cancelled) return;
        if (!data.unlocked) {
          toLogin();
          return;
        }
        await load("pending");
      } catch {
        if (!cancelled) setError("โหลดไม่สำเร็จ");
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load, toLogin]);

  /** What just happened, plus the reverse step where one exists (reject and delete remove files). */
  function showDone(action: Action, doneIds: string[]) {
    const text = DONE_TEXT[action](doneIds.length);
    if (action === "approve") {
      // Approve can't go back to "รออนุมัติ": the reverse step is hiding it from the site.
      undoToast.show(text, { label: "ซ่อนจากหน้าเว็บ", run: () => void act(doneIds, "hide", "undo", true) });
    } else if (action === "hide" || action === "unhide") {
      undoToast.show(text, {
        label: "ย้อนกลับ",
        run: () => void act(doneIds, action === "hide" ? "unhide" : "hide", "undo", true),
      });
    } else {
      undoToast.show(text);
    }
  }

  /** One status change for focus mode: no reload, no toast. */
  async function post(id: string, action: "approve" | "reject"): Promise<boolean> {
    try {
      const res = await fetch(`/api/fanart/admin/submissions/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.status === 401) {
        toLogin();
        return false;
      }
      return res.ok;
    } catch {
      return false;
    }
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** `quiet`: an undo step — no new toast on top of the one being used. */
  async function act(ids: string[], action: Action, busyKey: string, quiet = false) {
    setBusy(busyKey);
    setConfirmDelete(null);
    setError(null);
    setWorking({ key: busyKey, ids, action, done: 0 });
    const doneIds: string[] = [];
    try {
      for (const id of ids) {
        const res = await fetch(`/api/fanart/admin/submissions/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        if (res.status === 401) return toLogin();
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (!res.ok) {
          setError(data?.error ?? "อัปเดตไม่สำเร็จ");
          break;
        }
        doneIds.push(id);
        const done = doneIds.length;
        setWorking((current) => (current ? { ...current, done } : current));
      }
      await load(tab);
      notifyPendingChanged();
      if (doneIds.length > 0 && !quiet) showDone(action, doneIds);
    } catch {
      setError("อัปเดตไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setWorking(null);
      setBusy(null);
    }
  }

  /** Runs the action the dialog asked about, then closes it (errors show at the top of the page). */
  async function runConfirm() {
    if (!confirm) return;
    setConfirmRunning(true);
    try {
      await act(confirm.rows.map((row) => row.id), confirm.action, confirm.key);
    } finally {
      setConfirmRunning(false);
      setConfirm(null);
    }
  }

  const lightboxOpen = viewing !== null;
  const pictureCount = items.length;

  // Phone back button closes the lightbox instead of leaving the page.
  useEffect(() => {
    if (!lightboxOpen) return;
    window.history.pushState({ ...window.history.state, fanartLightbox: true }, "");
    const onPop = () => setViewing(null);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // Closed with X / Esc: drop the history entry added above.
      if (window.history.state?.fanartLightbox) window.history.back();
    };
  }, [lightboxOpen]);

  // Swipe left / right on the picture to step through the tab.
  useEffect(() => {
    if (!lightboxOpen || pictureCount < 2) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      tracking =
        event.touches.length === 1 &&
        Boolean((event.target as Element | null)?.closest("[data-lightbox-layer]"));
      startX = touch?.clientX ?? 0;
      startY = touch?.clientY ?? 0;
    };
    const onEnd = (event: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const step = dx < 0 ? 1 : -1;
      setViewing((current) =>
        current === null ? current : (current + step + pictureCount) % pictureCount
      );
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
    };
  }, [lightboxOpen, pictureCount]);

  useEffect(() => {
    if (!jumpId || listLoading) return;
    const el = document.getElementById(`fanart-item-${jumpId}`);
    if (el) el.scrollIntoView({ block: "center" });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the target only exists after the tab loads
    setFlashId(jumpId);
    setJumpId(null);
  }, [jumpId, listLoading, items]);

  useEffect(() => {
    if (!flashId) return;
    const timer = window.setTimeout(() => setFlashId(null), 2400);
    return () => window.clearTimeout(timer);
  }, [flashId]);

  function toggleStatus(status: FanartSubmissionStatus) {
    setStatusFilter((current) => {
      const next = new Set(current);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }

  /** Rejected (original deleted) or no original: the 2048 px web copy, saved as PNG. */
  function hasOriginal(item: FanartSubmissionRow) {
    return Boolean(item.original_path) && item.status !== "rejected";
  }

  async function downloadWebCopy(item: FanartSubmissionRow) {
    setBusy(`dl-${item.id}`);
    setError(null);
    try {
      await saveAsPng(item.art_url, `${safeFileName(item.display_name)}-${item.id.slice(0, 8)}-web.png`);
    } catch {
      setError("ดาวน์โหลดไม่สำเร็จ");
    } finally {
      setBusy(null);
    }
  }

  function downloadItem(item: FanartSubmissionRow) {
    return hasOriginal(item) ? downloadOriginal(item) : downloadWebCopy(item);
  }

  /**
   * ZIP of every picture the "ทั้งหมด" tab shows right now, one folder per status.
   * Originals where they exist; rejected / no-original pictures as the web copy.
   */
  async function downloadVisibleZip(rows: FanartSubmissionRow[], zipName: string) {
    setBusy("zip-visible");
    setError(null);
    setZipProgress("กำลังเตรียมลิงก์…");
    try {
      const withOriginal = rows.filter(hasOriginal);
      const webRows = rows.filter((row) => !hasOriginal(row));
      const files: ZipFile[] = [];
      for (let start = 0; start < withOriginal.length; start += ORIGINALS_PER_REQUEST) {
        const ids = withOriginal.slice(start, start + ORIGINALS_PER_REQUEST).map((row) => row.id);
        const res = await fetch("/api/fanart/admin/originals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        });
        if (res.status === 401) return toLogin();
        if (res.status === 404) continue;
        const data = (await res.json().catch(() => null)) as { files?: ZipFile[]; error?: string } | null;
        if (!res.ok || !data?.files) {
          setError(data?.error ?? "ดาวน์โหลดไม่สำเร็จ");
          return;
        }
        files.push(...data.files);
      }
      const statusOf = new Map(rows.map((row) => [row.id, row.status]));
      const webCounters = new Map<string, number>();
      const webFiles = webRows.map((row) => {
        const folder = `${STATUS_INFO[row.status].label}/${safeFileName(row.display_name)}`;
        const number = (webCounters.get(folder) ?? 0) + 1;
        webCounters.set(folder, number);
        return { row, name: `${folder}/${String(number).padStart(2, "0")}-web.png` };
      });
      const total = files.length + webFiles.length;
      if (total === 0) {
        setError("ไม่มีรูปให้ดาวน์โหลด");
        return;
      }
      async function* entries() {
        let done = 0;
        for (const file of files) {
          done += 1;
          setZipProgress(`กำลังรวมไฟล์ ${done} / ${total}`);
          let input = await fetchBlob(file.url);
          let name = file.name;
          if (file.type === "image/webp") {
            input = await webpToPng(input);
            name = name.replace(/\.webp$/i, ".png");
          }
          const status = statusOf.get(file.id);
          yield { name: status ? `${STATUS_INFO[status].label}/${name}` : name, input, lastModified: new Date() };
        }
        for (const { row, name } of webFiles) {
          done += 1;
          setZipProgress(`กำลังรวมไฟล์ ${done} / ${total}`);
          yield { name, input: await webpToPng(await fetchBlob(row.art_url)), lastModified: new Date() };
        }
        const webCredits = webFiles.map(({ row, name }) => {
          const credit = creditOf(row);
          return `${name}\n  เครดิต: ${credit.link ? `${credit.name} · ${creditLabel(credit.link)}` : credit.name}\n  ส่งโดย: ${row.display_name} (${contactLabel(row.contact_channel, row.contact_handle)})\n  ไฟล์ขนาดเว็บ (ไม่มีต้นฉบับ)`;
        });
        const credits = creditsText(
          files.map((file) => {
            const status = statusOf.get(file.id);
            return status ? { ...file, name: `${STATUS_INFO[status].label}/${file.name}` } : file;
          })
        );
        yield {
          name: "credits.txt",
          input: webCredits.length ? `${credits}\n${webCredits.join("\n\n")}\n` : credits,
          lastModified: new Date(),
        };
      }
      const zip = await downloadZip(entries()).blob();
      saveUrl(URL.createObjectURL(zip), zipName, true);
    } catch (zipError) {
      console.error(zipError);
      setError("รวมไฟล์ไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusy(null);
      setZipProgress(null);
    }
  }

  /** From the overview: open the picture's own tab and scroll to it. */
  async function goToTab(item: FanartSubmissionRow) {
    const target = STATUS_INFO[item.status].tab;
    if (!target) return;
    setViewing(null);
    await switchTab(target);
    // Set after the new tab has loaded, so the effect finds the picture there.
    setJumpId(item.id);
  }

  async function switchTab(next: Tab) {
    if (next === tab && !listLoading) return;
    setTab(next);
    setConfirmDelete(null);
    setViewing(null);
    setListLoading(true);
    try {
      await load(next);
    } catch {
      setError("โหลดไม่สำเร็จ");
    } finally {
      setListLoading(false);
    }
  }

  /** Label for an approve / reject button while its request runs. */
  function workingLabel(key: string, action: Action): string | null {
    if (!working || working.key !== key || working.action !== action) return null;
    const verb = WORKING_VERB[action];
    return working.ids.length > 1
      ? `${verb} ${Math.min(working.done + 1, working.ids.length)} / ${working.ids.length}…`
      : `${verb}…`;
  }

  async function downloadOriginal(item: FanartSubmissionRow) {
    setBusy(`dl-${item.id}`);
    setError(null);
    try {
      const res = await fetch(`/api/fanart/admin/submissions/${item.id}/original`);
      if (res.status === 401) return toLogin();
      const data = (await res.json().catch(() => null)) as
        | { url?: string; fileName?: string; type?: string; error?: string }
        | null;
      if (!res.ok || !data?.url || !data.fileName) {
        setError(data?.error ?? "ดาวน์โหลดไม่สำเร็จ");
        return;
      }
      if (data.type === "image/webp") await saveAsPng(data.url, data.fileName);
      else saveUrl(data.url, data.fileName);
    } catch {
      setError("ดาวน์โหลดไม่สำเร็จ");
    } finally {
      setBusy(null);
    }
  }

  /**
   * Builds the ZIP in this browser: Vercel caps a function response at 4.5 MB,
   * so the originals come straight from storage through short-lived links.
   */
  async function downloadZipOf(request: ZipRequest, zipName: string, busyKey: string) {
    setBusy(busyKey);
    setError(null);
    setZipProgress("กำลังเตรียมลิงก์…");
    try {
      const res = await fetch("/api/fanart/admin/originals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (res.status === 401) return toLogin();
      const data = (await res.json().catch(() => null)) as { files?: ZipFile[]; error?: string } | null;
      if (!res.ok || !data?.files?.length) {
        setError(data?.error ?? "ดาวน์โหลดไม่สำเร็จ");
        return;
      }
      const files = data.files;
      async function* entries() {
        for (const [index, file] of files.entries()) {
          setZipProgress(`กำลังรวมไฟล์ ${index + 1} / ${files.length}`);
          let input = await fetchBlob(file.url);
          let name = file.name;
          if (file.type === "image/webp") {
            input = await webpToPng(input);
            name = name.replace(/\.webp$/i, ".png");
          }
          yield { name, input, lastModified: new Date() };
        }
        yield { name: "credits.txt", input: creditsText(files), lastModified: new Date() };
      }
      const zip = await downloadZip(entries()).blob();
      saveUrl(URL.createObjectURL(zip), zipName, true);
    } catch (zipError) {
      console.error(zipError);
      setError("รวมไฟล์ไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusy(null);
      setZipProgress(null);
    }
  }

  if (checking) {
    return <p className="text-sm text-r-text-2">กำลังตรวจสิทธิ์…</p>;
  }

  if (!unlocked) {
    return <p className="text-sm text-r-text-2">กำลังพาไปหน้าเข้าสู่ระบบ…</p>;
  }

  const statusCounts = STATUS_ORDER.map((status) => ({
    status,
    count: items.filter((item) => item.status === status).length,
  }));
  const visibleItems =
    tab === "all" && statusFilter.size > 0 ? items.filter((item) => statusFilter.has(item.status)) : items;
  const batches = groupByBatch(visibleItems);
  const originalsCount = items.filter((item) => item.original_path).length;
  /** Every picture in this tab, in the order shown, for the lightbox. */
  const ordered = batches.flatMap((batch) =>
    batch.items.map((item, index) => ({ item, index, count: batch.items.length }))
  );
  const lightboxItems: ImageLightboxItem[] = ordered.map(({ item, index, count }) => ({
    id: item.id,
    src: item.art_url,
    alt: `แฟนอาร์ตของ ${item.display_name} รูปที่ ${index + 1}`,
    caption: count > 1 ? `${item.display_name} · รูปที่ ${index + 1} / ${count}` : item.display_name,
  }));
  const viewed = viewing !== null ? ordered[viewing]?.item : undefined;
  const selectedRows = ordered.map((entry) => entry.item).filter((item) => selected.has(item.id));

  return (
    <div className="relative mx-auto max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={R_EYEBROW_CLASS}>Fan art</p>
          <h1 className="mt-1.5 font-[family-name:var(--font-display)] text-3xl text-r-text sm:text-4xl">
            อนุมัติแฟนอาร์ต
          </h1>
          <p className="mt-2 text-sm text-r-text-2/75">
            รายการจาก{" "}
            <Link href="/upload/fanart" className="text-r-text-2 underline">
              /upload/fanart
            </Link>
          </p>
          <p className="mt-1 text-xs text-r-text-2/65">ปฏิเสธแล้วไฟล์ต้นฉบับจะถูกลบ</p>
        </div>
      </header>

      {error ? (
        <p className="mt-4 rounded-2xl bg-r-pri/15 px-4 py-3 text-sm" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={tab === item.key}
            disabled={busy !== null}
            onClick={() => void switchTab(item.key)}
            className={cn(
              "min-h-11 rounded-full px-4 text-sm disabled:opacity-60",
              tab === item.key ? R_PILL_ACTIVE_CLASS : "bg-white/5 text-r-text-2"
            )}
          >
            {item.label}
            {item.key === "pending" && pendingCount > 0 ? ` · ${pendingCount}` : ""}
          </button>
        ))}
      </div>

      {tab === "approved" && originalsCount > 0 ? (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() =>
              downloadZipOf({ status: "approved" }, `mild-r-fanart-approved-${today()}.zip`, "zip-all")
            }
            className={PRIMARY}
          >
            <FolderDown className="size-4" aria-hidden />
            ดาวน์โหลดทั้งหมด (ZIP) · {originalsCount} รูป
          </button>
          <p className="text-xs text-r-text-2/75">
            {busy === "zip-all" && zipProgress ? zipProgress : "ไฟล์ต้นฉบับ แยกโฟลเดอร์ตามคนส่ง"}
          </p>
        </div>
      ) : null}

      {!listLoading && items.length > 0 && tab !== "all" ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/[0.04] p-2.5 pl-4 ring-1 ring-white/10">
          <p className="text-sm text-r-text-2">
            {tab === "pending" ? `รออนุมัติ ${items.length} รูป` : `${items.length} รูป`}
            <span className="hidden text-xs text-r-text-3 sm:inline"> · ติ๊กรูปเพื่อจัดการหลายรูปพร้อมกัน</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setSelected(new Set(items.map((item) => item.id)))}
              className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs text-r-text-2 ring-1 ring-r-line ring-inset transition hover:text-r-text disabled:opacity-50", REVIEW_FOCUS)}
            >
              <ListChecks className="size-3.5" aria-hidden />
              เลือกทั้งหมด
            </button>
            {tab === "pending" ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setSelected(new Set());
                  setFocusQueue(ordered.map((entry) => entry.item));
                }}
                className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl bg-r-acc/15 px-3 text-xs font-semibold text-r-acc ring-1 ring-r-acc/40 ring-inset transition hover:bg-r-acc/25 disabled:opacity-50", REVIEW_FOCUS)}
              >
                <Keyboard className="size-3.5" aria-hidden />
                ตรวจทีละรูป
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {zipProgress && busy !== "zip-all" ? (
        <p className="sr-only" aria-live="polite">
          {zipProgress}
        </p>
      ) : null}

      {tab === "all" && !listLoading && items.length > 0 ? (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="กรองตามสถานะ (เลือกได้หลายอัน)">
            <button
              type="button"
              aria-pressed={statusFilter.size === 0}
              onClick={() => setStatusFilter(new Set())}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-xs ring-1 ring-inset transition",
                statusFilter.size === 0 ? "bg-white/[0.08] text-r-text ring-r-text-2/50" : "text-r-text-2 ring-r-line hover:text-r-text",
                REVIEW_FOCUS
              )}
            >
              ทุกสถานะ
              <span className="tabular-nums text-r-text-3">{items.length}</span>
            </button>
            {statusCounts.map(({ status, count }) => {
              const active = statusFilter.has(status);
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleStatus(status)}
                  className={cn(
                    "inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-xs ring-1 ring-inset transition",
                    active ? "bg-white/[0.08] text-r-text ring-r-text-2/50" : "text-r-text-2 ring-r-line hover:text-r-text",
                    REVIEW_FOCUS
                  )}
                >
                  {active ? (
                    <Check className="size-3.5" strokeWidth={3} aria-hidden />
                  ) : (
                    <span aria-hidden className={cn("size-2 rounded-full", STATUS_INFO[status].badge)} />
                  )}
                  {STATUS_INFO[status].label}
                  <span className="tabular-nums text-r-text-3">{count}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              disabled={busy !== null || visibleItems.length === 0}
              onClick={() =>
                void downloadVisibleZip(
                  visibleItems,
                  `mild-r-fanart-${statusFilter.size === 0 ? "all" : STATUS_ORDER.filter((status) => statusFilter.has(status)).join("-")}-${today()}.zip`
                )
              }
              className={PRIMARY}
            >
              {busy === "zip-visible" ? <Spinner /> : <FolderDown className="size-4" aria-hidden />}
              โหลดรูปที่เห็น {visibleItems.length} รูป (ZIP)
            </button>
            <p className="text-xs text-r-text-3" aria-live="polite">
              {busy === "zip-visible" && zipProgress
                ? zipProgress
                : "เลือกได้หลายสถานะ · ZIP แยกโฟลเดอร์ตามสถานะและคนส่ง · ปฏิเสธแล้วได้รูปขนาดเว็บ"}
            </p>
          </div>
        </div>
      ) : null}

      {listLoading ? (
        <p className="mt-8 flex items-center gap-2 text-sm text-r-text-2/80" role="status">
          <Spinner className="size-4 text-r-pri" />
          กำลังโหลดรายการ…
        </p>
      ) : batches.length === 0 ? (
        <p className="mt-8 text-sm text-r-text-2/80">
          {tab === "all" && statusFilter.size > 0 ? "ไม่มีรูปในสถานะที่เลือก" : EMPTY_TEXT[tab]}
        </p>
      ) : tab === "all" ? (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {ordered.map(({ item, index, count }, position) => {
            const info = STATUS_INFO[item.status];
            return (
              <li key={item.id} className="overflow-hidden rounded-2xl bg-black/30 ring-1 ring-white/10">
                <button
                  type="button"
                  onClick={() => setViewing(position)}
                  aria-label={`ขยายดูรูปของ ${item.display_name} · ${info.label}`}
                  className={cn("relative block w-full cursor-zoom-in", REVIEW_FOCUS)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.art_url}
                    alt=""
                    loading="lazy"
                    className={cn("aspect-[4/5] w-full bg-black/40 object-cover", item.status === "rejected" && "opacity-60")}
                  />
                  <span className={cn("absolute top-2 left-2 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow", info.badge)}>
                    {info.label}
                  </span>
                  {count > 1 ? (
                    <span className="absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10.5px] text-r-text tabular-nums">
                      {index + 1}/{count}
                    </span>
                  ) : null}
                </button>
                <div className="space-y-1 p-2.5">
                  <p className="truncate text-[13px] text-r-text">{item.display_name}</p>
                  <p className="truncate text-[11px] text-r-text-3">
                    {DATE_TIME.format(new Date(item.created_at))}
                  </p>
                  <p className="truncate text-[11px] text-r-text-3">{info.note}</p>
                  <div className="flex items-center gap-1 pt-0.5">
                    {info.tab ? (
                      <button
                        type="button"
                        onClick={() => void goToTab(item)}
                        className={cn("inline-flex min-h-9 min-w-0 flex-1 items-center rounded text-left text-xs text-r-text-2 underline underline-offset-4 hover:text-r-text", REVIEW_FOCUS)}
                      >
                        <span className="truncate">ไปที่แท็บ {info.label} →</span>
                      </button>
                    ) : (
                      <span className="flex-1" />
                    )}
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void downloadItem(item)}
                      aria-label={hasOriginal(item) ? `โหลดต้นฉบับรูปของ ${item.display_name}` : `โหลดรูปขนาดเว็บของ ${item.display_name}`}
                      title={hasOriginal(item) ? "โหลดต้นฉบับ" : "โหลดรูปขนาดเว็บ (ไม่มีต้นฉบับ)"}
                      className={cn(
                        "inline-flex size-9 flex-none items-center justify-center rounded-xl text-r-text-2 ring-1 ring-r-line ring-inset transition hover:text-r-text disabled:opacity-50",
                        REVIEW_FOCUS
                      )}
                    >
                      {busy === `dl-${item.id}` ? <Spinner /> : <Download className="size-4" aria-hidden />}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-6 space-y-6">
          {batches.map((batch) => {
            const { first } = batch;
            const ids = batch.items.map((item) => item.id);
            const batchBusy = busy === batch.key;
            const batchOriginals = batch.items.filter((item) => item.original_path).map((item) => item.id);
            const zipKey = `zip-${batch.key}`;
            return (
              <section key={batch.key} className="rounded-3xl bg-r-bg p-4 ring-1 ring-white/10 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={first.avatar_url || FANART_AVATAR_DEFAULT}
                      alt=""
                      className="size-10 rounded-full object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-r-text">{first.display_name}</p>
                      <p className="truncate text-sm text-r-text-2/80">
                        {contactLabel(first.contact_channel, first.contact_handle)}
                        {first.contact_discord ? ` · Discord · ${first.contact_discord}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-xs text-r-text-2/75">
                    <p>{DATE_TIME.format(new Date(first.created_at))}</p>
                    <p className="mt-0.5">{batch.items.length} รูปในชุดนี้</p>
                  </div>
                </div>

                <p
                  className={cn(
                    "mt-3 flex items-start gap-1.5 rounded-xl px-3 py-2 text-xs leading-relaxed",
                    first.consent_at ? "bg-[#7ad6a0]/10 text-[#bfeccf]" : "bg-white/5 text-r-text-2/70"
                  )}
                >
                  {first.consent_at ? (
                    <>
                      <Check className="mt-0.5 size-3.5 flex-none" strokeWidth={3} aria-hidden />
                      ยินยอม: {FANART_CONSENT_SUMMARY[first.consent_version ?? ""] ?? "ให้ใช้ตกแต่งคาเฟ่และโปรเจกต์วันเกิด"} ·{" "}
                      {DATE_TIME.format(new Date(first.consent_at))}
                      {first.consent_version ? ` · ข้อความฉบับ ${first.consent_version}` : ""}
                    </>
                  ) : (
                    "ไม่มีบันทึกการยินยอม (ส่งก่อนมีช่องติ๊กยินยอม)"
                  )}
                </p>

                <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {batch.items.map((item, index) => {
                    const fit = printFit(item.width, item.height);
                    const credit = creditOf(item);
                    const flag = creditFlag(item);
                    const saving = working?.ids.includes(item.id) ?? false;
                    const position = ordered.findIndex((entry) => entry.item.id === item.id);
                    return (
                      <li
                        key={item.id}
                        id={`fanart-item-${item.id}`}
                        aria-busy={saving}
                        className={cn(
                          "relative scroll-mt-24 overflow-hidden rounded-2xl bg-black/30 ring-1 ring-white/10 transition-opacity",
                          (selected.has(item.id) || flashId === item.id) && "bg-r-acc/[0.06] ring-2 ring-r-acc/60",
                          saving && "opacity-60"
                        )}
                      >
                        <div className="absolute top-1 left-1 z-10">
                          <ReviewCheck
                            checked={selected.has(item.id)}
                            onChange={() => toggleSelected(item.id)}
                            label={`เลือกรูปที่ ${index + 1} ของ ${item.display_name}`}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewing(position)}
                          disabled={saving}
                          aria-label={`ขยายดูรูปที่ ${index + 1} ของ ${item.display_name}`}
                          className="relative block w-full cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-r-text-2 disabled:cursor-wait"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.art_url}
                            alt=""
                            className="h-64 w-full bg-black/40 object-contain sm:aspect-[4/5] sm:h-auto"
                          />
                          {saving ? (
                            <span className="absolute inset-0 flex items-center justify-center bg-black/55">
                              <Spinner className="size-7 border-[3px] text-r-text-2" />
                            </span>
                          ) : null}
                        </button>
                        <div className="space-y-2 p-3">
                          <div className="space-y-1">
                            <p className="flex min-w-0 items-baseline gap-1 text-[12.5px] text-r-text">
                              <span className="flex-none">เครดิต:</span>
                              <span className="truncate">{credit.name}</span>
                            </p>
                            {credit.link ? (
                              <a
                                href={creditHref(credit.link)}
                                target="_blank"
                                rel="noreferrer noopener"
                                className="block truncate text-[11.5px] text-r-text-2 underline underline-offset-2 hover:text-r-text"
                              >
                                {creditLabel(credit.link)}
                                {credit.link.type === "url" ? " ↗" : ""}
                              </a>
                            ) : null}
                            {flag ? (
                              <span
                                className={cn(
                                  "inline-flex rounded-full px-2 py-0.5 text-[10.5px]",
                                  flag.warn ? "bg-[#ffd27a]/15 text-[#ffd27a]" : "bg-white/[0.06] text-r-text-2/70"
                                )}
                              >
                                {flag.text}
                              </span>
                            ) : null}
                          </div>
                          {item.original_path ? (
                            <p className="text-xs text-r-text-2/80">
                              {item.width && item.height ? `${item.width} × ${item.height} px · ` : ""}
                              {item.original_bytes ? `${formatMegabytes(item.original_bytes)} · ` : ""}
                              {TYPE_LABEL[item.original_type ?? ""] ?? "รูป"}
                              {fit ? (
                                <span className="ml-1.5 rounded-full bg-r-pri/15 px-2 py-0.5 text-[11px] text-r-text-2">
                                  {fit}
                                </span>
                              ) : null}
                            </p>
                          ) : (
                            <p className="text-xs text-r-text-2/60">ไม่มีไฟล์ต้นฉบับ (เก็บแค่ขนาด 2048 px)</p>
                          )}
                          <div className="flex flex-wrap gap-2">
                            {item.original_path ? (
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => downloadOriginal(item)}
                                className={OUTLINE}
                              >
                                <Download className="size-3.5" aria-hidden />
                                {busy === `dl-${item.id}`
                                  ? "กำลังเตรียม…"
                                  : item.original_type === "image/webp"
                                    ? "ต้นฉบับ (PNG)"
                                    : "ดาวน์โหลดต้นฉบับ"}
                              </button>
                            ) : null}
                            {tab === "pending" ? (
                              <>
                                <ReviewIconButton
                                  tone="approve"
                                  showLabel
                                  disabled={busy !== null}
                                  onClick={() => setConfirm({ action: "approve", rows: [item], key: item.id, scope: "one" })}
                                  icon={workingLabel(item.id, "approve") ? <Spinner /> : <CheckCircle2 className="size-4" aria-hidden />}
                                  label="อนุมัติ"
                                />
                                <ReviewIconButton
                                  tone="reject"
                                  showLabel
                                  disabled={busy !== null}
                                  onClick={() => setConfirm({ action: "reject", rows: [item], key: item.id, scope: "one" })}
                                  icon={workingLabel(item.id, "reject") ? <Spinner /> : <XCircle className="size-4" aria-hidden />}
                                  label="ปฏิเสธ"
                                />
                              </>
                            ) : (
                              <>
                                <ReviewIconButton
                                  tone={tab === "approved" ? "neutral" : "approve"}
                                  showLabel
                                  disabled={busy !== null}
                                  onClick={() => act([item.id], tab === "approved" ? "hide" : "unhide", item.id)}
                                  icon={
                                    workingLabel(item.id, tab === "approved" ? "hide" : "unhide") ? (
                                      <Spinner />
                                    ) : tab === "approved" ? (
                                      <EyeOff className="size-4" aria-hidden />
                                    ) : (
                                      <Eye className="size-4" aria-hidden />
                                    )
                                  }
                                  label={tab === "approved" ? "ซ่อน" : "แสดงอีกครั้ง"}
                                />
                                <button
                                  type="button"
                                  disabled={busy !== null}
                                  onClick={() => {
                                    if (confirmDelete === item.id) void act([item.id], "delete", item.id);
                                    else setConfirmDelete(item.id);
                                  }}
                                  className={cn(OUTLINE, confirmDelete === item.id && DANGER)}
                                >
                                  {workingLabel(item.id, "delete") ? <Spinner /> : null}
                                  {workingLabel(item.id, "delete") ??
                                    (confirmDelete === item.id ? "ยืนยันลบถาวร" : "ลบ")}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {batch.items.length > 1 || batchOriginals.length > 1 ? (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                    {batchOriginals.length > 1 ? (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() =>
                          downloadZipOf(
                            { ids: batchOriginals },
                            `mild-r-fanart-${first.created_at.slice(0, 10).replaceAll("-", "")}-${batch.key.slice(0, 8)}.zip`,
                            zipKey
                          )
                        }
                        className={OUTLINE}
                      >
                        <FolderDown className="size-3.5" aria-hidden />
                        {busy === zipKey && zipProgress ? zipProgress : `ดาวน์โหลดทั้งชุด (ZIP)`}
                      </button>
                    ) : null}
                    {tab === "pending" && batch.items.length > 1 ? (
                      <>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => setConfirm({ action: "approve", rows: batch.items, key: batch.key, scope: "batch" })}
                      className={PRIMARY}
                    >
                      {batchBusy && working?.action === "approve" ? <Spinner /> : <Check className="size-3.5" aria-hidden />}
                      {workingLabel(batch.key, "approve") ?? `อนุมัติทั้งชุด (${ids.length})`}
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => setConfirm({ action: "reject", rows: batch.items, key: batch.key, scope: "batch" })}
                      className={OUTLINE}
                    >
                      {batchBusy && working?.action === "reject" ? <Spinner /> : <X className="size-3.5" aria-hidden />}
                      {workingLabel(batch.key, "reject") ?? "ปฏิเสธทั้งชุด"}
                    </button>
                      </>
                    ) : null}
                    {tab !== "pending" && batch.items.length > 1 ? (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => act(ids, tab === "approved" ? "hide" : "unhide", batch.key)}
                        className={OUTLINE}
                      >
                        {batchBusy ? <Spinner /> : null}
                        {workingLabel(batch.key, tab === "approved" ? "hide" : "unhide") ??
                          (tab === "approved" ? `ซ่อนทั้งชุด (${ids.length})` : `แสดงทั้งชุด (${ids.length})`)}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      <ImageLightbox
        items={lightboxItems}
        activeIndex={viewing !== null && viewing < lightboxItems.length ? viewing : null}
        onActiveIndexChange={setViewing}
        prevLabel="รูปก่อนหน้า"
        nextLabel="รูปถัดไป"
        subtitle={
          viewed ? (
            <>
              {tab === "all" ? <span>{STATUS_INFO[viewed.status].label}</span> : null}
              {viewed.width && viewed.height ? <span>{`${viewed.width} × ${viewed.height} px`}</span> : null}
              {printFit(viewed.width, viewed.height) ? <span>{printFit(viewed.width, viewed.height)}</span> : null}
              <span>{creditText(creditOf(viewed))}</span>
            </>
          ) : null
        }
        headerAside={
          viewed && tab === "all" ? (
            <span className="flex gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void downloadItem(viewed)}
                aria-label={hasOriginal(viewed) ? "โหลดต้นฉบับ" : "โหลดรูปขนาดเว็บ"}
                className={OUTLINE}
              >
                {busy === `dl-${viewed.id}` ? <Spinner /> : <Download className="size-3.5" aria-hidden />}
                <span className="hidden sm:inline">{hasOriginal(viewed) ? "ต้นฉบับ" : "ขนาดเว็บ"}</span>
              </button>
              {STATUS_INFO[viewed.status].tab ? (
                <button type="button" onClick={() => void goToTab(viewed)} className={OUTLINE}>
                  ไปแท็บ {STATUS_INFO[viewed.status].label} →
                </button>
              ) : null}
            </span>
          ) : viewed?.original_path && viewed.status !== "rejected" ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => downloadOriginal(viewed)}
              className={OUTLINE}
            >
              {busy === `dl-${viewed.id}` ? <Spinner /> : <Download className="size-3.5" aria-hidden />}
              <span className="hidden sm:inline">
                {busy === `dl-${viewed.id}` ? "กำลังเตรียม…" : "ต้นฉบับ"}
              </span>
            </button>
          ) : null
        }
      />

      <AdminConfirmDialog
        open={confirm !== null}
        tone={confirm?.action ?? "approve"}
        title={
          confirm
            ? `${confirm.action === "approve" ? "Approve" : "Reject"} ${
                confirm.rows.length > 1 ? `${confirm.scope === "all" ? "ทั้งหมด " : confirm.scope === "selected" ? "ที่เลือก " : "ทั้งชุด "}${confirm.rows.length} รูป` : "รูปนี้"
              }?`
            : ""
        }
        description={
          confirm?.action === "reject"
            ? "ไม่ขึ้นหน้าแฟนอาร์ต และไฟล์ต้นฉบับจะถูกลบ กู้คืนไม่ได้"
            : "จะขึ้นหน้าแฟนอาร์ตบนเว็บ (ซ่อนทีหลังได้ในแท็บ อนุมัติแล้ว)"
        }
        items={(confirm?.rows ?? []).map((row) => ({ id: row.id, name: row.display_name, imageUrl: row.art_url }))}
        confirmLabel={
          confirm
            ? `ยืนยัน ${confirm.action === "approve" ? "Approve" : "Reject"}${confirm.rows.length > 1 ? ` ${confirm.rows.length} รูป` : ""}`
            : ""
        }
        busy={confirmRunning}
        progress={confirm && confirmRunning ? workingLabel(confirm.key, confirm.action) : null}
        onConfirm={() => void runConfirm()}
        onCancel={() => setConfirm(null)}
      />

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
              disabled={busy !== null}
              onClick={() => setConfirm({ action: "reject", rows: selectedRows, key: "selected", scope: "selected" })}
              icon={<XCircle className="size-4" aria-hidden />}
              label={`ปฏิเสธ ${selectedRows.length}`}
            />
            <ReviewButton
              tone="approve"
              disabled={busy !== null}
              onClick={() => setConfirm({ action: "approve", rows: selectedRows, key: "selected", scope: "selected" })}
              icon={<CheckCircle2 className="size-4" aria-hidden />}
              label={`อนุมัติ ${selectedRows.length}`}
            />
          </>
        ) : (
          <ReviewButton
            tone={tab === "approved" ? "neutral" : "approve"}
            disabled={busy !== null}
            onClick={() => void act(selectedRows.map((row) => row.id), tab === "approved" ? "hide" : "unhide", "selected")}
            icon={tab === "approved" ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            label={
              workingLabel("selected", tab === "approved" ? "hide" : "unhide") ??
              `${tab === "approved" ? "ซ่อน" : "แสดงอีกครั้ง"} ${selectedRows.length}`
            }
          />
        )}
      </ReviewSelectBar>

      {focusQueue ? null : <ToastDock raised={selectedRows.length > 0}>{undoToast.node}</ToastDock>}

      {focusQueue ? (
        <ReviewFocusMode
          open
          title="ตรวจทีละรูป · แฟนอาร์ต"
          items={focusQueue}
          getId={(row) => row.id}
          approveNote="อนุมัติแล้วรูปขึ้นหน้าแฟนอาร์ตทันที (ซ่อนทีหลังได้)"
          rejectNote="รูปจะไม่ขึ้นเว็บ และไฟล์ต้นฉบับจะถูกลบ กู้คืนไม่ได้"
          onApprove={async (row) => {
            const ok = await post(row.id, "approve");
            if (ok) {
              notifyPendingChanged();
              showDone("approve", [row.id]);
            }
            return ok;
          }}
          onReject={async (row) => {
            const ok = await post(row.id, "reject");
            if (ok) {
              notifyPendingChanged();
              showDone("reject", [row.id]);
            }
            return ok;
          }}
          onClose={() => {
            setFocusQueue(null);
            void load(tab);
          }}
          toast={undoToast.node}
          renderItem={(row) => {
            const credit = creditOf(row);
            const flag = creditFlag(row);
            const fit = printFit(row.width, row.height);
            const sameBatch = row.batch_id ? focusQueue.filter((other) => other.batch_id === row.batch_id) : [row];
            return (
              <div className="grid gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={row.art_url}
                  alt={`แฟนอาร์ตจาก ${row.display_name}`}
                  className="mx-auto max-h-[52dvh] w-auto rounded-2xl bg-black/30 object-contain ring-1 ring-r-line md:max-h-[72dvh]"
                />
                <div className="space-y-3 text-sm">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={row.avatar_url || FANART_AVATAR_DEFAULT} alt="" className="size-10 rounded-full object-cover" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-r-text">{row.display_name}</p>
                      <p className="truncate text-xs text-r-text-3">
                        {contactLabel(row.contact_channel, row.contact_handle)}
                        {row.contact_discord ? ` · Discord · ${row.contact_discord}` : ""}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-r-text-3">
                    {DATE_TIME.format(new Date(row.created_at))}
                    {sameBatch.length > 1 ? ` · ชุดเดียวกัน ${sameBatch.length} รูป (รูปที่ ${sameBatch.indexOf(row) + 1})` : ""}
                  </p>
                  <p className={cn("rounded-xl px-3 py-2 text-xs leading-relaxed", row.consent_at ? "bg-r-acc/10 text-r-text-2" : "bg-white/5 text-r-text-3")}>
                    {row.consent_at
                      ? `ยินยอม: ${FANART_CONSENT_SUMMARY[row.consent_version ?? ""] ?? "ให้ใช้ตกแต่งคาเฟ่และโปรเจกต์วันเกิด"}`
                      : "ไม่มีบันทึกการยินยอม (ส่งก่อนมีช่องติ๊กยินยอม)"}
                  </p>
                  <div className="space-y-1">
                    <p className="text-r-text">เครดิต: {credit.name}</p>
                    {credit.link ? (
                      <a
                        href={creditHref(credit.link)}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="block truncate text-xs text-r-text-2 underline underline-offset-2 hover:text-r-text"
                      >
                        {creditLabel(credit.link)}
                        {credit.link.type === "url" ? " ↗" : ""}
                      </a>
                    ) : null}
                    {flag ? (
                      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px]", flag.warn ? "bg-r-pri/15 text-r-text" : "bg-white/[0.06] text-r-text-3")}>
                        {flag.text}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-r-text-3">
                    {row.width && row.height ? `${row.width} × ${row.height} px` : "ไม่ทราบขนาด"}
                    {fit ? ` · ${fit}` : ""}
                    {row.original_path ? "" : " · ไม่มีไฟล์ต้นฉบับ"}
                  </p>
                </div>
              </div>
            );
          }}
        />
      ) : null}
    </div>
  );
}
