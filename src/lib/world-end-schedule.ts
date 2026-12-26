/**
 * World End combined schedule (Lumina's X) as a stand-in for Mild-R's own poster.
 *
 * Lumina posts it on Saturday; Mild-R's own poster comes on Sunday. Until then the agent reads
 * Mild-R's row and saves those lives as provisional previews (metadata.provisional = "world_end").
 * Order of trust: World End < Mild-R's own poster < real YouTube live. Provisional rows never
 * replace anything else, and are removed as soon as a better source covers them.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";

import {
  bangkokDateFromIso,
  parseScheduleMs,
  PREVIEW_MATCH_WINDOW_MS,
  previewLocalDate,
  rowScheduleIso,
  type PreviewLikeRow,
} from "@/lib/live-preview-match";
import { classifyLiveOwnership, MILD_R_CHANNEL_ID } from "@/lib/live-stream-classify";
import { scheduleWeekStartFromPostedAt } from "@/lib/x-live-schedules";

export const WORLD_END_SOURCE = "world_end";
/** schedule_group of World End posts (supabase/functions/_shared/lumina-x-rules.ts). */
const WORLD_END_GROUP = "WorldEnd";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A Saturday post covers up to the Saturday after it. */
const LOOKBACK_DAYS = 8;

const LIVE_COLUMNS =
  "video_id, channel_id, channel_name, source_title, is_own_channel, scheduled_start, scheduled_start_first, actual_start, actual_end, metadata";

/** Pink: red leads, blue follows, green is lowest (the other rows are blue, purple and orange). */
function isRowPink(r: number, g: number, b: number): boolean {
  return r - g > 40 && b - g > 10 && r > b;
}

/**
 * Poster layout, as fractions of a 16:9 image (checked on the 6, 13 and 20 Dec 2026 posters).
 * Five rows, no names, only avatars: Mild-R is always the 4th row, with a pink marker on its left.
 */
const POSTER_ASPECT = 16 / 9;
const DATES = { x: { left: 300 / 1920, right: 910 / 1920 }, y: { top: 36 / 1080, bottom: 144 / 1080 } };
const WEEKDAY_HEADER = { top: 182 / 1080, bottom: 232 / 1080 };
/** SUN to WED, THU to SAT */
const BLOCKS = [
  { left: 228 / 1920, right: 1170 / 1920 },
  { left: 1170 / 1920, right: 1880 / 1920 },
];
const MILDR_ROW = { top: 738 / 1080, bottom: 902 / 1080 };
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
/** Black tab in each cell's top-right corner: white digits when a time is printed, else empty. */
const TIME_TAB = { left: 373 / 1920, step: 237.2 / 1920, width: 62 / 1920, top: 751 / 1080, bottom: 775 / 1080 };
const ROW_MARKER = { left: 0, right: 24 / 1920, top: 800 / 1080, bottom: 842 / 1080 };

/**
 * Keep only the dates, the weekday header and Mild-R's row, so another member's lives cannot be read.
 * `timedDays` = weekdays with a start time printed in the picture, read from the pixels: the model
 * has made up a time for an "Offline Meeting" cell that has none.
 * Throws when the poster no longer has the known layout (size, or the row marker is not pink).
 */
export async function cropMildRRow(
  poster: Buffer
): Promise<{ image: Buffer; timedDays: string[] }> {
  const { data, info } = await sharp(poster)
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  if (Math.abs(width / height - POSTER_ASPECT) > 0.02) {
    throw new Error(`World End poster layout changed: ${width}x${height}`);
  }

  const sum = [0, 0, 0];
  let count = 0;
  for (let y = Math.round(ROW_MARKER.top * height); y < ROW_MARKER.bottom * height; y++) {
    for (let x = 0; x < ROW_MARKER.right * width; x++) {
      const at = (y * width + x) * channels;
      for (let c = 0; c < 3; c++) sum[c] += data[at + c];
      count++;
    }
  }
  const [r, g, b] = sum.map((v) => v / count);
  if (!isRowPink(r, g, b)) {
    throw new Error(
      `World End poster layout changed: row 4 marker is rgb(${[r, g, b].map(Math.round).join(",")}), not Mild-R's pink`
    );
  }

  // Printed times measure 17-24% white and 66-73% black; other cells miss one of the two.
  const timedDays = WEEKDAYS.filter((_, day) => {
    const left = Math.round((TIME_TAB.left + day * TIME_TAB.step) * width);
    const right = left + Math.round(TIME_TAB.width * width);
    let white = 0;
    let black = 0;
    let total = 0;
    for (let y = Math.round(TIME_TAB.top * height); y < Math.round(TIME_TAB.bottom * height); y++) {
      for (let x = left; x < right; x++) {
        const at = (y * width + x) * channels;
        if (Math.min(data[at], data[at + 1], data[at + 2]) > 200) white++;
        if (Math.max(data[at], data[at + 1], data[at + 2]) < 50) black++;
        total++;
      }
    }
    return white / total >= 0.14 && black / total >= 0.5;
  });

  // Lay the seven cells out as two blocks at twice the size: a 1920x400 strip is read less well.
  const scale = (2 * 1920) / width;
  const cut = async (x: { left: number; right: number }, y: { top: number; bottom: number }, by: number) => {
    const left = Math.round(x.left * width);
    const top = Math.round(y.top * height);
    const w = Math.round(x.right * width) - left;
    const h = Math.round(y.bottom * height) - top;
    return sharp(data, { raw: { width, height, channels } })
      .extract({ left, top, width: w, height: h })
      .resize(Math.round(w * by), Math.round(h * by), { fit: "fill" })
      .png()
      .toBuffer({ resolveWithObject: true });
  };
  const parts = await Promise.all([
    cut(DATES.x, DATES.y, scale / 2),
    ...BLOCKS.flatMap((x) => [cut(x, WEEKDAY_HEADER, scale), cut(x, MILDR_ROW, scale)]),
  ]);
  let bottom = 0;
  const layers = parts.map(({ data: input, info: part }) => {
    const layer = { input, left: 0, top: bottom };
    bottom += part.height;
    return layer;
  });
  const image = await sharp({
    create: {
      width: Math.max(...parts.map((part) => part.info.width)),
      height: bottom,
      channels: 3,
      background: "#000",
    },
  })
    .composite(layers)
    .png()
    .toBuffer();
  return { image, timedDays };
}

export function buildWorldEndPrompt(allowedChannels: string, year: string): string {
  return `You read one row of a weekly VTuber stream schedule. The image has the week's dates on top, then two blocks of cells: SUN to WED, then THU to SAT. Each cell has its weekday directly above it. Every cell belongs to the VTuber Mild-R. The year is ${year}.

Rules:
1. "week_start_day": the first day number printed at the top left (e.g. "20 DEC ▷ 26 DEC" → 20).
2. "lives": one entry per cell that has a start time printed in its top-right corner. Skip "NO STREAM" cells and any cell without a time.
3. "weekday": the header directly above the cell: "SUN" | "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT".
4. "time": 24-hour "HH:mm" (printed "20.30" → "20:30").
5. "title": the text or game logo exactly as written, letter by letter, on one line. It is Thai, English or both. Do not rephrase or correct it. Leave out the MEMBER badge.
6. "member": true only when the cell has a MEMBER badge.
7. "channel": "mild-r", unless the cell says she goes to another channel ("ไปช่อง …"): then the matching key from the list below.

Respond ONLY with JSON, no markdown:
{"week_start_day": 20, "lives": [{"weekday": "SUN", "time": "21:00", "title": "…", "member": false, "channel": "mild-r"}]}

Channel keys:
${allowedChannels}`;
}

/**
 * Model answer → raw items for normalizeManualItems. `date` is only a placeholder (the week's
 * Sunday); fitItemsToPosterWeek sets the real one from `weekday`. Lives on days without a printed
 * time are dropped; a printed time the model left out is an error, so the poster is read again.
 */
export function parseWorldEndRow(
  text: string,
  weekStart: string,
  timedDays: string[]
): Record<string, unknown>[] {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("World End answer is not a JSON object");
  const parsed = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  if (!Array.isArray(parsed.lives)) throw new Error('World End answer has no "lives"');

  const printed = Number(parsed.week_start_day);
  if (printed !== Number(weekStart.slice(8))) {
    throw new Error(`World End poster starts on day ${printed}, expected the week of ${weekStart}`);
  }

  const lives = parsed.lives as Record<string, unknown>[];
  const missing = timedDays.filter((day) => !lives.some((live) => live.weekday === day));
  if (missing.length > 0) {
    throw new Error(`World End answer is missing ${missing.join(", ")}`);
  }

  return lives
    .filter((live) => timedDays.includes(String(live.weekday)))
    .map((live) => {
      const time = String(live.time ?? "").trim().replace(".", ":");
      if (!/^\d{1,2}:\d{2}$/.test(time)) {
        throw new Error(`World End answer has no time for ${String(live.weekday)}`);
      }
      // Lao letters in a Thai title mean the text was misread: fail, so the poster is read again.
      if (/[\u0E80-\u0EFF]/.test(String(live.title))) {
        throw new Error(`World End title for ${String(live.weekday)} is garbled`);
      }
      const own = !live.channel || live.channel === "mild-r";
      return {
        ...live,
        time,
        date: weekStart,
        own,
        // Guests drawn as faces only are found later, from their own posters (host-live-titles.ts).
        collab: !own || classifyLiveOwnership(MILD_R_CHANNEL_ID, String(live.title)).is_collab,
      };
    });
}

export function isProvisionalRow(row: Pick<PreviewLikeRow, "metadata">): boolean {
  return row.metadata?.provisional === WORLD_END_SOURCE;
}

/** Original-size X image: the combined poster has small text. */
export function fullSizeXImage(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname !== "pbs.twimg.com" || !u.pathname.startsWith("/media/")) return url;
    u.searchParams.set("name", "orig");
    return u.toString();
  } catch {
    return url;
  }
}

function weekRangeIso(weekStart: string): { from: string; to: string } {
  const from = new Date(`${weekStart}T00:00:00+07:00`).getTime();
  return { from: new Date(from).toISOString(), to: new Date(from + 7 * DAY_MS).toISOString() };
}

/** Queue World End posters whose week is not over yet. Known posters are left as they are. */
export async function ensureWorldEndScheduleRows(
  supabase: SupabaseClient,
  now = Date.now()
): Promise<number> {
  const { data, error } = await supabase
    .from("mild_r_lumina_x_posts")
    .select("tweet_id, media_urls, posted_at")
    .eq("is_live_schedule", true)
    .eq("schedule_group", WORLD_END_GROUP)
    .gte("posted_at", new Date(now - LOOKBACK_DAYS * DAY_MS).toISOString());
  if (error) throw error;

  const stamp = new Date(now).toISOString();
  const rows = [];
  for (const post of data ?? []) {
    const image = (post.media_urls as string[] | null)?.[0];
    const weekStart = scheduleWeekStartFromPostedAt(post.posted_at as string | null);
    if (!image || !weekStart) continue;
    if (new Date(weekRangeIso(weekStart).to).getTime() <= now) continue;
    rows.push({
      tweet_id: post.tweet_id as string,
      image_url: fullSizeXImage(image),
      image_source_url: image,
      posted_at: post.posted_at as string,
      schedule_week_start: weekStart,
      source: WORLD_END_SOURCE,
      status: "pending",
      added_at: stamp,
      created_at: stamp,
      updated_at: stamp,
    });
  }
  if (rows.length === 0) return 0;

  const { data: inserted, error: insertError } = await supabase
    .from("mild_r_x_live_schedules")
    .upsert(rows, { onConflict: "tweet_id", ignoreDuplicates: true })
    .select("tweet_id");
  if (insertError) throw insertError;
  return inserted?.length ?? 0;
}

/** Mild-R's own poster for this week has already been read. */
export async function hasOwnScheduleForWeek(
  supabase: SupabaseClient,
  weekStart: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("mild_r_x_live_schedules")
    .select("tweet_id")
    .eq("source", "mildr")
    .eq("schedule_week_start", weekStart)
    .in("status", ["imported", "skipped"])
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

async function deleteLiveRows(supabase: SupabaseClient, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const { error } = await supabase
    .from("mild_r_live_streams")
    .delete()
    .in("video_id", ids)
    // Second guard: only rows still marked provisional can go.
    .eq("metadata->>provisional", WORLD_END_SOURCE);
  if (error) throw error;
  return ids.length;
}

/** Ids of the week's provisional lives. Read before saving a newer schedule, delete after. */
export async function loadProvisionalIds(
  supabase: SupabaseClient,
  weekStart: string
): Promise<string[]> {
  const { from, to } = weekRangeIso(weekStart);
  const { data, error } = await supabase
    .from("mild_r_live_streams")
    .select("video_id")
    .eq("metadata->>provisional", WORLD_END_SOURCE)
    .gte("scheduled_start_first", from)
    .lt("scheduled_start_first", to);
  if (error) throw error;
  return (data ?? []).map((row) => row.video_id as string);
}

export const removeProvisionalRows = deleteLiveRows;

/**
 * Provisional lives that a real YouTube live has replaced, on the same Bangkok date:
 *  - Mild-R's own channel, at any hour: the poster has one cell per day, so the time moved, or
 *  - any other channel, when the start times are within 3h.
 */
export function provisionalIdsCoveredByReal(
  provisional: PreviewLikeRow[],
  reals: PreviewLikeRow[]
): string[] {
  const usable = reals.filter(
    (r) => !r.video_id.startsWith("manual-") && r.metadata?.hidden !== true
  );
  return provisional
    .filter((mock) => {
      const day = previewLocalDate(mock);
      if (!day) return false;
      const mockMs = parseScheduleMs(rowScheduleIso(mock));
      return usable.some((real) => {
        const iso = rowScheduleIso(real);
        if (bangkokDateFromIso(iso) !== day) return false;
        if (real.is_own_channel && mock.is_own_channel) return true;
        return Math.abs(parseScheduleMs(iso) - mockMs) <= PREVIEW_MATCH_WINDOW_MS;
      });
    })
    .map((row) => row.video_id);
}

/** Hourly clean-up: real lives win over provisional ones even when the time or channel changed. */
export async function removeProvisionalCoveredByReal(
  supabase: SupabaseClient,
  now = Date.now()
): Promise<number> {
  const since = new Date(now - 7 * DAY_MS).toISOString();
  const { data: provisional, error } = await supabase
    .from("mild_r_live_streams")
    .select(LIVE_COLUMNS)
    .eq("metadata->>provisional", WORLD_END_SOURCE)
    .gte("scheduled_start_first", since);
  if (error) throw error;
  if (!provisional || provisional.length === 0) return 0;

  const { data: reals, error: realError } = await supabase
    .from("mild_r_live_streams")
    .select(LIVE_COLUMNS)
    .not("video_id", "like", "manual-%")
    .or(`scheduled_start.gte.${since},actual_start.gte.${since}`);
  if (realError) throw realError;

  return deleteLiveRows(
    supabase,
    provisionalIdsCoveredByReal(provisional as PreviewLikeRow[], (reals ?? []) as PreviewLikeRow[])
  );
}
