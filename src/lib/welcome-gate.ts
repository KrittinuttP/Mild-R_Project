/**
 * First visit → /welcome (11 Dec, decisions: "30 วันต่ออายุ + เลขรุ่น").
 *
 * - A visitor who opens the home page `/` without a current welcome cookie is sent to /welcome once.
 * - Opening /welcome stores `<version>.<day>` for 30 days. Each later visit to `/` slides the 30 days on
 *   (at most once a day, so the home page is not given a Set-Cookie on every request).
 * - Raising `version` in src/data/mild-r/welcome.json shows the page to everyone once more.
 * - Deep links (/live, /hbd/2026, …), the single-purpose domains, APIs, bots and link previews are never sent.
 * - Only full page loads of `/` are sent (`Sec-Fetch-Dest: document`). A click inside the site (logo,
 *   /#lore) is a client-router fetch; redirecting it made the router remember `/` as /welcome.
 * - "เข้าสู่เว็บไซต์" links to `/` (the cookie is already set). Only a browser that kept no cookie
 *   is sent to `/?from=welcome`, which passes once; HomeEntry then cleans the address bar.
 */
import { NextResponse, type NextRequest } from "next/server";

import welcome from "@/data/mild-r/welcome.json";

import { WELCOME_COOKIE, WELCOME_FALLBACK_PARAM, WELCOME_PATH } from "@/lib/welcome-links";

export const WELCOME_VERSION = String(welcome.version);
const WELCOME_MAX_AGE = 60 * 60 * 24 * 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Crawlers and link-preview fetchers keep seeing the real home page. */
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|discord|telegram|whatsapp|line\/|skype|vkshare|pinterest|google-inspectiontool/i;

const today = () => Math.floor(Date.now() / DAY_MS);

function readCookie(value: string | undefined): { version: string; day: number } | null {
  const match = value?.match(/^([^.]+)\.(\d+)$/);
  return match ? { version: match[1], day: Number(match[2]) } : null;
}

function withCookie(response: NextResponse) {
  response.cookies.set(WELCOME_COOKIE, `${WELCOME_VERSION}.${today()}`, {
    path: "/",
    maxAge: WELCOME_MAX_AGE,
    sameSite: "lax",
  });
  return response;
}

/** Router prefetches (e.g. the header's Welcome link) must not count as having seen the page. */
function isPrefetch(request: NextRequest) {
  const purpose = request.headers.get("sec-purpose") ?? request.headers.get("purpose") ?? "";
  return request.headers.has("next-router-prefetch") || purpose.includes("prefetch");
}

/**
 * A full page load (typed address, shared link, refresh). Client-router fetches send
 * `Sec-Fetch-Dest: empty`; Next hides its own RSC headers from the proxy, so this browser header
 * is the signal. Browsers that send no Sec-Fetch-Dest are treated as page loads.
 */
function isPageLoad(request: NextRequest) {
  const dest = request.headers.get("sec-fetch-dest");
  return dest === null || dest === "document";
}

/** Main domain only. Returns a response for `/` and /welcome, `null` for everything else. */
export function welcomeGate(request: NextRequest): NextResponse | null {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname !== "/" && pathname !== WELCOME_PATH) return null;
  if (request.method !== "GET" || isPrefetch(request)) return null;
  if (BOT_UA.test(request.headers.get("user-agent") ?? "")) return null;

  if (pathname === WELCOME_PATH) return withCookie(NextResponse.next());
  if (!isPageLoad(request)) return null;

  const seen = readCookie(request.cookies.get(WELCOME_COOKIE)?.value);
  if (seen?.version === WELCOME_VERSION) return seen.day < today() ? withCookie(NextResponse.next()) : null;
  if (searchParams.get(WELCOME_FALLBACK_PARAM) === "welcome") return withCookie(NextResponse.next());

  const url = request.nextUrl.clone();
  url.pathname = WELCOME_PATH;
  url.search = "";
  return NextResponse.redirect(url, 307);
}
