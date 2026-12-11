"use client";

import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock, Menu, X } from "lucide-react";

import { KEYHOLE } from "@/components/cafe/board/brass";
import { SherlockSweetieLogo } from "@/components/cafe/SherlockSweetieLogo";
import { buttonVariants } from "@/components/ui/button";
import { useNow } from "@/hooks/useNow";
import { preorderIsListed } from "@/lib/cafe-visibility";
import { scrollToHashTarget } from "@/lib/scroll-to-hash";
import { cn } from "@/lib/utils";

const THAI = "font-[family-name:var(--font-cafe-thai),serif]";
const SERIF_LABEL = "font-[family-name:var(--font-cafe-serif),serif]";
import type { CafePage } from "@/types/vtuber";

/** `labelLocal`: the Thai name, shown big in the phone menu (the English label sits under it). */
type CafeNavLink =
  | { label: string; labelLocal?: string; kind: "section"; hash: string }
  | { label: string; labelLocal?: string; kind: "page"; href: string }
  | { label: string; labelLocal?: string; kind: "external"; href: string };

const CAFE_NAV: CafeNavLink[] = [
  { kind: "section", hash: "#overview", label: "Overview", labelLocal: "ภาพรวมงาน" },
  { kind: "section", hash: "#menu", label: "Menu · Pre-order", labelLocal: "เสบียงนักสืบ" },
  { kind: "section", hash: "#activities", label: "Activities", labelLocal: "กิจกรรมในงาน" },
  { kind: "section", hash: "#goods", label: "Clue Dossier", labelLocal: "แฟ้มรวบรวมเบาะแส" },
  { kind: "section", hash: "#venue-menu", label: "Venue Menu", labelLocal: "เมนูร้าน" },
];

/** Only listed while the section is on and has something to show. */
const FEED_NAV: Record<"notices" | "tapes", CafeNavLink> = {
  notices: { kind: "section", hash: "#notices", label: "News", labelLocal: "ประกาศ" },
  tapes: { kind: "section", hash: "#tapes", label: "Videos", labelLocal: "คลิป" },
};

/** Sealed sections leave the menu; one "Sealed Files" link (with a lock) points at the stack. */
const SEALED_NAV: CafeNavLink = { kind: "section", hash: "#sealed", label: "Sealed Files", labelLocal: "แฟ้มที่ยังปิดผนึก" };
const SEALED_HASH: Record<string, "menu" | "venue" | "activities" | "goods" | "story"> = {
  "#menu": "menu",
  "#venue-menu": "venue",
  "#activities": "activities",
  "#goods": "goods",
};

export type CafeSealedNav = {
  menu: boolean;
  venue: boolean;
  activities: boolean;
  /** Missions sealed. The gold header button now goes to the online case file and no longer reads this. */
  missions?: boolean;
  goods: boolean;
  story: boolean;
  any: boolean;
};

function isSealedLink(link: CafeNavLink) {
  return link.kind === "section" && link.hash === "#sealed";
}

type CafeHeaderProps = {
  cafe: CafePage;
  mildRHomeHref?: string;
  showMainSiteLink?: boolean;
  /** Notice Board / Case Tapes are on the page (section on and not empty). */
  feedLinks?: { notices: boolean; tapes: boolean };
  /** Sections switched off in /cafe/settings (see `cafeSealedNav`). */
  sealed?: CafeSealedNav;
};

export function CafeHeader({
  cafe,
  mildRHomeHref = "/",
  showMainSiteLink = true,
  feedLinks,
  sealed,
}: CafeHeaderProps) {
  const pathname = usePathname();
  // `/` too: on the cafe domain the home is served at `/` (see proxy.ts).
  const onCafeRoot = pathname === "/" || pathname === "/cafe" || pathname === "/cafe/";
  const onEventPage =
    pathname === "/cafe/event" || pathname === "/cafe/event/";
  const onSecretPreview =
    pathname === "/cafe/secret" || pathname === "/cafe/secret/";
  const showHomeLink = showMainSiteLink || onSecretPreview;
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const masthead = cafe.edition?.masthead ?? cafe.title;
  // "Pre-order" in the menu link only while booking is open (the server drops
  // the preorder before it starts); checked each minute to drop it at closing.
  const now = useNow(60_000, Boolean(cafe.preorder));
  const bookingOpen =
    Boolean(cafe.preorder) && (now === null || preorderIsListed(cafe.preorder, now));
  const nav = [
    ...CAFE_NAV.filter(
      (link) => !(link.kind === "section" && SEALED_HASH[link.hash] && sealed?.[SEALED_HASH[link.hash]])
    ),
    ...(feedLinks?.notices ? [FEED_NAV.notices] : []),
    ...(feedLinks?.tapes ? [FEED_NAV.tapes] : []),
    ...(sealed?.any ? [SEALED_NAV] : []),
  ].map((link) =>
    link.kind === "section" && link.hash === "#menu" && !bookingOpen
      ? { ...link, label: "Menu" }
      : link
  );

  // Gold button to the online case file (/cafe/hunt/online): the event day is over, so the way in now
  // goes to the online game (always open), not the on-site missions.
  const showCaseFile = true;
  const onCaseFile = pathname?.startsWith("/cafe/hunt/online") ?? false;
  const caseFileButton = (className: string) => (
    <Link
      href="/cafe/hunt/online"
      onClick={() => setOpen(false)}
      aria-current={onCaseFile ? "page" : undefined}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 bg-[linear-gradient(180deg,#d6b25e,var(--color-cafe-gold)_55%,#b88f3a)] font-semibold whitespace-nowrap text-cafe-ink shadow-[0_6px_14px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,240,200,0.5)] transition hover:brightness-110 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-cream",
        "min-h-9 px-3 text-[13px]",
        className
      )}
    >
      <svg viewBox="0 10 64 112" className="h-3.5 w-auto fill-cafe-ink" aria-hidden>
        <path d={KEYHOLE} />
      </svg>
      แฟ้มคดีออนไลน์
    </Link>
  );

  const resolveHref = (link: CafeNavLink) => {
    if (link.kind === "section") {
      return onCafeRoot ? link.hash : `/cafe${link.hash}`;
    }
    return link.href;
  };

  const handleNavClick = (
    event: MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    setOpen(false);

    const hashIndex = href.indexOf("#");
    if (hashIndex === -1) return;

    const hash = href.slice(hashIndex);
    const path = href.slice(0, hashIndex) || "/cafe";

    if (onCafeRoot && (path === "" || path === "/cafe")) {
      event.preventDefault();
      scrollToHashTarget(hash, "smooth");
      if (window.location.hash !== hash) {
        history.pushState(null, "", hash);
      }
    }
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-[background-color,backdrop-filter,border-color] duration-300",
        scrolled || open
          ? "border-b border-cafe-gold/25 bg-cafe-ground/88 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      )}
    >
      <div className="mx-auto flex min-h-[62px] max-w-[1280px] items-center justify-between gap-3 px-5 pt-[env(safe-area-inset-top)] sm:h-[76px] sm:gap-4 sm:px-8">
        <div className="min-w-0 flex-1">
          <Link
            href="/cafe"
            aria-label={masthead}
            className="flex min-w-0 text-[21px] whitespace-nowrap sm:text-[25px]"
            onClick={(event) => {
              if (onCafeRoot) {
                event.preventDefault();
                scrollToHashTarget("#overview", "smooth");
                if (window.location.hash !== "#overview") {
                  history.pushState(null, "", "#overview");
                }
              }
              setOpen(false);
            }}
          >
            <SherlockSweetieLogo variant="bar" label={masthead} as="span" />
          </Link>
          {/* Date and case no. live on the overview board, not here. */}
          {showHomeLink ? (
            <Link
              href={mildRHomeHref}
              className="mt-0.5 hidden text-[0.65rem] tracking-[0.18em] text-cafe-gold uppercase transition hover:text-cafe-gold-soft sm:inline-block"
            >
              เว็บหลัก →
            </Link>
          ) : null}
        </div>

        <nav
          className="hidden items-center gap-1 min-[1280px]:flex"
          aria-label="Cafe"
        >
          {nav.map((link, index) => {
            const href = resolveHref(link);
            const active =
              link.kind === "page" &&
              (link.href === pathname ||
                (link.href === "/cafe/event" && onEventPage));
            return (
              <span key={link.label} className="flex items-center">
                {index > 0 ? (
                  <span
                    className="mx-2 text-cafe-gold/40 select-none"
                    aria-hidden
                  >
                    ·
                  </span>
                ) : null}
                <Link
                  href={href}
                  target={link.kind === "external" ? "_blank" : undefined}
                  rel={
                    link.kind === "external" ? "noopener noreferrer" : undefined
                  }
                  onClick={(event) => handleNavClick(event, href)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[0.72rem] tracking-[0.12em] uppercase transition",
                    link.kind === "section" &&
                      link.hash === "#menu" &&
                      "text-cafe-gold",
                    active
                      ? "bg-cafe-gold/15 text-cafe-cream"
                      : "hover:bg-white/[0.04] hover:text-cafe-cream",
                    !(link.kind === "section" && link.hash === "#menu") &&
                      !active &&
                      "text-cafe-muted"
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  {isSealedLink(link) ? <Lock className="mr-1.5 inline size-3 -translate-y-px" aria-hidden /> : null}
                  {link.label}
                </Link>
              </span>
            );
          })}
          {showCaseFile ? caseFileButton("ml-3") : null}
        </nav>

        {/* Phones (under 640px): no header button, the logo needs the room; the menu lists the mission file first. */}
        {showCaseFile ? caseFileButton("hidden min-[640px]:max-[1279px]:inline-flex") : null}
        <button
          type="button"
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "rounded-full text-cafe-cream min-[1280px]:hidden"
          )}
          aria-expanded={open}
          aria-controls="cafe-mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>

      {/* Phones and tablets: the menu fills the screen under the bar (the page behind is locked). */}
      <div
        id="cafe-mobile-nav"
        className={cn(
          "absolute inset-x-0 top-full h-[calc(100dvh-62px-env(safe-area-inset-top))] overflow-y-auto overscroll-contain border-t border-cafe-gold/20 bg-cafe-ground bg-[radial-gradient(ellipse_120%_60%_at_50%_0%,rgba(46,92,78,0.55),transparent_70%)] sm:h-[calc(100dvh-76px-env(safe-area-inset-top))] min-[1280px]:hidden",
          open ? "block" : "hidden"
        )}
      >
        <nav
          className="mx-auto flex max-w-xl flex-col px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8"
          aria-label="Cafe mobile"
        >
          {showCaseFile ? (
            <Link
              href="/cafe/hunt/online"
              aria-current={onCaseFile ? "page" : undefined}
              onClick={() => setOpen(false)}
              className="flex min-h-[52px] items-center justify-center gap-2.5 bg-[linear-gradient(180deg,#d6b25e,var(--color-cafe-gold)_55%,#b88f3a)] px-4 text-cafe-ink shadow-[0_10px_22px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,240,200,0.5)] transition hover:brightness-110 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-cream"
            >
              <svg viewBox="0 10 64 112" className="h-4 w-auto fill-cafe-ink" aria-hidden>
                <path d={KEYHOLE} />
              </svg>
              <span className={cn(THAI, "text-[17px] font-bold")}>แฟ้มคดีออนไลน์</span>
              <span className={cn(THAI, "text-[13px] font-medium opacity-80")}>· ตามหามายด์ทั้ง 5</span>
            </Link>
          ) : null}
          <ul className="mt-2.5 divide-y divide-cafe-gold/18">
            {nav.map((link) => {
              const href = resolveHref(link);
              const active =
                link.kind === "page" &&
                (link.href === pathname ||
                  (link.href === "/cafe/event" && onEventPage));
              return (
                <li key={link.label}>
                  <Link
                    href={href}
                    target={link.kind === "external" ? "_blank" : undefined}
                    rel={link.kind === "external" ? "noopener noreferrer" : undefined}
                    className="group flex min-h-16 items-center justify-between gap-3 px-1 py-3 transition focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold"
                    aria-current={active ? "page" : undefined}
                    onClick={(event) => handleNavClick(event, href)}
                  >
                    <span className="min-w-0">
                      <span className={cn(THAI, "flex items-center gap-2 text-[19px] leading-snug font-semibold text-cafe-cream group-hover:text-cafe-gold-soft")}>
                        {isSealedLink(link) ? <Lock className="size-4 text-cafe-gold" aria-hidden /> : null}
                        {link.labelLocal ?? link.label}
                      </span>
                      {link.labelLocal ? (
                        <span className={cn(SERIF_LABEL, "mt-0.5 block text-[11px] tracking-[0.2em] text-cafe-gold uppercase")}>
                          {link.label}
                        </span>
                      ) : null}
                    </span>
                    <span aria-hidden className="text-xl text-cafe-gold">
                      ›
                    </span>
                  </Link>
                </li>
              );
            })}
            {showHomeLink ? (
              <li>
                <Link
                  href={mildRHomeHref}
                  className="group flex min-h-16 items-center justify-between gap-3 px-1 py-3 transition"
                  onClick={() => setOpen(false)}
                >
                  <span>
                    <span className={cn(THAI, "block text-[19px] leading-snug font-semibold text-cafe-cream group-hover:text-cafe-gold-soft")}>
                      เว็บหลัก
                    </span>
                    <span className={cn(SERIF_LABEL, "mt-0.5 block text-[11px] tracking-[0.2em] text-cafe-gold uppercase")}>
                      Main site
                    </span>
                  </span>
                  <span aria-hidden className="text-xl text-cafe-gold">
                    ›
                  </span>
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>
      </div>
    </header>
  );
}
