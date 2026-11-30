/**
 * Download links for site images (live covers, Moments).
 * Same-origin files (/assets/…) download straight from an <a download>; images on other hosts
 * (YouTube thumbnails, X media, Supabase storage) go through /api/media/download, because the
 * browser ignores the download attribute across origins.
 */

/** Hosts the download route will fetch from. Supabase storage is checked separately (env). */
export const DOWNLOAD_HOSTS = ["i.ytimg.com", "pbs.twimg.com"] as const;

/** Letters, digits, dashes; keeps Thai. Used for the saved file's name. */
export function safeDownloadName(raw: string | null | undefined, fallback = "mild-r-image"): string {
  const name = (raw ?? "")
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return name || fallback;
}

function extensionOf(src: string): string {
  const match = src.split(/[?#]/)[0].match(/\.(jpe?g|png|webp|gif|avif)$/i);
  return match ? match[1].toLowerCase().replace("jpeg", "jpg") : "jpg";
}

/** X media: ask for the original upload instead of the "large"/"small" size the page shows. */
function largest(src: string): string {
  try {
    const url = new URL(src);
    if (url.hostname === "pbs.twimg.com" && url.pathname.startsWith("/media/")) url.searchParams.set("name", "orig");
    return url.toString();
  } catch {
    return src;
  }
}

/** href + download attribute for one image. */
export function imageDownload(src: string, name: string): { href: string; download: string } {
  const base = safeDownloadName(name);
  if (src.startsWith("/")) return { href: src, download: `${base}.${extensionOf(src)}` };
  const params = new URLSearchParams({ url: largest(src), name: base });
  return { href: `/api/media/download?${params.toString()}`, download: base };
}
