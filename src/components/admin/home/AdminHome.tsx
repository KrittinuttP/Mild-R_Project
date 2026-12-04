import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Brush, Cake, CheckCircle2, ExternalLink } from "lucide-react";

import { bangkokDay, timeAgo } from "@/components/admin/home/admin-time";
import { CafeTile, StatusTileSkeleton, SyncTile, XCreditTile } from "@/components/admin/home/AdminStatusTiles";
import { CopyLinkButton } from "@/components/admin/home/CopyLinkButton";
import type { PendingCounts, PendingQueue } from "@/lib/admin-pending";
import { cafeSiteOrigin } from "@/lib/cafe-host";
import { cn } from "@/lib/utils";

const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

const QUEUES = [
  { key: "hbd", href: "/admin/hbd", label: "คำอวยพร HBD", icon: Cake },
  { key: "fanart", href: "/admin/fanart", label: "แฟนอาร์ต", icon: Brush },
] as const;

/** Public pages the team pastes into posts and replies. */
const PUBLIC_LINKS = [
  { path: "/hbd/2026/upload", label: "ส่งการ์ดอวยพร HBD 2026" },
  { path: "/upload/hbd", label: "หน้าการ์ดอวยพรวันเกิด" },
  { path: "/upload/fanart", label: "ส่งแฟนอาร์ต" },
];

type CafeLink = {
  label: string;
  /** What the page is for, in a few words. */
  note: string;
  href: string;
  /** Shown under the label; the path only, so the row stays short. */
  shown: string;
  /** `public`: safe to paste into posts (gets a copy button). `team`: never share. */
  audience: "public" | "team";
  /** Holds the QR codes themselves: the link and its screenshots must not leave the team. */
  secret?: boolean;
};

/**
 * Everything the team opens on the cafe day, in one place. Public pages point
 * at the cafe domain when there is one (the admin domain does not serve them).
 */
function cafeDayLinks(): CafeLink[] {
  const cafe = cafeSiteOrigin();
  const onCafe = (path: string) => (cafe ? `${cafe}${path}` : path);
  return [
    { label: "สุ่มรางวัล", note: "รายชื่อ ล็อก บันทึกผู้ชนะ", href: "/admin/lucky-draw", shown: "/admin/lucky-draw", audience: "team" },
    { label: "QR ภารกิจ 01–04", note: "ให้ลูกค้าสแกน เปิดบนจอหรือพิมพ์", href: "/cafe/hunt/mission", shown: "/cafe/hunt/mission", audience: "team", secret: true },
    { label: "QR หลักฐาน 5 จุด", note: "สำหรับพิมพ์ติดในร้าน", href: onCafe("/cafe/hunt/qr"), shown: "/cafe/hunt/qr", audience: "team", secret: true },
    { label: "ตั้งค่าคาเฟ่", note: "เปิด/ปิดหน้าและ section", href: "/cafe/settings", shown: "/cafe/settings", audience: "team" },
    { label: "Wheel of Names", note: "วงล้อสุ่มผู้โชคดี", href: "https://wheelofnames.com/", shown: "wheelofnames.com", audience: "team" },
    // On the cafe domain the cafe home is `/`.
    { label: "หน้าคาเฟ่", note: "หน้าหลักของงาน", href: cafe ? `${cafe}/` : "/cafe", shown: cafe ? "/" : "/cafe", audience: "public" },
    { label: "แฟ้มภารกิจ", note: "4 ภารกิจ + ลงชื่อลุ้นรางวัล", href: onCafe("/cafe/hunt"), shown: "/cafe/hunt", audience: "public" },
  ];
}

function QueueCard({ queue, href, label, icon: Icon }: { queue: PendingQueue; href: string; label: string; icon: typeof Cake }) {
  if (queue.count === 0) {
    return (
      <Link
        href={href}
        prefetch={false}
        className={cn("flex items-center gap-3 rounded-2xl bg-r-acc/[0.06] px-4 py-3.5 ring-1 ring-r-acc/20 ring-inset transition hover:bg-r-acc/10", FOCUS)}
      >
        <CheckCircle2 className="size-5 flex-none text-r-acc" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-r-text">{label}</span>
          <span className="block text-xs text-r-acc">ตรวจครบแล้ว</span>
        </span>
        <span className="text-xs text-r-text-3">ดูรายการ</span>
      </Link>
    );
  }
  return (
    <Link
      href={href}
      prefetch={false}
      className={cn(
        "group flex items-center gap-4 rounded-2xl bg-r-pri/[0.07] p-4 ring-1 ring-r-pri/25 ring-inset transition hover:bg-r-pri/[0.11] sm:p-5",
        FOCUS
      )}
    >
      <span className="flex size-11 flex-none items-center justify-center rounded-2xl bg-r-pri/15 text-r-pri">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-r-text-2">{label}</span>
        <span className="mt-0.5 flex items-baseline gap-1.5">
          <span className="text-3xl leading-none font-semibold text-r-text tabular-nums">{queue.count}</span>
          <span className="text-sm text-r-text-2">รายการรอตรวจ</span>
        </span>
        {queue.latestAt ? <span className="mt-1 block text-xs text-r-text-3">ส่งมาล่าสุด {timeAgo(queue.latestAt)}</span> : null}
      </span>
      <span className="hidden flex-none items-center gap-1.5 rounded-full bg-r-pri px-4 py-2 text-sm font-semibold text-r-on-pri sm:inline-flex">
        เริ่มตรวจ
        <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
      </span>
      <ArrowRight className="size-5 flex-none text-r-pri sm:hidden" aria-hidden />
    </Link>
  );
}

export function AdminHome({ pending }: { pending: PendingCounts }) {
  const total = pending.hbd.count + pending.fanart.count;
  return (
    <div className="mx-auto max-w-4xl">
      <header>
        <p className="text-xs text-r-text-3">{bangkokDay()}</p>
        <h1 className="mt-1 text-2xl font-semibold text-r-text sm:text-3xl">ภาพรวม</h1>
        <p className="mt-1.5 text-sm text-r-text-2">
          {total > 0 ? `มีงานรอตรวจ ${total} รายการ` : "ไม่มีงานค้าง ตรวจครบทุกคิวแล้ว"}
        </p>
      </header>

      <section aria-labelledby="admin-inbox" className="mt-7">
        <h2 id="admin-inbox" className="mb-3 text-sm font-semibold text-r-text-2">
          รอตรวจ
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {QUEUES.map((queue) => (
            <QueueCard key={queue.key} queue={pending[queue.key]} href={queue.href} label={queue.label} icon={queue.icon} />
          ))}
        </div>
      </section>

      <section aria-labelledby="admin-cafe-links" className="mt-8">
        <h2 id="admin-cafe-links" className="mb-3 text-sm font-semibold text-r-text-2">
          ลิงก์สำคัญ · คาเฟ่ Sun 6 Dec
        </h2>
        <ul className="divide-y divide-r-line overflow-hidden rounded-2xl ring-1 ring-r-line ring-inset">
          {cafeDayLinks().map((link) => (
            <li key={link.label} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                {/* Every link opens in a new tab, so the admin home stays open during the event. */}
                <Link
                  href={link.href}
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn("inline-flex min-h-8 items-center gap-1.5 rounded text-sm text-r-text hover:text-r-pri", FOCUS)}
                >
                  {link.label}
                  <ExternalLink className="size-3.5 text-r-text-3" aria-hidden />
                </Link>
                <span className="block truncate text-xs text-r-text-3">
                  {link.note} · {link.shown}
                </span>
              </span>
              {link.audience === "public" ? (
                <CopyLinkButton path={link.href} label={link.label} />
              ) : (
                <span
                  className={cn(
                    "flex-none rounded-full px-2.5 py-1 text-xs ring-1 ring-inset",
                    link.secret ? "text-r-pri ring-r-pri/40" : "text-r-text-3 ring-r-line"
                  )}
                >
                  {link.secret ? "ห้ามแชร์" : "ทีมงาน"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="admin-status" className="mt-8">
        <h2 id="admin-status" className="mb-3 text-sm font-semibold text-r-text-2">
          สถานะระบบ
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Suspense fallback={<StatusTileSkeleton />}>
            <XCreditTile />
          </Suspense>
          <Suspense fallback={<StatusTileSkeleton />}>
            <SyncTile />
          </Suspense>
          <Suspense fallback={<StatusTileSkeleton />}>
            <CafeTile />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="admin-links" className="mt-8">
        <h2 id="admin-links" className="mb-3 text-sm font-semibold text-r-text-2">
          ลิงก์หน้าส่งงาน
        </h2>
        <ul className="divide-y divide-r-line overflow-hidden rounded-2xl ring-1 ring-r-line ring-inset">
          {PUBLIC_LINKS.map((link) => (
            <li key={link.path} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-r-text">{link.label}</span>
                <Link
                  href={link.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn("inline-flex items-center gap-1 rounded text-xs text-r-text-3 hover:text-r-text", FOCUS)}
                >
                  {link.path}
                  <ExternalLink className="size-3" aria-hidden />
                </Link>
              </span>
              <CopyLinkButton path={link.path} label={link.label} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
