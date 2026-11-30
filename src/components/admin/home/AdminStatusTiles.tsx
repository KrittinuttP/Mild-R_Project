import Link from "next/link";
import { AlertTriangle, ChevronRight, Coins, Radio, Settings2 } from "lucide-react";
import type { ReactNode } from "react";

import { timeAgo } from "@/components/admin/home/admin-time";
import { CAFE_CONTENT_SECTION_KEYS } from "@/lib/cafe-visibility";
import { loadCafeVisibility } from "@/lib/cafe-visibility-store";
import { loadSyncLogs } from "@/lib/sync-logs";
import { cn } from "@/lib/utils";
import { loadXCreditBalance } from "@/lib/x-credits";
import { LOW_BALANCE_CREDITS } from "@/lib/x-credits-pricing";

const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

type Tone = "ok" | "warn" | "muted";

const TILE =
  "group flex min-h-[92px] items-start gap-3 rounded-2xl bg-white/[0.025] p-4 ring-1 ring-r-line ring-inset transition hover:bg-white/[0.045] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

function Tile({
  href,
  icon,
  label,
  value,
  note,
  tone,
  cafe,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  value: ReactNode;
  note: ReactNode;
  tone: Tone;
  cafe?: boolean;
}) {
  return (
    <Link href={href} prefetch={false} className={TILE}>
      <span
        className={cn(
          "flex size-9 flex-none items-center justify-center rounded-xl",
          cafe ? "bg-cafe-gold/15 text-cafe-gold-soft" : tone === "warn" ? "bg-r-pri/15 text-r-pri" : "bg-white/[0.05] text-r-text-2"
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-xs", cafe ? "text-cafe-gold-soft" : "text-r-text-3")}>{label}</span>
        <span className="mt-0.5 block text-lg font-semibold text-r-text tabular-nums">{value}</span>
        <span
          className={cn(
            "mt-0.5 flex items-center gap-1 text-xs",
            tone === "warn" ? "text-r-pri" : tone === "ok" ? "text-r-acc" : "text-r-text-3"
          )}
        >
          {note}
        </span>
      </span>
      <ChevronRight className="mt-1 size-4 flex-none text-r-text-3 transition group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

export function StatusTileSkeleton() {
  return (
    <div className="flex min-h-[92px] items-start gap-3 rounded-2xl bg-white/[0.025] p-4 ring-1 ring-r-line ring-inset" aria-hidden>
      <span className="size-9 flex-none animate-pulse rounded-xl bg-white/[0.06]" />
      <span className="flex-1 space-y-2 pt-0.5">
        <span className="block h-3 w-16 animate-pulse rounded bg-white/[0.06]" />
        <span className="block h-5 w-24 animate-pulse rounded bg-white/[0.06]" />
        <span className="block h-3 w-20 animate-pulse rounded bg-white/[0.06]" />
      </span>
    </div>
  );
}

/** twitterapi.io balance — a slow edge call, so the page streams it in. */
export async function XCreditTile() {
  const balance = await loadXCreditBalance();
  if (!balance.ok || balance.credits == null) {
    return (
      <Tile
        href="/admin/x-credits"
        icon={<Coins className="size-[18px]" aria-hidden />}
        label="เครดิต X"
        value="—"
        note={<><AlertTriangle className="size-3.5" aria-hidden />อ่านยอดไม่ได้</>}
        tone="warn"
      />
    );
  }
  const low = balance.credits < LOW_BALANCE_CREDITS;
  return (
    <Tile
      href="/admin/x-credits"
      icon={<Coins className="size-[18px]" aria-hidden />}
      label="เครดิต X"
      value={fmt.format(balance.credits)}
      note={low ? <><AlertTriangle className="size-3.5" aria-hidden />ใกล้หมด ควรเติม</> : "ยังพอใช้"}
      tone={low ? "warn" : "ok"}
    />
  );
}

/** Last run of the main YouTube sync job. */
export async function SyncTile() {
  const [last] = await loadSyncLogs({ limit: 1, sourceTab: "main" });
  if (!last) {
    return (
      <Tile
        href="/live/ops"
        icon={<Radio className="size-[18px]" aria-hidden />}
        label="Sync YouTube"
        value="—"
        note="ยังไม่มีบันทึก"
        tone="muted"
      />
    );
  }
  const failed = last.status === "error";
  return (
    <Tile
      href="/live/ops"
      icon={<Radio className="size-[18px]" aria-hidden />}
      label="Sync YouTube"
      value={timeAgo(last.created_at)}
      note={failed ? <><AlertTriangle className="size-3.5" aria-hidden />รอบล่าสุดมีปัญหา</> : last.status === "skipped" ? "รอบล่าสุดไม่มีของใหม่" : "รอบล่าสุดปกติ"}
      tone={failed ? "warn" : last.status === "skipped" ? "muted" : "ok"}
    />
  );
}

/** How many cafe content sections are open on /cafe. */
export async function CafeTile() {
  const visibility = await loadCafeVisibility();
  const open = CAFE_CONTENT_SECTION_KEYS.filter((key) => visibility[key]).length;
  const total = CAFE_CONTENT_SECTION_KEYS.length;
  return (
    <Tile
      href="/cafe/settings"
      icon={<Settings2 className="size-[18px]" aria-hidden />}
      label="คาเฟ่ · Sherlock Sweetie"
      value={`เปิด ${open} / ${total} ส่วน`}
      note={open === 0 ? "ยังปิดทุกส่วน" : open === total ? "เปิดครบทุกส่วน" : "ตั้งค่าการเปิดแต่ละส่วน"}
      tone="muted"
      cafe
    />
  );
}
