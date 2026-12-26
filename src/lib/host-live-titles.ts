/**
 * What the other gens' combined posters (Lumina's X) add to Mild-R's previews, while YouTube has no
 * waiting room yet. The real live still replaces the whole row.
 *  - Lives on another channel: her posters only say "ไปช่อง X"; the title is in the host's cell.
 *  - Lives on her own channel: her posters only draw the guests' faces, but each guest's cell says
 *    "ไปช่อง MildR", so the live is a collab.
 *
 * Each gen's poster has a fixed layout and a fixed row per talent, so only the needed cells are
 * cropped and read. An answer counts only when the start time in the cell matches the preview.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";

import { resolveLuminaChannel } from "@/data/lumina-channels";
import {
  isCancelledPreview,
  isUnlinkedPreview,
  parseScheduleMs,
  previewLocalDate,
  rowScheduleIso,
  type PreviewLikeRow,
} from "@/lib/live-preview-match";
import { fetchImageAsBase64, generateWithGeminiApiKey } from "@/lib/live-schedule-agent";
import { fullSizeXImage } from "@/lib/world-end-schedule";
import { scheduleWeekStartFromPostedAt } from "@/lib/x-live-schedules";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A Saturday post covers up to the Saturday after it. */
const LOOKBACK_DAYS = 8;
/** Reads per run and per poster: the agent route has 60 seconds in total. */
const MAX_READS_PER_RUN = 2;
const MAX_ATTEMPTS = 3;
const TIME_TOLERANCE_MS = 30 * 60 * 1000;
/** Own-channel lives checked for guests per run, one read each, all at once (one week has 7 days) */
const MAX_GUEST_CHECKS_PER_RUN = 7;

/** What Mild-R's posters print when she is a guest. */
const PLACEHOLDER = "ไปช่อง";

type PosterLayout = {
  /** Talents from the top row down, as `title` in src/data/lumina-channels.ts */
  hosts: string[];
  dates: { left: number; top: number; width: number; height: number };
  cell: { left: number; step: number; width: number; height: number };
  rowTops: number[];
};

/**
 * Pixels on a 1920x1080 poster, keyed by schedule_group. Cells and row order were checked on the
 * posters for 29 Nov 2026 to 2 Jan 2027 (World End: from 6 Dec); who sits in which row was confirmed from
 * the collabs that two gens' posters both show. Dungeon Inc. has not posted one yet.
 */
const POSTER_LAYOUTS: Record<string, PosterLayout> = {
  WorldEnd: {
    hosts: ["AMI", "Xonebu", "Tsururu", "Mild-R", "Ashyra"],
    dates: { left: 300, top: 36, width: 610, height: 108 },
    cell: { left: 234, step: 237.2, width: 214, height: 152 },
    rowTops: [246, 413, 580, 746, 912],
  },
  Mutelu: {
    hosts: ["Arcanon", "Maneneko", "Meiyin", "Eveshaiah", "Kryspeia"],
    dates: { left: 310, top: 30, width: 580, height: 102 },
    cell: { left: 250, step: 235.8, width: 218, height: 137 },
    rowTops: [293, 434, 580, 726, 874],
  },
  FirstMyth: {
    hosts: ["Lilibelle", "Kona", "Sireen", "Mikael", "Reirin"],
    dates: { left: 1180, top: 18, width: 680, height: 144 },
    cell: { left: 242, step: 235.6, width: 228, height: 154 },
    rowTops: [258, 414, 570, 726, 882],
  },
  Muse: {
    hosts: ["Antolnette", "Dëa", "Hinaree", "Florynne"],
    dates: { left: 1185, top: 44, width: 710, height: 132 },
    cell: { left: 270, step: 231.2, width: 206, height: 150 },
    rowTops: [302, 494, 686, 876],
  },
};
const LAYOUT_WIDTH = 1920;
const POSTER_ASPECT = 16 / 9;
/** Width of the picture sent to the model */
const CROP_WIDTH = 1000;

export type HostSeat = { group: string; row: number };

/** Where a talent sits, or null for channels without a known combined poster. */
export function findHostSeat(channel: string | null | undefined): HostSeat | null {
  const title = resolveLuminaChannel(channel)?.title;
  if (!title) return null;
  for (const [group, layout] of Object.entries(POSTER_LAYOUTS)) {
    const row = layout.hosts.indexOf(title);
    if (row >= 0) return { group, row };
  }
  return null;
}

/** The poster's dates on top, the host's cell for one weekday (0 = Sunday) below. */
export async function cropHostCell(
  poster: Buffer,
  seat: HostSeat,
  weekday: number
): Promise<Buffer> {
  const { width = 0, height = 0 } = await sharp(poster).metadata();
  if (!height || Math.abs(width / height - POSTER_ASPECT) > 0.02) {
    throw new Error(`${seat.group} poster layout changed: ${width}x${height}`);
  }
  const { dates, cell, rowTops } = POSTER_LAYOUTS[seat.group];
  const scale = width / LAYOUT_WIDTH;
  const cut = (box: PosterLayout["dates"]) =>
    sharp(poster)
      .removeAlpha()
      .extract({
        left: Math.round(box.left * scale),
        top: Math.round(box.top * scale),
        width: Math.round(box.width * scale),
        height: Math.round(box.height * scale),
      })
      .resize({ width: CROP_WIDTH })
      .png()
      .toBuffer({ resolveWithObject: true });

  const [top, bottom] = await Promise.all([
    cut(dates),
    cut({
      left: cell.left + weekday * cell.step,
      top: rowTops[seat.row],
      width: cell.width,
      height: cell.height,
    }),
  ]);
  return sharp({
    create: {
      width: CROP_WIDTH,
      height: top.info.height + bottom.info.height,
      channels: 3,
      background: "#000",
    },
  })
    .composite([
      { input: top.data, left: 0, top: 0 },
      { input: bottom.data, left: 0, top: top.info.height },
    ])
    .png()
    .toBuffer();
}

const HOST_CELL_PROMPT = `The image shows two parts of a weekly VTuber stream schedule: the week's dates on top, and one cell of the schedule below.

Rules:
1. "week_start_day": the first day number in the dates (e.g. "20 DEC ▷ 26 DEC" → 20).
2. "time": the start time printed in the cell, 24-hour "HH:mm" ("20.30" → "20:30"). null when the cell says NO STREAM, No Stream or OFFLINE, or has no time.
3. "title": the text or game logo in the cell exactly as written, letter by letter, on one line. It is Thai, English or both. Keep "ft." and the names after it. Do not rephrase, translate or correct it. Leave out the time, the MEMBER badge and the small pictures. null when there is no title.

Respond ONLY with JSON, no markdown:
{"week_start_day": 20, "time": "21:00", "title": "…"}`;

export type HostCell = { time: string; title: string };

/** Model answer → the cell's live, or null when the cell has none. Throws when it can't be trusted. */
export function parseHostCell(text: string, weekStart: string): HostCell | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Host cell answer is not a JSON object");
  const parsed = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;

  const printed = Number(parsed.week_start_day);
  if (printed !== Number(weekStart.slice(8))) {
    throw new Error(`Host poster starts on day ${printed}, expected the week of ${weekStart}`);
  }
  if (parsed.time == null || parsed.title == null) return null;

  const time = String(parsed.time).trim().replace(".", ":").padStart(5, "0");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error("Host cell answer has no valid time");
  }
  const title = String(parsed.title).replace(/\s+/g, " ").trim();
  // Lao letters in a Thai title mean the text was misread.
  if (/[\u0E80-\u0EFF]/.test(title) || title.length > 200) {
    throw new Error("Host cell title is garbled");
  }
  if (!title || /^(no stream|offline)$/i.test(title)) return null;
  return { time, title };
}

export async function readHostCell(options: {
  imageUrl: string;
  seat: HostSeat;
  weekStart: string;
  weekday: number;
}): Promise<HostCell | null> {
  const image = await fetchImageAsBase64(options.imageUrl);
  const crop = await cropHostCell(
    Buffer.from(image.data, "base64"),
    options.seat,
    options.weekday
  );
  const text = await generateWithGeminiApiKey({
    prompt: HOST_CELL_PROMPT,
    mimeType: "image/png",
    imageBase64: crop.toString("base64"),
  });
  return parseHostCell(text, options.weekStart);
}

export type HostPoster = { tweetId: string; group: string; weekStart: string; imageUrl: string };

/** Every gen's recent posters, newest first (a corrected poster is posted again). */
export async function loadHostPosters(
  supabase: SupabaseClient,
  now = Date.now()
): Promise<HostPoster[]> {
  const { data, error } = await supabase
    .from("mild_r_lumina_x_posts")
    .select("tweet_id, schedule_group, media_urls, posted_at")
    .eq("is_live_schedule", true)
    .in("schedule_group", Object.keys(POSTER_LAYOUTS))
    .gte("posted_at", new Date(now - LOOKBACK_DAYS * DAY_MS).toISOString())
    .order("posted_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).flatMap((post) => {
    const image = (post.media_urls as string[] | null)?.[0];
    const weekStart = scheduleWeekStartFromPostedAt(post.posted_at as string | null);
    if (!image || !weekStart) return [];
    return [
      {
        tweetId: post.tweet_id as string,
        group: post.schedule_group as string,
        weekStart,
        imageUrl: fullSizeXImage(image),
      },
    ];
  });
}

type PreviewRow = PreviewLikeRow & { title: string };
type HostTitleNote = { tweet_id?: string; attempts?: number };
type GuestCheckNote = { posters?: string; attempts?: number; done?: boolean };

/** Weekday (0 = Sunday) and the Sunday of a YYYY-MM-DD date. */
function weekOf(date: string): { weekday: number; weekStart: string } {
  const ms = Date.parse(`${date}T00:00:00Z`);
  const weekday = new Date(ms).getUTCDay();
  return { weekday, weekStart: new Date(ms - weekday * DAY_MS).toISOString().slice(0, 10) };
}

function startsAt(row: PreviewLikeRow, date: string, time: string): boolean {
  const startMs = Date.parse(`${date}T${time}:00+07:00`);
  return Math.abs(startMs - parseScheduleMs(rowScheduleIso(row))) <= TIME_TOLERANCE_MS;
}

export type HostTitleResult = {
  video_id: string;
  from: string;
  /** New title, or null when the placeholder stays */
  to: string | null;
  reason?: string;
};

/**
 * Give upcoming "ไปช่อง X" previews the title from X's own poster. The placeholder stays when that
 * poster is not out, shows no live or another time that day, or cannot be read in 3 tries.
 */
export async function fillHostLiveTitles(
  supabase: SupabaseClient,
  options: { dryRun?: boolean; now?: number } = {}
): Promise<HostTitleResult[]> {
  const now = options.now ?? Date.now();
  const { data, error } = await supabase
    .from("mild_r_live_streams")
    .select(
      "video_id, title, channel_id, channel_name, source_title, is_own_channel, scheduled_start, scheduled_start_first, actual_start, actual_end, metadata"
    )
    .like("video_id", "manual-%")
    .like("title", `${PLACEHOLDER}%`)
    .eq("is_own_channel", false)
    .gte("scheduled_start", new Date(now).toISOString())
    .order("scheduled_start");
  if (error) throw error;

  const guests = ((data ?? []) as PreviewRow[]).filter(
    (row) => isUnlinkedPreview(row) && !isCancelledPreview(row)
  );
  if (guests.length === 0) return [];

  const posters = await loadHostPosters(supabase, now);
  const results: HostTitleResult[] = [];
  for (const row of guests) {
    if (results.length >= MAX_READS_PER_RUN) break;
    const seat = findHostSeat(row.channel_id);
    const date = previewLocalDate(row);
    if (!seat || !date) continue;
    const { weekday, weekStart } = weekOf(date);
    const poster = posters.find((p) => p.group === seat.group && p.weekStart === weekStart);
    if (!poster) continue;

    const note = (row.metadata?.host_title ?? {}) as HostTitleNote;
    const attempts = note.tweet_id === poster.tweetId ? (note.attempts ?? 0) : 0;
    if (attempts >= MAX_ATTEMPTS) continue;

    let title: string | null = null;
    let reason: string | undefined;
    try {
      const cell = await readHostCell({ imageUrl: poster.imageUrl, seat, weekStart, weekday });
      if (!cell) {
        reason = "no live in the host's cell";
      } else if (cell.title.startsWith(PLACEHOLDER)) {
        reason = `the host goes to another channel (${cell.title})`;
      } else if (!startsAt(row, date, cell.time)) {
        reason = `the host's live is at ${cell.time}`;
      } else {
        title = cell.title;
      }
    } catch (err) {
      reason = err instanceof Error ? err.message : String(err);
    }
    results.push({ video_id: row.video_id, from: row.title, to: title, reason });
    if (options.dryRun) continue;

    const { error: updateError } = await supabase
      .from("mild_r_live_streams")
      .update({
        ...(title ? { title } : {}),
        metadata: {
          ...row.metadata,
          ...(title ? { poster_title: row.title } : {}),
          host_title: { tweet_id: poster.tweetId, attempts: attempts + 1 },
        },
      })
      .eq("video_id", row.video_id)
      // Leave the row alone if someone renamed it while the poster was being read.
      .eq("title", row.title);
    if (updateError) throw updateError;
  }
  return results;
}

/** Cell size in the picture of one day across all gens */
const GRID_CELL = { width: 400, height: 280 };

type DecodedPoster = { group: string; data: Buffer; width: number; height: number };

async function decodePoster(poster: HostPoster): Promise<DecodedPoster> {
  const image = await fetchImageAsBase64(poster.imageUrl);
  const { data, info } = await sharp(Buffer.from(image.data, "base64"))
    .removeAlpha()
    .toColourspace("srgb")
    .resize({ width: LAYOUT_WIDTH })
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (Math.abs(info.width / info.height - POSTER_ASPECT) > 0.02) {
    throw new Error(`${poster.group} poster layout changed: ${info.width}x${info.height}`);
  }
  return { group: poster.group, data, width: info.width, height: info.height };
}

/** Everyone but Mild-R, top row down. */
function guestSeats(group: string): { host: string; row: number }[] {
  return POSTER_LAYOUTS[group].hosts
    .map((host, row) => ({ host, row }))
    .filter(({ host }) => host !== "Mild-R");
}

/** One weekday as a grid: one line per poster, one cell per talent. */
export async function cropGuestGrid(posters: DecodedPoster[], weekday: number): Promise<Buffer> {
  const layers = await Promise.all(
    posters.flatMap(({ group, data, width, height }, line) => {
      const { cell, rowTops } = POSTER_LAYOUTS[group];
      return guestSeats(group).map(async ({ row }, column) => ({
        input: await sharp(data, { raw: { width, height, channels: 3 } })
          .extract({
            left: Math.round(cell.left + weekday * cell.step),
            top: rowTops[row],
            width: cell.width,
            height: cell.height,
          })
          .resize({ ...GRID_CELL, fit: "contain", background: "#000" })
          .png()
          .toBuffer(),
        left: column * GRID_CELL.width,
        top: line * GRID_CELL.height,
      }));
    })
  );
  return sharp({
    create: {
      width: GRID_CELL.width * Math.max(...posters.map((p) => guestSeats(p.group).length)),
      height: GRID_CELL.height * posters.length,
      channels: 3,
      background: "#000",
    },
  })
    .composite(layers)
    .png()
    .toBuffer();
}

function buildGuestGridPrompt(posters: DecodedPoster[]): string {
  const lines = posters
    .map((p, i) => `line ${i + 1}: ${guestSeats(p.group).length} cells`)
    .join(", ");
  return `The image is a grid of cells cut from VTuber stream schedules. Each cell belongs to a different VTuber (${lines}).

Read every cell, left to right, line by line:
- "time": the start time printed in the cell, 24-hour "HH:mm" ("20.30" → "20:30"), or null when the cell says NO STREAM, No Stream or OFFLINE, or has no time.
- "text": the text or game logo exactly as written, on one line, or null when there is none. Leave out the time, the MEMBER badge and the small pictures.

Respond ONLY with JSON, no markdown: one array per line of the grid, with one object per cell, in order.
{"lines": [[{"time": "21:00", "text": "…"}, {"time": null, "text": null}]]}`;
}

/** Model answer → talents whose cell says they go to Mild-R's channel, with the printed time. */
export function parseGuestGrid(
  text: string,
  groups: string[]
): { host: string; time: string }[] {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Guest grid answer is not a JSON object");
  const { lines } = JSON.parse(text.slice(start, end + 1)) as { lines?: unknown };
  // A missing or extra cell would shift every name after it.
  if (
    !Array.isArray(lines) ||
    lines.length !== groups.length ||
    lines.some((line, i) => !Array.isArray(line) || line.length !== guestSeats(groups[i]).length)
  ) {
    throw new Error("Guest grid answer does not have one entry per cell");
  }
  return groups.flatMap((group, i) =>
    guestSeats(group).flatMap(({ host }, column) => {
      const cell = (lines[i][column] ?? {}) as { time?: unknown; text?: unknown };
      const target = /^ไปช่อง\s*(.+)$/.exec(String(cell.text ?? "").trim())?.[1];
      const time = String(cell.time ?? "").trim().replace(".", ":").padStart(5, "0");
      if (!target || !resolveLuminaChannel(target)?.isMain) return [];
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? [{ host, time }] : [];
    })
  );
}

export type GuestCheckResult = {
  video_id: string;
  title: string;
  /** Talents whose poster sends them to Mild-R's channel at that time */
  guests: string[];
  error?: string;
};

/**
 * Mark upcoming lives on Mild-R's own channel as collabs when another talent's poster says
 * "ไปช่อง MildR" that day. Each live is checked once per set of posters, so again when another
 * gen posts, and again after Mild-R's own poster replaces the World End rows.
 */
export async function markOwnChannelCollabs(
  supabase: SupabaseClient,
  options: { dryRun?: boolean; now?: number } = {}
): Promise<GuestCheckResult[]> {
  const now = options.now ?? Date.now();
  const { data, error } = await supabase
    .from("mild_r_live_streams")
    .select(
      "video_id, title, channel_id, channel_name, source_title, is_own_channel, scheduled_start, scheduled_start_first, actual_start, actual_end, metadata"
    )
    .like("video_id", "manual-%")
    .eq("is_own_channel", true)
    .eq("is_collab", false)
    .gte("scheduled_start", new Date(now).toISOString())
    .order("scheduled_start");
  if (error) throw error;

  // MEMBER lives have no guests.
  const lives = ((data ?? []) as PreviewRow[]).filter(
    (row) => isUnlinkedPreview(row) && !isCancelledPreview(row) && row.metadata?.member !== true
  );
  if (lives.length === 0) return [];

  const allPosters = await loadHostPosters(supabase, now);
  const due = lives
    .flatMap((row) => {
      const date = previewLocalDate(row);
      if (!date) return [];
      const { weekday, weekStart } = weekOf(date);
      const posters = Object.keys(POSTER_LAYOUTS).flatMap(
        (group) => allPosters.find((p) => p.group === group && p.weekStart === weekStart) ?? []
      );
      const key = posters.map((p) => p.tweetId).join(",");
      const note = (row.metadata?.guest_check ?? {}) as GuestCheckNote;
      const attempts = note.posters === key ? (note.attempts ?? 0) : 0;
      const done = note.posters === key && (note.done === true || attempts >= MAX_ATTEMPTS);
      return posters.length === 0 || done ? [] : [{ row, date, weekday, posters, key, attempts }];
    })
    .slice(0, MAX_GUEST_CHECKS_PER_RUN);

  // Each poster is downloaded once, however many days are read from it.
  const decoded = new Map<string, Promise<DecodedPoster>>();
  const decode = (poster: HostPoster) => {
    const known = decoded.get(poster.tweetId);
    if (known) return known;
    const loading = decodePoster(poster);
    decoded.set(poster.tweetId, loading);
    return loading;
  };

  return Promise.all(
    due.map(async ({ row, date, weekday, posters, key, attempts }) => {
      const result: GuestCheckResult = { video_id: row.video_id, title: row.title, guests: [] };
      try {
        const pictures = await Promise.all(posters.map(decode));
        const grid = await cropGuestGrid(pictures, weekday);
        const answer = await generateWithGeminiApiKey({
          prompt: buildGuestGridPrompt(pictures),
          mimeType: "image/png",
          imageBase64: grid.toString("base64"),
        });
        result.guests = parseGuestGrid(answer, pictures.map((p) => p.group))
          .filter(({ time }) => startsAt(row, date, time))
          .map(({ host }) => host);
      } catch (err) {
        result.error = err instanceof Error ? err.message : String(err);
      }
      if (options.dryRun) return result;

      const collab = result.guests.length > 0;
      const { error: updateError } = await supabase
        .from("mild_r_live_streams")
        .update({
          ...(collab ? { is_collab: true } : {}),
          metadata: {
            ...row.metadata,
            ...(collab ? { guests: result.guests } : {}),
            guest_check: { posters: key, attempts: attempts + 1, done: !result.error },
          },
        })
        .eq("video_id", row.video_id);
      if (updateError) throw updateError;
      return result;
    })
  );
}
