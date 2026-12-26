/**
 * Titles for lives on another channel. Mild-R's posters only say "ไปช่อง X" for those, but the host's
 * own gen has a combined poster (Lumina's X) with the real title in the host's row. While YouTube has
 * no waiting room yet, the preview gets that title; the real live still replaces the whole row.
 *
 * Each gen's poster has a fixed layout and a fixed row per talent, so only one cell is cropped and
 * read. The title is used only when the week and the start time in the picture both match.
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

type GuestPreview = PreviewLikeRow & { title: string };
type HostTitleNote = { tweet_id?: string; attempts?: number };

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

  const guests = ((data ?? []) as GuestPreview[]).filter(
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
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const weekStart = new Date(Date.parse(`${date}T00:00:00Z`) - weekday * DAY_MS)
      .toISOString()
      .slice(0, 10);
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
      } else {
        const startMs = Date.parse(`${date}T${cell.time}:00+07:00`);
        if (Math.abs(startMs - parseScheduleMs(rowScheduleIso(row))) > TIME_TOLERANCE_MS) {
          reason = `the host's live is at ${cell.time}`;
        } else {
          title = cell.title;
        }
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
