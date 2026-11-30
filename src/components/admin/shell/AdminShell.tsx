"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ExternalLink, House, Inbox, Lock, Menu, PanelLeftClose, PanelLeftOpen, Upload } from "lucide-react";

import {
  ADMIN_HOME,
  ADMIN_NAV,
  activeAdminHref,
  type AdminNavGroup,
  type AdminNavItem,
  type PendingKey,
} from "@/components/admin/shell/admin-nav";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { heroNameFont } from "@/lib/hero-fonts";
import { cn } from "@/lib/utils";

type Counts = Record<PendingKey, number>;

const RAIL_KEY = "mild-r-admin-rail";
const COUNTS_EVERY_MS = 60_000;
const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

type AdminShellProps = {
  children: ReactNode;
  /** Server-loaded counts so the badges show on first paint. */
  initialCounts?: Partial<Counts>;
};

/** Review queue sizes for the menu badges; refreshed on focus and every minute. */
function usePendingCounts(initial: Partial<Counts> | undefined) {
  const [counts, setCounts] = useState<Counts>({ hbd: initial?.hbd ?? 0, fanart: initial?.fanart ?? 0 });
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/pending-counts", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { hbd?: { count?: number }; fanart?: { count?: number } };
      setCounts({ hbd: data.hbd?.count ?? 0, fanart: data.fanart?.count ?? 0 });
    } catch {
      /* badges stay as they were */
    }
  }, []);
  useEffect(() => {
    const first = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => void refresh(), COUNTS_EVERY_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("admin:pending-changed", onFocus);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("admin:pending-changed", onFocus);
    };
  }, [refresh]);
  return counts;
}

/** Review pages call this after approving / rejecting so the menu badges update at once. */
export function notifyPendingChanged() {
  window.dispatchEvent(new Event("admin:pending-changed"));
}

function Badge({ count, small }: { count: number; small?: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex flex-none items-center justify-center rounded-full bg-r-pri font-bold text-r-on-pri tabular-nums",
        small ? "h-4 min-w-4 px-1 text-[10px]" : "h-5 min-w-5 px-1.5 text-[11px]"
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function linkProps(item: AdminNavItem) {
  return item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
}

function SideItem({ item, active, count, wide }: { item: AdminNavItem; active: boolean; count: number; wide: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      prefetch={false}
      {...linkProps(item)}
      aria-current={active ? "page" : undefined}
      title={wide ? undefined : item.label}
      className={cn(
        "relative flex h-10 items-center gap-2.5 rounded-xl text-sm transition",
        wide ? "px-2.5" : "w-11 justify-center",
        active
          ? "bg-r-pri/15 text-r-text shadow-[inset_2px_0_0_var(--r-pri)]"
          : "text-r-text-2 hover:bg-white/[0.05] hover:text-r-text",
        FOCUS
      )}
    >
      <Icon className={cn("size-4 flex-none", active ? "text-r-pri" : "text-r-text-3")} aria-hidden />
      {wide ? (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.newTab ? <ExternalLink className="size-3.5 text-r-text-3" aria-hidden /> : null}
          <Badge count={count} />
        </>
      ) : count > 0 ? (
        <span className="absolute top-0.5 right-0">
          <Badge count={count} small />
        </span>
      ) : null}
    </Link>
  );
}

function GroupLabel({ group, wide }: { group: AdminNavGroup; wide: boolean }) {
  if (!group.label) return null;
  if (!wide) return <span aria-hidden className={cn("mx-auto my-2 block h-px w-6", group.cafe ? "bg-cafe-gold/60" : "bg-r-line")} />;
  return group.cafe ? (
    <p className="mx-2.5 mt-5 mb-1.5 flex items-center gap-1.5 text-[11px] tracking-wide text-cafe-gold-soft">
      <span aria-hidden className="size-1.5 rounded-full bg-cafe-gold" />
      {group.label}
    </p>
  ) : (
    <p className="mx-2.5 mt-4 mb-1.5 text-[11px] tracking-wide text-r-text-3">{group.label}</p>
  );
}

function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link href={ADMIN_HOME} className={cn("flex items-center gap-2 rounded-lg", FOCUS)} aria-label="หน้าแรกแอดมิน">
      <span className={cn(heroNameFont.variable, "font-r-name text-xl font-bold text-r-text")}>{compact ? "M" : "Mild-R"}</span>
      {compact ? null : <span className="rounded-full bg-r-acc/15 px-2 py-0.5 text-[11px] text-r-acc">admin</span>}
    </Link>
  );
}

export function AdminShell({ children, initialCounts }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const active = activeAdminHref(pathname);
  const counts = usePendingCounts(initialCounts);
  const [rail, setRail] = useState(false);
  const [sheet, setSheet] = useState<"review" | "menu" | null>(null);

  useEffect(() => {
    try {
      // Stored preference is browser-only, so it can't be the first render's state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRail(localStorage.getItem(RAIL_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);

  function toggleRail() {
    setRail((current) => {
      try {
        localStorage.setItem(RAIL_KEY, current ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !current;
    });
  }

  async function lock() {
    await fetch("/api/admin/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock" }),
    }).catch(() => undefined);
    router.replace(ADMIN_HOME);
    router.refresh();
  }

  const pending = counts.hbd + counts.fanart;

  /** Menu body for one width: `wide` shows labels (lg+ unless folded), else the icon rail. */
  const sideMenu = (wide: boolean) => (
    <>
      <div className={cn("flex h-16 flex-none items-center", wide ? "justify-between px-4" : "justify-center")}>
        <Logo compact={!wide} />
      </div>
      <nav aria-label="เมนูแอดมิน" className={cn("flex-1 overflow-y-auto pb-4 [scrollbar-color:rgb(255_255_255/0.12)_transparent] [scrollbar-width:thin]", wide ? "px-2" : "flex flex-col items-center px-1.5")}>
        {ADMIN_NAV.map((group) => (
          <div key={group.key} className={cn(!wide && "flex flex-col items-center")}>
            <GroupLabel group={group} wide={wide} />
            <div className={cn("flex flex-col gap-0.5", !wide && "items-center")}>
              {group.items.map((item) => (
                <SideItem
                  key={item.href}
                  item={item}
                  active={active === item.href}
                  count={item.badge ? counts[item.badge] : 0}
                  wide={wide}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className={cn("flex flex-none flex-col gap-0.5 border-t border-r-line py-3", wide ? "px-2" : "items-center px-1.5")}>
        <Link
          href="/"
          title={wide ? undefined : "ไปหน้าเว็บ"}
          className={cn(
            "flex h-9 items-center gap-2.5 rounded-xl text-[13px] text-r-text-3 transition hover:bg-white/[0.05] hover:text-r-text",
            wide ? "px-2.5" : "w-11 justify-center",
            FOCUS
          )}
        >
          <ExternalLink className="size-4" aria-hidden />
          {wide ? "ไปหน้าเว็บ" : null}
        </Link>
        <button
          type="button"
          onClick={() => void lock()}
          title={wide ? undefined : "ล็อกเซสชัน"}
          className={cn(
            "flex h-9 items-center gap-2.5 rounded-xl text-[13px] text-r-text-2 transition hover:bg-white/[0.05] hover:text-r-text",
            wide ? "px-2.5" : "w-11 justify-center",
            FOCUS
          )}
        >
          <Lock className="size-4" aria-hidden />
          {wide ? "ล็อกเซสชัน" : null}
        </button>
        <button
          type="button"
          onClick={toggleRail}
          aria-label={rail ? "ขยายเมนู" : "ย่อเมนูเหลือไอคอน"}
          className={cn(
            "mt-1 hidden h-9 items-center gap-2.5 rounded-xl text-[13px] text-r-text-3 transition hover:text-r-text lg:flex",
            wide ? "px-2.5" : "w-11 justify-center",
            FOCUS
          )}
        >
          {rail ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
          {wide ? "ย่อเมนู" : null}
        </button>
      </div>
    </>
  );

  const tabs: { key: string; label: string; icon: typeof House; href?: string; sheet?: "review" | "menu"; count?: number; on: boolean }[] = [
    { key: "home", label: "หน้าแรก", icon: House, href: ADMIN_HOME, on: active === ADMIN_HOME },
    { key: "review", label: "รอตรวจ", icon: Inbox, sheet: "review", count: pending, on: active === "/admin/hbd" || active === "/admin/fanart" },
    { key: "moments", label: "Moments", icon: Upload, href: "/admin/moments", on: active === "/admin/moments" || active === "/admin/x-gallery" },
    { key: "menu", label: "เมนู", icon: Menu, sheet: "menu", on: false },
  ];

  const sheetRow = (item: AdminNavItem) => {
    const Icon = item.icon;
    const count = item.badge ? counts[item.badge] : 0;
    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={false}
        {...linkProps(item)}
        onClick={() => setSheet(null)}
        className={cn("flex min-h-14 items-center gap-3 border-b border-r-line/60 py-2 text-r-text last:border-0", FOCUS)}
      >
        <Icon className="size-[18px] flex-none text-r-text-3" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px]">{item.label}</span>
          <span className="block truncate text-xs text-r-text-3">{item.description}</span>
        </span>
        <Badge count={count} />
        {item.newTab ? <ExternalLink className="size-4 text-r-text-3" aria-hidden /> : null}
      </Link>
    );
  };

  return (
    <div className="min-h-dvh bg-r-bg text-r-text md:flex">
      {/* md: icon rail · lg+: full menu (or rail when folded) */}
      <aside className="sticky top-0 hidden h-dvh w-[68px] flex-none flex-col border-r border-r-line bg-black/25 md:flex lg:hidden">
        {sideMenu(false)}
      </aside>
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh flex-none flex-col border-r border-r-line bg-black/25 lg:flex",
          rail ? "w-[68px]" : "w-[232px]"
        )}
      >
        {sideMenu(!rail)}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-r-line bg-r-bg/95 px-4 backdrop-blur md:hidden">
          <Logo />
          <button
            type="button"
            onClick={() => void lock()}
            aria-label="ล็อกเซสชัน"
            className={cn("flex size-10 items-center justify-center rounded-full text-r-text-3 hover:text-r-text", FOCUS)}
          >
            <Lock className="size-[18px]" aria-hidden />
          </button>
        </header>
        <main className="flex-1 px-4 pt-6 pb-28 sm:px-6 md:px-8 md:pt-8 md:pb-12 lg:px-10">{children}</main>
      </div>

      {/* phone: thumb-reach tabs */}
      <nav
        aria-label="เมนูแอดมิน"
        className="fixed inset-x-0 bottom-0 z-40 flex h-[68px] border-t border-r-line bg-r-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const className = cn(
            "relative flex flex-1 flex-col items-center gap-1 pt-2.5 text-[11px]",
            tab.on ? "text-r-pri" : "text-r-text-3",
            FOCUS
          );
          const inner = (
            <>
              <Icon className="size-5" aria-hidden />
              {tab.label}
              {tab.count ? (
                <span className="absolute top-1 left-[54%]">
                  <Badge count={tab.count} small />
                </span>
              ) : null}
            </>
          );
          return tab.href ? (
            <Link key={tab.key} href={tab.href} prefetch={false} aria-current={tab.on ? "page" : undefined} className={className}>
              {inner}
            </Link>
          ) : (
            <button key={tab.key} type="button" onClick={() => setSheet(tab.sheet ?? null)} className={className}>
              {inner}
            </button>
          );
        })}
      </nav>

      <Dialog open={sheet !== null} onOpenChange={(open) => (open ? undefined : setSheet(null))}>
        <DialogContent
          overlayClassName="bg-black/60"
          className="top-auto bottom-0 left-0 max-h-[80dvh] w-full max-w-none translate-x-0 translate-y-0 gap-1 overflow-y-auto rounded-t-3xl rounded-b-none bg-r-bg px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-r-text ring-1 ring-r-line sm:max-w-none md:hidden"
        >
          <DialogTitle className="mb-1 text-base font-semibold text-r-text">
            {sheet === "review" ? "รอตรวจ" : "เมนู"}
          </DialogTitle>
          {sheet === "review"
            ? ADMIN_NAV.find((group) => group.key === "review")?.items.map(sheetRow)
            : ADMIN_NAV.filter((group) => group.key === "system" || group.key === "cafe" || group.key === "moments").map((group) => (
                <div key={group.key} className="mt-3">
                  <p className={cn("text-xs", group.cafe ? "text-cafe-gold-soft" : "text-r-text-3")}>{group.label}</p>
                  {group.items.map(sheetRow)}
                </div>
              ))}
          {sheet === "menu" ? (
            <div className="mt-4 flex gap-2">
              <Link
                href="/"
                onClick={() => setSheet(null)}
                className={cn("flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm text-r-text-2 ring-1 ring-r-line ring-inset", FOCUS)}
              >
                <ExternalLink className="size-4" aria-hidden />
                ไปหน้าเว็บ
              </Link>
              <button
                type="button"
                onClick={() => void lock()}
                className={cn("flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm text-r-text-2 ring-1 ring-r-line ring-inset", FOCUS)}
              >
                <Lock className="size-4" aria-hidden />
                ล็อกเซสชัน
              </button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
