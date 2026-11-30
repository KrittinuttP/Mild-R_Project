/**
 * Event gallery builder
 *
 * Reads doc/research/mild-r-event-assets.json, converts the original archive
 * images (public/assets/events/archive — gitignored) into webp, and writes
 * src/data/mild-r/event-gallery.json for /events/[id].
 *
 *   npx tsx scripts/build-event-gallery.ts [--force]
 *
 * Output per image: <stem>.webp (long edge ≤ 1600) + <stem>-thumb.webp (≤ 600).
 * Existing outputs are skipped unless --force is passed.
 * Each image also gets the post's text (`caption`), a short `title`, the thread
 * `part` ("ส่วน 2/15") and the source's `group`.
 *
 *   npx tsx scripts/build-event-gallery.ts --captions-only
 * refreshes only those text fields in the existing JSON (no image work).
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";


import type { EventGalleryImage } from "../src/types/vtuber";

type ManifestImage = {
  path: string;
  width: number;
  height: number;
  sha256: string;
};

type ManifestCollection = {
  id: string;
  title: string;
  collectionType: "event" | "supporting";
  sources: {
    url: string;
    publishedAt?: string;
    text?: string;
    /** Short heading; else the first line of `text`. */
    title?: string;
    /** Sources with the same group show as one stacked tile on the event page. */
    group?: string;
    images: ManifestImage[];
  }[];
};

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const MANIFEST = path.join(ROOT, "doc/research/mild-r-event-assets.json");
const OUT_JSON = path.join(ROOT, "src/data/mild-r/event-gallery.json");
const GALLERY_URL = "/assets/events/gallery";

/**
 * Sources in "supporting" collections that belong to their own event.
 * Everything else in a supporting collection stays out of the gallery.
 */
const SUPPORTING_SOURCE_EVENTS: Record<string, { id: string; title: string }> = {
  "https://x.com/PixelaProject/status/1842505006546595861": {
    id: "pixela-lockdown-protocol-2024",
    title: "Pixela Lockdown Protocol 2024",
  },
};

const FULL_EDGE = 1600;
const THUMB_EDGE = 600;
const force = process.argv.includes("--force");
const captionsOnly = process.argv.includes("--captions-only");

const PART_RE = /\(\s*ส่วน(?:ที่)?\s*(\d+)\s*\/\s*(\d+)\s*\)/;
const EMOJI_RE = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;
const TITLE_MAX = 56;

/** Post text, minus the "(ส่วน 2/15)" marker, links and runs of dots/blank lines. */
function cleanCaption(text: string): string {
  return text
    .replace(PART_RE, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^[\s.]{4,}$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const WORDS = new Intl.Segmenter("th", { granularity: "word" });

const PAIRS: [string, string][] = [["(", ")"], ["[", "]"], ["【", "】"], ["「", "」"], ["“", "”"]];

/** Brackets and quotes all closed, so a cut title never ends inside "( … " or ' … '. */
function balanced(text: string): boolean {
  // Double quotes only: an apostrophe ("Mild-R's") is not an opening quote.
  if ((text.match(/"/g)?.length ?? 0) % 2 !== 0) return false;
  return PAIRS.every(([open, close]) => text.split(open).length === text.split(close).length);
}

/** Drops an unclosed "(…" / "【…" tail so a cut title never ends inside brackets. */
function closeBrackets(text: string): string {
  let out = text;
  for (let guard = 0; guard < 4 && !balanced(out); guard += 1) {
    const opens = [...PAIRS.map(([open]) => out.lastIndexOf(open)), out.lastIndexOf('"')];
    const cut = Math.max(...opens);
    if (cut <= 0) break;
    out = out.slice(0, cut);
  }
  return out;
}

const TRAILING = /[\s,(:@\-–—]+$/;

/**
 * Shortens a long first line without cutting a word: end of a sentence (! ?) inside TITLE_MAX,
 * else the last space (Thai writers space between phrases), else a word break from Intl.Segmenter.
 * The segmenter alone splits stretched words ("แล้วน้าา" → "แล้|วน้าา"), so spaces come first.
 */
function shortenTitle(line: string): string {
  if (Array.from(line).length <= TITLE_MAX) return line;
  // Whole characters only: slicing UTF-16 can split a surrogate pair and break the JSON.
  const head = Array.from(line).slice(0, TITLE_MAX).join("");
  for (const match of [...head.matchAll(/[^\s][!?]+(?=\s|$)/g)].reverse()) {
    const candidate = head.slice(0, (match.index ?? 0) + match[0].length);
    if (Array.from(candidate).length >= 16 && balanced(candidate)) return candidate;
  }
  const dots = head.lastIndexOf("...");
  if (dots >= 16 && balanced(head.slice(0, dots))) return head.slice(0, dots).trim();
  const space = head.lastIndexOf(" ");
  let cut: string;
  if (space >= head.length * 0.5) {
    cut = head.slice(0, space);
  } else {
    cut = "";
    for (const { segment } of WORDS.segment(line)) {
      if (Array.from(cut + segment).length > TITLE_MAX) break;
      cut += segment;
    }
  }
  return `${closeBrackets(cut).replace(TRAILING, "")}…`;
}

/** First readable line of the post (stylised letters → plain), without emoji, hashtags or links. */
function titleFrom(text: string): string | undefined {
  // NFKC turns stylised letters (𝐏𝐢𝐱𝐞𝐥𝐚) into plain ones but also splits Thai "ำ" into "ํา": join it back.
  for (const raw of text.normalize("NFKC").replace(/\u0E4D\u0E32/g, "\u0E33").split("\n")) {
    const line = raw
      .replace(PART_RE, "")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/#\S+/g, "")
      .replace(EMOJI_RE, "")
      .replace(/\s+/g, " ")
      .replace(/^[\s.:\-–—•・]+|[\s.:\-–—•・]+$/g, "")
      .trim();
    if (line.length < 2) continue;
    return shortenTitle(line);
  }
  return undefined;
}

/** Posts with no text (images from a ticket page, Facebook albums): say where the image is from. */
function titleForSource(url: string): string {
  if (/\/\/(www\.)?(x|twitter)\.com\//.test(url)) return "ภาพจากโพสต์บน X";
  if (/ticketmelon\.com/.test(url)) return "ภาพจากหน้าขายบัตร Ticketmelon";
  if (/facebook\.com/.test(url)) return "ภาพจาก Facebook";
  if (/youtu\.?be/.test(url)) return "ภาพจาก YouTube";
  if (/easydonate/.test(url)) return "ภาพจากหน้า EasyDonate";
  return "ภาพจากต้นทาง";
}

type PostText = Pick<EventGalleryImage, "title" | "caption" | "part" | "group">;

function postText(source: ManifestCollection["sources"][number]): PostText {
  const text = source.text?.trim() ?? "";
  const part = text.match(PART_RE);
  const caption = text ? cleanCaption(text) : "";
  const title = source.title ?? (text ? titleFrom(text) : undefined) ?? titleForSource(source.url);
  return {
    ...(title ? { title } : {}),
    ...(caption ? { caption } : {}),
    ...(part ? { part: `ส่วน ${part[1]}/${part[2]}` } : {}),
    ...(source.group ? { group: source.group } : {}),
  };
}

/** Event pages show announcement art only, not livestream / video thumbnails. */
function isYoutubeThumbnail(imagePath: string) {
  return path.basename(imagePath).startsWith("youtube-");
}

async function toWebp(input: string, output: string, edge: number, quality: number) {
  // Loaded here so `--captions-only` runs without the native image library.
  const { default: sharp } = await import("sharp");
  if (!force && existsSync(output)) return sharp(output).metadata();
  const { width, height } = await sharp(input)
    .rotate()
    .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
    .webp({ quality })
    .toFile(output);
  return { width, height };
}

/** Re-reads the post texts into the existing event-gallery.json, matching by sourceUrl. */
async function refreshCaptions(collections: ManifestCollection[]) {
  const gallery = JSON.parse(await readFile(OUT_JSON, "utf8")) as Record<string, EventGalleryImage[]>;
  const bySource = new Map<string, PostText>();
  for (const collection of collections) {
    for (const source of collection.sources) bySource.set(source.url, postText(source));
  }
  let updated = 0;
  for (const images of Object.values(gallery)) {
    images.forEach((image, index) => {
      const text = bySource.get(image.sourceUrl);
      if (!text) return;
      const rest = { ...image };
      for (const key of ["title", "caption", "part", "group"] as const) delete rest[key];
      images[index] = { ...rest, ...text };
      updated += 1;
    });
  }
  await writeFile(OUT_JSON, `${JSON.stringify(gallery, null, 2)}\n`);
  console.log(`captions: ${updated} images updated in ${path.relative(ROOT, OUT_JSON)}`);
}

async function main() {
  const manifest = JSON.parse(await readFile(MANIFEST, "utf8")) as {
    collections: ManifestCollection[];
  };
  if (captionsOnly) {
    await refreshCaptions(manifest.collections);
    return;
  }

  const gallery: Record<string, EventGalleryImage[]> = {};
  const seen: Record<string, Set<string>> = {};
  let missing = 0;

  async function addSource(
    eventId: string,
    title: string,
    source: ManifestCollection["sources"][number]
  ) {
    const outDir = path.join(PUBLIC_DIR, GALLERY_URL, eventId);
    await mkdir(outDir, { recursive: true });
    const images = (gallery[eventId] ??= []);
    const hashes = (seen[eventId] ??= new Set());

    for (const image of source.images) {
      if (isYoutubeThumbnail(image.path)) continue;
      if (hashes.has(image.sha256)) continue;
      hashes.add(image.sha256);

      const input = path.join(PUBLIC_DIR, image.path);
      if (!existsSync(input)) {
        missing += 1;
        console.warn(`missing: ${image.path}`);
        continue;
      }

      const stem = path.parse(image.path).name;
      const full = await toWebp(input, path.join(outDir, `${stem}.webp`), FULL_EDGE, 82);
      await toWebp(input, path.join(outDir, `${stem}-thumb.webp`), THUMB_EDGE, 72);

      images.push({
        src: `${GALLERY_URL}/${eventId}/${stem}.webp`,
        thumb: `${GALLERY_URL}/${eventId}/${stem}-thumb.webp`,
        width: full.width ?? image.width,
        height: full.height ?? image.height,
        alt: `${title} — ภาพที่ ${images.length + 1}`,
        sourceUrl: source.url,
        ...(source.publishedAt ? { publishedAt: source.publishedAt } : {}),
        ...postText(source),
      });
    }
  }

  for (const collection of manifest.collections) {
    for (const source of collection.sources) {
      if (collection.collectionType === "event") {
        await addSource(collection.id, collection.title, source);
      } else if (SUPPORTING_SOURCE_EVENTS[source.url]) {
        const target = SUPPORTING_SOURCE_EVENTS[source.url];
        await addSource(target.id, target.title, source);
      }
    }
  }

  for (const [id, images] of Object.entries(gallery)) {
    console.log(`${id}: ${images.length} images`);
  }

  await writeFile(OUT_JSON, `${JSON.stringify(gallery, null, 2)}\n`);
  console.log(`wrote ${path.relative(ROOT, OUT_JSON)}${missing ? ` (${missing} missing)` : ""}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
