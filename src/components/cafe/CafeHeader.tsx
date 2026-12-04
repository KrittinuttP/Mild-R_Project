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
import type { CafePage } from "@/types/vtuber";

type CafeNavLink =
  | { label: string; kind: "section"; hash: string }
  | { label: string; kind: "page"; href: string }
  | { label: string; kind: "external"; href: string };

const CAFE_NAV: CafeNavLink[] = [
  { kind: "section", hash: "#overview", label: "Overview" },
  { kind: "section", hash: "#menu", label: "Menu · Pre-order" },
  { kind: "section", hash: "#activities", label: "Activities" },
  { kind: "section", hash: "#goods", label: "Clue Dossier" },
  { kind: "section", hash: "#venue-menu", label: "Venue Menu" },
];

/** Only listed while the section is on and has something to show. */
const FEED_NAV: Record<"notices" | "tapes", CafeNavLink> = {
  notices: { kind: "section", hash: "#notices", label: "News" },
  tapes: { kind: "section", hash: "#tapes", label: "Videos" },
};

/** Sealed sections leave the menu; one "Sealed Files" link (with a lock) points at the stack. */
const SEALED_NAV: CafeNavLink = { kind: "section", hash: "#sealed", label: "Sealed Files" };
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
  /** Missions sealed: the mission file button is hidden. */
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

  // Gold button to the mission file (/cafe/hunt): the way in to the four missions and the prize entry.
  const showCaseFile = !sealed?.missions;
  const onCaseFile = pathname?.startsWith("/cafe/hunt") ?? false;
  // Below 640px the logo needs the width, so the button shows the keyhole only and the menu lists it by name.
  const caseFileButton = (className: string, iconOnly = false) => (
    <Link
      href="/cafe/hunt"
      onClick={() => setOpen(false)}
      aria-current={onCaseFile ? "page" : undefined}
      aria-label={iconOnly ? "แฟ้มภารกิจ" : undefined}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 bg-[linear-gradient(180deg,#d6b25e,var(--color-cafe-gold)_55%,#b88f3a)] font-semibold whitespace-nowrap text-cafe-ink shadow-[0_6px_14px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,240,200,0.5)] transition hover:brightness-110 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-cream",
        iconOnly ? "size-10 rounded-full" : "min-h-9 px-3 text-[13px]",
        className
      )}
    >
      <svg viewBox="0 10 64 112" className={cn("w-auto fill-cafe-ink", iconOnly ? "h-4" : "h-3.5")} aria-hidden>
        <path d={KEYHOLE} />
      </svg>
      {iconOnly ? null : "แฟ้มภารกิจ"}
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
      <div className="mx-auto flex min-h-14 max-w-[1280px] items-center justify-between gap-3 px-5 pt-[env(safe-area-inset-top)] sm:h-16 sm:gap-4 sm:px-8">
        <div className="min-w-0 flex-1">
          <Link
            href="/cafe"
            aria-label={masthead}
            className="flex min-w-0 text-[15px] whitespace-nowrap sm:text-[17px]"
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
            <SherlockSweetieLogo variant="inline" label={masthead} as="span" />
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

        {/* Under 380px even the keyhole would cover the logo: the menu keeps the link. */}
        {showCaseFile ? caseFileButton("hidden min-[380px]:max-[639px]:inline-flex", true) : null}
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

      <div
        id="cafe-mobile-nav"
        className={cn(
          "border-t border-cafe-gold/20 bg-cafe-ground/95 backdrop-blur-md min-[1280px]:hidden",
          open ? "block" : "hidden"
        )}
      >
        <nav
          className="mx-auto flex max-w-6xl flex-col gap-0.5 px-5 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6"
          aria-label="Cafe mobile"
        >
          {showCaseFile ? (
            <Link
              href="/cafe/hunt"
              aria-current={onCaseFile ? "page" : undefined}
              onClick={() => setOpen(false)}
              className="mb-1 flex min-h-12 items-center gap-2.5 border border-cafe-gold/50 bg-cafe-gold/10 px-3 py-3 text-base font-semibold text-cafe-gold-soft transition hover:bg-cafe-gold/15 hover:text-cafe-cream"
            >
              <svg viewBox="0 10 64 112" className="h-4 w-auto fill-cafe-gold" aria-hidden>
                <path d={KEYHOLE} />
              </svg>
              แฟ้มภารกิจ
            </Link>
          ) : null}
          {nav.map((link) => {
            const href = resolveHref(link);
            const active =
              link.kind === "page" &&
              (link.href === pathname ||
                (link.href === "/cafe/event" && onEventPage));
            return (
              <Link
                key={link.label}
                href={href}
                target={link.kind === "external" ? "_blank" : undefined}
                rel={
                  link.kind === "external" ? "noopener noreferrer" : undefined
                }
                className={cn(
                  "min-h-12 rounded-2xl px-3 py-3.5 text-base tracking-wide uppercase transition",
                  link.kind === "section" &&
                    link.hash === "#menu" &&
                    "text-cafe-gold",
                  active
                    ? "bg-cafe-gold/12 text-cafe-cream"
                    : "hover:bg-white/[0.04] hover:text-cafe-cream",
                  !(link.kind === "section" && link.hash === "#menu") &&
                    !active &&
                    "text-cafe-text"
                )}
                aria-current={active ? "page" : undefined}
                onClick={(event) => handleNavClick(event, href)}
              >
                {isSealedLink(link) ? <Lock className="mr-2 inline size-4 -translate-y-px" aria-hidden /> : null}
                {link.label}
              </Link>
            );
          })}
          {showHomeLink ? (
            <Link
              href={mildRHomeHref}
              className="min-h-12 border-t border-cafe-gold/15 px-3 py-3.5 text-sm tracking-wide text-cafe-gold transition hover:text-cafe-gold-soft"
              onClick={() => setOpen(false)}
            >
              เว็บหลัก →
            </Link>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
