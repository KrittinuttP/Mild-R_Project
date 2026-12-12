/**
 * Single-purpose domains: each serves one part of the site at `/` and keeps
 * the rest of the (still unpublished) main site out of reach.
 *
 *   CAFE_HOST    cafe.example.com    → /cafe (with the time lock, proxy.ts)
 *   FANART_HOST  fanart.example.com  → /upload/fanart
 *   HBD_HOST     hbd.example.com     → /upload/hbd
 *   HBD2026_HOST hbd2026.example.com → /hbd/2026/wishes (read the birthday cards, credit footer only)
 *   ADMIN_HOST   admin.example.com   → /admin (team tools)
 *   CHRISTMAS_HOST christmas.example.com → tickets + meet rounds of Christmas Light 2026 (no site menu)
 *
 * Each value may be comma-separated. Empty turns that domain off; localhost
 * and the main domain serve every route. In `next dev`, `<site>.localhost` works too.
 */

export type HostSite = "cafe" | "fanart" | "hbd" | "hbd2026" | "admin" | "christmas";

/** Hostname only. Uses the first value when a proxy sends a comma-separated list. */
function hostnameOf(host: string) {
  const first = host.split(",")[0] ?? "";
  return first.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

function hostsFrom(value: string | undefined) {
  return (value ?? "").split(",").map(hostnameOf).filter(Boolean);
}

/** Read with static property access so the values are always picked up. */
function siteHosts(): Record<HostSite, string[]> {
  return {
    cafe: hostsFrom(process.env.CAFE_HOST),
    fanart: hostsFrom(process.env.FANART_HOST),
    hbd: hostsFrom(process.env.HBD_HOST),
    hbd2026: hostsFrom(process.env.HBD2026_HOST),
    admin: hostsFrom(process.env.ADMIN_HOST),
    christmas: hostsFrom(process.env.CHRISTMAS_HOST),
  };
}

/**
 * `next dev` only: `<site>.localhost` (e.g. http://christmas.localhost:3001) acts as that
 * domain, so each one can be tried locally. Browsers send *.localhost to this machine.
 */
function devSiteFor(name: string): HostSite | null {
  if (process.env.NODE_ENV !== "development" || !name.endsWith(".localhost")) return null;
  const site = name.slice(0, -".localhost".length);
  return Object.keys(siteHosts()).includes(site) ? (site as HostSite) : null;
}

/**
 * The main domain itself (mildhoneycomb.com / www.mildhoneycomb.com) or localhost: the only
 * hosts that get the first-visit /welcome page. Any other subdomain (hbd2026., a new one not yet
 * listed above, *.vercel.app previews) never does, even before its own env value is set.
 */
export function isMainSiteHost(host: string | null) {
  const name = hostnameOf(host ?? "").replace(/^www\./, "");
  if (!name || name === "localhost" || /^[\d.]+$/.test(name) || name.startsWith("[")) return true;
  return name.split(".").length <= 2;
}

/** Which single-purpose domain a request came in on, if any. */
export function siteForHost(host: string | null): HostSite | null {
  const name = hostnameOf(host ?? "");
  if (!name) return null;
  const dev = devSiteFor(name);
  if (dev) return dev;
  const hosts = siteHosts();
  for (const site of Object.keys(hosts) as HostSite[]) {
    if (hosts[site].includes(name)) return site;
  }
  return null;
}

/**
 * Base URL for links to the team tools (Discord alerts): the first `ADMIN_HOST`,
 * else NEXT_PUBLIC_SITE_URL (the main domain serves /admin too). Null when neither is set.
 */
export function adminSiteOrigin(): string | null {
  const host = siteHosts().admin[0];
  if (host) return `https://${host}`;
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  return site || null;
}

/**
 * Base URL for links to the public cafe pages from another domain (the admin
 * home): the first `CAFE_HOST`. Null when it is not set — the current domain
 * then serves /cafe itself, so a plain path works.
 */
export function cafeSiteOrigin(): string | null {
  const host = siteHosts().cafe[0];
  return host ? `https://${host}` : null;
}

/** Public cafe domain(s), from `CAFE_HOST`. */
export function cafePromotionHosts() {
  return siteHosts().cafe;
}

/**
 * Single-page domains that reuse a main-site page: shown without the site menu
 * (`SiteFrame` in components/layout). Add a site here to give it the same frame.
 */
const STANDALONE_SITES: HostSite[] = ["christmas"];

export function isStandaloneHost(host: string | null) {
  const site = siteForHost(host);
  return site !== null && STANDALONE_SITES.includes(site);
}

export function isCafePromotionHost(host: string | null) {
  return siteForHost(host) === "cafe";
}

/** The page each domain shows at `/`. */
export const SITE_HOME: Record<HostSite, string> = {
  cafe: "/cafe",
  fanart: "/upload/fanart",
  hbd: "/upload/hbd",
  hbd2026: "/hbd/2026/wishes",
  admin: "/admin",
  christmas: "/events/lumina-christmas-light-2026/tickets",
};

/** `path` is `base` or below it. */
function under(path: string, base: string) {
  return path === base || path.startsWith(`${base}/`);
}

/**
 * Paths (pages and APIs) each domain may serve, beside `/`. Exact or prefix
 * matches only, so nothing outside the list leaks through.
 */
const SITE_PATHS: Record<HostSite, string[]> = {
  cafe: ["/cafe", "/api/cafe"],
  // upload-url hands out the signed upload links, submit records the entry.
  fanart: ["/upload/fanart", "/api/fanart/upload-url", "/api/fanart/submit"],
  hbd: ["/upload/hbd", "/api/hbd/submit"],
  // The reading page and each card's download link.
  hbd2026: ["/hbd/2026/wishes", "/api/hbd/wishes"],
  admin: [
    "/admin",
    "/live/ops",
    "/cafe/settings",
    "/cafe/secret",
    // Staff mission QR posters: behind the team password, like the two above.
    "/cafe/hunt/mission",
    "/upload",
    // Every API checks its own password or token.
    "/api",
  ],
  // The tickets page only (it is also `/`); every other page goes back to `/`.
  christmas: ["/events/lumina-christmas-light-2026/tickets"],
};

/**
 * Pages served only on the cafe domain (11 Dec): the evidence QR sheet. Every other domain,
 * the main one included, answers 404 so the page is not reachable there at all.
 */
const CAFE_DOMAIN_ONLY_PATHS = ["/cafe/hunt/qr"];

export function isCafeDomainOnlyPath(pathname: string) {
  const path = pathname.toLowerCase();
  return CAFE_DOMAIN_ONLY_PATHS.some((base) => under(path, base));
}

export function isPathAllowedOnSite(site: HostSite, pathname: string) {
  const path = pathname.toLowerCase();
  return SITE_PATHS[site].some((base) => under(path, base));
}

/** Pages and APIs a visitor on the cafe domain is allowed to open. */
export function isCafePublicPath(pathname: string) {
  return isPathAllowedOnSite("cafe", pathname);
}
