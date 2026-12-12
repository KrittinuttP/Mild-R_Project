import { NextResponse, type NextRequest } from "next/server";

import { CAFE_CHROME_HEADER, isCountdownPath } from "@/lib/cafe-countdown";
import {
  CAFE_GATE_TIMES_HEADER,
  decideCafeRoute,
  encodeGateTimes,
  isGatedPath,
  readGateEnv,
  resolveGate,
} from "@/lib/cafe-gate";
import { loadGate } from "@/lib/cafe-gate-store";
import {
  isCafeDomainOnlyPath,
  isPathAllowedOnSite,
  isMainSiteHost,
  SITE_HOME,
  siteForHost,
  type HostSite,
} from "@/lib/cafe-host";
import { isSiteAdminToken, SITE_ADMIN_COOKIE } from "@/lib/site-admin-auth";
import { welcomeGate } from "@/lib/welcome-gate";

function siteOf(request: NextRequest) {
  return siteForHost(request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
}

/**
 * On a single-purpose domain (lib/cafe-host.ts) only that part of the site is
 * reachable. Other pages go back to the domain's home `/`, other APIs 404, so
 * the main site stays unpublished until its own domain is attached.
 */
function siteGate(request: NextRequest, site: HostSite) {
  const { pathname } = request.nextUrl;
  if (isPathAllowedOnSite(site, pathname)) return null;

  if (pathname.toLowerCase().startsWith("/api/")) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  return NextResponse.redirect(url, 307);
}

/** The lock changes with the clock, so no cache may keep its answers. */
function noStore<T extends NextResponse>(response: T) {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/**
 * Cafe page lock by time / team override / test env (rules: lib/cafe-gate.ts).
 * Only /cafe and /api/cafe pay for it: one cached read, refreshed every 30 s.
 *
 * `pathname` is the cafe path to judge; on the cafe domain the bare `/` is
 * judged as `/cafe` and served under `/` so the address bar stays clean.
 */
async function cafePageLock(request: NextRequest, pathname: string, onCafeHost: boolean) {
  const { config } = await loadGate();
  const state = resolveGate(config, readGateEnv(process.env), Date.now());
  const isTeam = isSiteAdminToken(request.cookies.get(SITE_ADMIN_COOKIE)?.value);
  const decision = decideCafeRoute(pathname, state, isTeam);

  if (decision.kind === "not-found") {
    return noStore(NextResponse.json({ error: "not found" }, { status: 404 }));
  }
  if (decision.kind === "redirect") {
    const url = request.nextUrl.clone();
    // On the cafe domain the cafe home is `/`.
    url.pathname = onCafeHost && decision.to === "/cafe" ? "/" : decision.to;
    url.search = "";
    return noStore(NextResponse.redirect(url, 307));
  }

  // Tell the layout whether the site chrome (and the cafe data it carries)
  // may be sent, and the countdown pages their switch times. Always
  // overwritten, never taken from the visitor.
  const rendered = decision.kind === "rewrite" ? decision.to : pathname;
  const chrome =
    !isCountdownPath(rendered) && (state.phase === "open" || isTeam || state.bypass);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(CAFE_CHROME_HEADER, chrome ? "full" : "bare");
  requestHeaders.set(CAFE_GATE_TIMES_HEADER, encodeGateTimes(config));
  const init = { request: { headers: requestHeaders } };

  if (rendered !== request.nextUrl.pathname) {
    const url = request.nextUrl.clone();
    url.pathname = rendered;
    const response = NextResponse.rewrite(url, init);
    return decision.kind === "rewrite" ? noStore(response) : response;
  }
  return NextResponse.next(init);
}

/** The KV cutout (and its Live2D video) exists only on this site; it may be drawn by our pages, not opened. */
const PROTECTED_IMAGE_PREFIX = "/assets/cafe/kv/";

/**
 * Browsers say why they fetch (`Sec-Fetch-Dest`) and from where
 * (`Sec-Fetch-Site`). An <img> or <video> on our own pages passes; opening the file in a
 * tab, typing its address, or another site embedding it gets a 404. Requests
 * without these headers (old browsers, server-side fetches) still pass: this
 * stops casual saving, not a determined copy (the file carries an invisible
 * watermark for that, see scripts/kv-watermark.py).
 */
function protectedImage(request: NextRequest) {
  const dest = request.headers.get("sec-fetch-dest");
  const from = request.headers.get("sec-fetch-site");
  const blocked =
    (dest !== null && dest !== "image" && dest !== "video") ||
    (from !== null && from !== "same-origin" && from !== "same-site");
  if (blocked) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const response = NextResponse.next();
  // Any cache in between must keep the image and the 404 apart.
  response.headers.set("Vary", "Sec-Fetch-Dest, Sec-Fetch-Site");
  return response;
}

/** All page routes are lowercase; redirect mixed-case URLs (e.g. /HBD/2026 → /hbd/2026). */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith(PROTECTED_IMAGE_PREFIX)) return protectedImage(request);
  const site = siteOf(request);
  const onCafeHost = site === "cafe";

  // The evidence QR sheet lives on the cafe domain only (lib/cafe-host.ts).
  if (!onCafeHost && isCafeDomainOnlyPath(pathname)) {
    return new NextResponse("Not found", {
      status: 404,
      headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
    });
  }

  if (site && pathname === "/") {
    // cafe.example.com/ shows the cafe (whichever page the lock picks) at `/`.
    if (onCafeHost) return cafePageLock(request, SITE_HOME.cafe, true);
    // fanart. / hbd. / admin. / christmas. show their page at `/`.
    const url = request.nextUrl.clone();
    url.pathname = SITE_HOME[site];
    return NextResponse.rewrite(url);
  }

  if (site) {
    const gated = siteGate(request, site);
    if (gated) return gated;
  }

  // Main domain only (not any subdomain): first visit to `/` goes to /welcome once (src/lib/welcome-gate.ts).
  if (!site && isMainSiteHost(request.headers.get("x-forwarded-host") ?? request.headers.get("host"))) {
    const welcomed = welcomeGate(request);
    if (welcomed) return welcomed;
  }

  const isApi = pathname.startsWith("/api/");

  if (!isApi && pathname !== pathname.toLowerCase()) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.toLowerCase();
    return NextResponse.redirect(url, 308);
  }

  if (isGatedPath(pathname)) return cafePageLock(request, pathname, onCafeHost);
}

export const config = {
  // Include /api so the cafe domain can refuse main-site APIs.
  // Skip Next internals and files with an extension (images, fonts).
  // The KV folder is the one exception: its files pass through protectedImage.
  matcher: ["/((?!_next/|.*\\.[\\w]+$).*)", "/assets/cafe/kv/:path*"],
};
