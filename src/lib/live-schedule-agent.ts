import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveLuminaChannel } from "@/data/lumina-channels";
import { notifyLiveScheduleRowDiscord } from "@/lib/discord-job-alert";
import {
  LIVE_AGENT_SECRET_HEADER,
  liveAgentSecret,
} from "@/lib/live-agent-auth";
import {
  buildLiveAgentPrompt,
  formatAllowedChannelsBlock,
} from "@/lib/live-agent-prompt";
import {
  bangkokDateFromIso,
  previewLocalDate,
  type PreviewLikeRow,
} from "@/lib/live-preview-match";
import {
  buildWorldEndPrompt,
  cropMildRRow,
  hasOwnScheduleForWeek,
  isProvisionalRow,
  loadProvisionalIds,
  parseWorldEndRow,
  removeProvisionalRows,
  WORLD_END_SOURCE,
} from "@/lib/world-end-schedule";
import {
  scheduleWeekStartFromPostedAt,
  type XLiveScheduleStatus,
} from "@/lib/x-live-schedules";

export type XLiveScheduleRow = {
  id: string;
  tweet_id: string;
  image_url: string | null;
  image_source_url: string | null;
  posted_at: string | null;
  /** Sunday (Asia/Bangkok) of the week this poster covers. */
  schedule_week_start?: string | null;
  status: XLiveScheduleStatus;
  attempt_count?: number | null;
  /** "mildr" = her own poster · "world_end" = Lumina's combined poster (provisional) */
  source?: string | null;
};

/** A date the model returned outside the poster week: moved (`to`) or dropped (`to: null`). */
export type PosterWeekFix = { from: string; to: string | null; title: string };

export type LiveAgentManualItem = {
  title: string;
  channel: string;
  date: string;
  time: string;
  member: boolean;
  own: boolean;
  collab: boolean;
  /**
   * Weekday printed on the poster (SUN…SAT). Only used to check the date against
   * the real calendar; removed before posting to /api/live/manual.
   */
  weekday?: Weekday;
  /** Set on lives read from the World End poster (see world-end-schedule.ts). */
  provisional?: typeof WORLD_END_SOURCE;
};

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
type Weekday = (typeof WEEKDAYS)[number];

function parseWeekday(value: unknown): Weekday | undefined {
  if (typeof value !== "string") return undefined;
  const key = value.trim().slice(0, 3).toUpperCase();
  return (WEEKDAYS as readonly string[]).includes(key) ? (key as Weekday) : undefined;
}

export type ProcessScheduleResult = {
  tweet_id: string;
  status: XLiveScheduleStatus;
  items: LiveAgentManualItem[];
  /** Items that would be / were posted (after day-dedupe). */
  toInsert?: LiveAgentManualItem[];
  skippedDates?: string[];
  imported?: number;
  error?: string;
  dryRun?: boolean;
  attempt?: number;
  /** Set when failed and an automatic retry is scheduled. */
  nextRetryAt?: string | null;
  /** Previously failed, now imported/skipped. */
  recovered?: boolean;
  /** Dates moved into / dropped from the poster week. */
  weekFixes?: PosterWeekFix[];
};

const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";

/** Minutes to wait before retry N (1-based attempt that just failed). */
const RETRY_BACKOFF_MINUTES = [30, 60, 120, 180];
/** After this many failed attempts the poster stays `failed` until reprocessed by hand. */
export const MAX_AGENT_ATTEMPTS = 6;

const PERMANENT_ERRORS = new Set(["Missing image_url"]);

export function nextRetryAtFor(attempt: number, from = Date.now()): string {
  const idx = Math.min(Math.max(attempt, 1), RETRY_BACKOFF_MINUTES.length) - 1;
  return new Date(from + RETRY_BACKOFF_MINUTES[idx] * 60_000).toISOString();
}

/** Strip API key (or fragments of it) from messages stored in public tables. */
export function redactAgentSecrets(message: string): string {
  const out = message.replace(/([?&]key=)[^&\s"]+/gi, "$1***");
  const key = process.env.GEMINI_API_KEY?.trim();
  const win = 8;
  if (!key || key.length < win) return out;

  const masked = new Array<boolean>(out.length).fill(false);
  for (let i = 0; i + win <= key.length; i++) {
    const frag = key.slice(i, i + win);
    let at = out.indexOf(frag);
    while (at >= 0) {
      for (let j = at; j < at + win; j++) masked[j] = true;
      at = out.indexOf(frag, at + 1);
    }
  }

  let result = "";
  for (let i = 0; i < out.length; i++) {
    if (!masked[i]) result += out[i];
    else if (i === 0 || !masked[i - 1]) result += "***";
  }
  return result;
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Prompt line that pins the model to the poster's Sun–Sat week. */
export function posterWeekHint(weekStart: string | null | undefined): string | null {
  if (!weekStart || !YMD_RE.test(weekStart)) return null;
  const weekEnd = addDaysYmd(weekStart, 6);
  return (
    `This poster covers ${weekStart} (Sunday) to ${weekEnd} (Saturday), Asia/Bangkok. ` +
    `Every "date" MUST be inside this range. Take the month and year from this range, never from the example JSON.`
  );
}

/**
 * Check each item against the real calendar and keep it inside the poster's Sun–Sat week.
 * Posters sometimes carry a wrong month label (e.g. "01 SEP ▷ 07 SEP" on the 1–7 Nov poster),
 * so when the printed date and the calendar disagree, the calendar wins:
 *  1. weekday printed on the poster (SUN…SAT) → that day of the poster week
 *  2. otherwise the day number → the poster-week date with the same day number
 *  3. otherwise the item is dropped.
 * Every change is reported back. The `weekday` helper field is stripped from the result.
 */
export function fitItemsToPosterWeek(
  items: LiveAgentManualItem[],
  weekStart: string | null | undefined
): { items: LiveAgentManualItem[]; fixes: PosterWeekFix[] } {
  const strip = (item: LiveAgentManualItem): LiveAgentManualItem => {
    const copy = { ...item };
    delete copy.weekday;
    return copy;
  };
  if (!weekStart || !YMD_RE.test(weekStart)) return { items: items.map(strip), fixes: [] };

  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysYmd(weekStart, i));
  const kept: LiveAgentManualItem[] = [];
  const fixes: PosterWeekFix[] = [];
  for (const raw of items) {
    const item = strip(raw);
    const byWeekday = raw.weekday ? weekDays[WEEKDAYS.indexOf(raw.weekday)] : undefined;
    // 7 consecutive days never repeat a day-of-month, so this is at most one match.
    const byDayNumber = weekDays.find((ymd) => ymd.slice(8) === item.date.slice(8));
    const target = byWeekday ?? (weekDays.includes(item.date) ? item.date : byDayNumber);
    if (!target) {
      fixes.push({ from: item.date, to: null, title: item.title });
      continue;
    }
    if (target !== item.date) fixes.push({ from: item.date, to: target, title: item.title });
    kept.push({ ...item, date: target });
  }
  return { items: kept, fixes };
}

function formatWeekFixes(fixes: PosterWeekFix[]): string {
  if (fixes.length === 0) return "";
  return (
    "Out-of-week dates: " +
    fixes.map((f) => (f.to ? `${f.from}→${f.to}` : `${f.from} dropped`)).join(", ")
  );
}

/**
 * Dates (Asia/Bangkok) that already have any live_streams row.
 * Used so Agent skips days that are already on the calendar.
 * Provisional World End rows do not count: every other source replaces them.
 */
export async function loadExistingLiveDates(
  supabase: SupabaseClient,
  dates: string[]
): Promise<Set<string>> {
  const unique = [...new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
  const existing = new Set<string>();
  if (unique.length === 0) return existing;

  const fromYmd = addDaysYmd(unique[0], -1);
  const toYmd = addDaysYmd(unique[unique.length - 1], 2);
  const fromIso = new Date(`${fromYmd}T00:00:00+07:00`).toISOString();
  const toIso = new Date(`${toYmd}T00:00:00+07:00`).toISOString();

  const selectCols =
    "video_id, channel_id, channel_name, source_title, is_own_channel, scheduled_start, scheduled_start_first, actual_start, actual_end, metadata";

  const [byScheduled, byFirst, byActual] = await Promise.all([
    supabase
      .from("mild_r_live_streams")
      .select(selectCols)
      .gte("scheduled_start", fromIso)
      .lt("scheduled_start", toIso),
    supabase
      .from("mild_r_live_streams")
      .select(selectCols)
      .gte("scheduled_start_first", fromIso)
      .lt("scheduled_start_first", toIso),
    supabase
      .from("mild_r_live_streams")
      .select(selectCols)
      .gte("actual_start", fromIso)
      .lt("actual_start", toIso),
  ]);

  for (const res of [byScheduled, byFirst, byActual]) {
    if (res.error) throw res.error;
  }

  const byId = new Map<string, PreviewLikeRow>();
  for (const row of [
    ...(byScheduled.data ?? []),
    ...(byFirst.data ?? []),
    ...(byActual.data ?? []),
  ] as PreviewLikeRow[]) {
    if (isProvisionalRow(row)) continue;
    byId.set(row.video_id, row);
  }

  const wanted = new Set(unique);
  for (const row of byId.values()) {
    const d =
      previewLocalDate(row) ||
      bangkokDateFromIso(
        row.scheduled_start_first ?? row.scheduled_start ?? row.actual_start
      );
    if (d && wanted.has(d)) existing.add(d);
  }
  return existing;
}

export async function filterItemsMissingOnCalendar(
  supabase: SupabaseClient,
  items: LiveAgentManualItem[]
): Promise<{
  toInsert: LiveAgentManualItem[];
  skipped: LiveAgentManualItem[];
  skippedDates: string[];
}> {
  const existing = await loadExistingLiveDates(
    supabase,
    items.map((i) => i.date)
  );
  const toInsert: LiveAgentManualItem[] = [];
  const skipped: LiveAgentManualItem[] = [];
  for (const item of items) {
    if (existing.has(item.date)) skipped.push(item);
    else toInsert.push(item);
  }
  const skippedDates = [...new Set(skipped.map((s) => s.date))].sort();
  return { toInsert, skipped, skippedDates };
}

export function parseAgentJsonArray(text: string): unknown[] {
  let raw = text.trim();
  if (raw.startsWith("```")) {
    raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  }
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start >= 0 && end > start) {
    raw = raw.slice(start, end + 1);
  }
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("Agent response is not a JSON array");
  }
  return parsed;
}

export function normalizeManualItems(raw: unknown[]): LiveAgentManualItem[] {
  const out: LiveAgentManualItem[] = [];
  for (let i = 0; i < raw.length; i++) {
    const row = raw[i];
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim() : "";
    const channelRaw =
      typeof o.channel === "string"
        ? o.channel.trim()
        : typeof o.channelId === "string"
          ? o.channelId.trim()
          : "mild-r";
    const date = typeof o.date === "string" ? o.date.trim() : "";
    let time =
      typeof o.time === "string" && o.time.trim() ? o.time.trim() : "20:00";
    if (/^\d:\d{2}$/.test(time)) time = `0${time}`;

    const member =
      o.member === true || o.isMember === true || o.is_member === true;

    let ownFlag: boolean | null =
      typeof o.own === "boolean"
        ? o.own
        : typeof o.isOwn === "boolean"
          ? o.isOwn
          : typeof o.is_own_channel === "boolean"
            ? o.is_own_channel
            : null;

    let collabFlag: boolean | null =
      typeof o.collab === "boolean"
        ? o.collab
        : typeof o.isCollab === "boolean"
          ? o.isCollab
          : null;

    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!/^\d{2}:\d{2}$/.test(time)) continue;

    const channel =
      resolveLuminaChannel(channelRaw) ?? resolveLuminaChannel("mild-r");
    if (!channel) continue;

    if (ownFlag == null) {
      ownFlag =
        Boolean(channel.isMain) ||
        /mild/i.test(channelRaw) ||
        member;
    }
    if (collabFlag == null) {
      collabFlag = !ownFlag;
    }

    const weekday = parseWeekday(o.weekday ?? o.day);
    out.push({
      title,
      channel: channel.isMain ? "mild-r" : channel.title,
      date,
      time,
      member,
      own: Boolean(ownFlag),
      collab: Boolean(collabFlag),
      ...(weekday ? { weekday } : {}),
    });
  }
  return out;
}

export async function fetchImageAsBase64(imageUrl: string): Promise<{
  mimeType: string;
  data: string;
}> {
  const res = await fetch(imageUrl, { headers: { Accept: "image/*" } });
  if (!res.ok) {
    throw new Error(`Failed to fetch schedule image: HTTP ${res.status}`);
  }
  const mimeType =
    res.headers.get("content-type")?.split(";")[0]?.trim() || "image/jpeg";
  const buf = Buffer.from(await res.arrayBuffer());
  return { mimeType, data: buf.toString("base64") };
}

/** Google AI Studio only (free-tier friendly). Never uses Vertex AI. */
export async function generateWithGeminiApiKey(options: {
  prompt: string;
  mimeType: string;
  imageBase64: string;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Set GEMINI_API_KEY from Google AI Studio (https://aistudio.google.com/apikey)"
    );
  }
  const modelRaw = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  // Env sometimes includes "models/" — URL already prefixes models/
  let model = modelRaw.replace(/^models\//i, "").trim();
  if (!/^gemini-[a-z0-9.\-]+$/i.test(model)) {
    // Never echo the raw value: a mis-pasted env can contain secrets
    console.warn(
      `[live-agent] GEMINI_MODEL is invalid; falling back to ${DEFAULT_GEMINI_MODEL}`
    );
    model = DEFAULT_GEMINI_MODEL;
  }
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: options.prompt },
            {
              inline_data: {
                mime_type: options.mimeType,
                data: options.imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: { temperature: 0.1, maxOutputTokens: 8192 },
    }),
  });

  const body = (await res.json()) as {
    error?: { message?: string };
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  if (!res.ok) {
    throw new Error(body.error?.message || `Gemini API HTTP ${res.status}`);
  }
  const text = body.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || "")
    .join("")
    .trim();
  if (!text) throw new Error("Gemini API returned empty text");
  return text;
}

export async function extractScheduleItemsFromImage(options: {
  imageUrl: string;
  postedAt?: string | null;
  /** Sunday of the poster week — pins the model to that week and repairs stray months. */
  weekStart?: string | null;
}): Promise<{
  rawText: string;
  items: LiveAgentManualItem[];
  weekFixes: PosterWeekFix[];
}> {
  const prompt = buildLiveAgentPrompt({
    postedAt: options.postedAt,
    weekHint: posterWeekHint(options.weekStart),
  });
  const image = await fetchImageAsBase64(options.imageUrl);

  const rawText = await generateWithGeminiApiKey({
    prompt,
    mimeType: image.mimeType,
    imageBase64: image.data,
  });

  const fitted = fitItemsToPosterWeek(
    normalizeManualItems(parseAgentJsonArray(rawText)),
    options.weekStart
  );
  return { rawText, items: fitted.items, weekFixes: fitted.fixes };
}

/** Mild-R's row of the World End combined poster. Throws when the layout or week does not match. */
export async function extractWorldEndItemsFromImage(options: {
  imageUrl: string;
  weekStart: string;
}): Promise<{ items: LiveAgentManualItem[]; weekFixes: PosterWeekFix[] }> {
  const image = await fetchImageAsBase64(options.imageUrl);
  const { image: row, timedDays } = await cropMildRRow(Buffer.from(image.data, "base64"));
  const rawText = await generateWithGeminiApiKey({
    prompt: buildWorldEndPrompt(formatAllowedChannelsBlock(), options.weekStart.slice(0, 4)),
    mimeType: "image/png",
    imageBase64: row.toString("base64"),
  });
  const fitted = fitItemsToPosterWeek(
    normalizeManualItems(parseWorldEndRow(rawText, options.weekStart, timedDays)),
    options.weekStart
  );
  return {
    items: fitted.items.map((item) => ({ ...item, provisional: WORLD_END_SOURCE })),
    weekFixes: fitted.fixes,
  };
}

export async function postManualLiveItems(
  items: LiveAgentManualItem[],
  options?: { apiBase?: string }
): Promise<{ inserted: number; body: unknown }> {
  if (items.length === 0) {
    return { inserted: 0, body: { ok: true, inserted: 0 } };
  }

  const base =
    options?.apiBase?.trim() ||
    process.env.LIVE_AGENT_API_BASE?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "http://localhost:3000";
  const url = `${base.replace(/\/$/, "")}/api/live/manual`;
  const secret = liveAgentSecret();
  if (!secret) {
    throw new Error("LIVE_AGENT_CRON_SECRET is not configured");
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      [LIVE_AGENT_SECRET_HEADER]: secret,
    },
    body: JSON.stringify(items),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof body === "object" &&
      body &&
      "error" in body &&
      typeof (body as { error: unknown }).error === "string"
        ? (body as { error: string }).error
        : `manual API HTTP ${res.status}`;
    throw new Error(message);
  }
  const inserted =
    typeof body === "object" &&
    body &&
    "inserted" in body &&
    typeof (body as { inserted: unknown }).inserted === "number"
      ? (body as { inserted: number }).inserted
      : items.length;
  return { inserted, body };
}

async function markSchedule(
  supabase: SupabaseClient,
  tweetId: string,
  patch: {
    status: XLiveScheduleStatus;
    parsed_json?: unknown;
    error_message?: string | null;
    agent_processed_at?: string | null;
    attempt: number;
    next_retry_at?: string | null;
  }
) {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("mild_r_x_live_schedules")
    .update({
      status: patch.status,
      parsed_json: patch.parsed_json ?? null,
      error_message: patch.error_message ?? null,
      agent_processed_at:
        patch.agent_processed_at === undefined
          ? now
          : patch.agent_processed_at,
      attempt_count: patch.attempt,
      last_attempt_at: now,
      next_retry_at: patch.next_retry_at ?? null,
      updated_at: now,
    })
    .eq("tweet_id", tweetId);
  if (error) throw error;
}

/**
 * Process one poster, track attempts / retry schedule, and alert Discord
 * on failure or when a previously failed poster recovers.
 */
export async function processLiveScheduleRow(
  supabase: SupabaseClient,
  row: XLiveScheduleRow,
  options?: { dryRun?: boolean; apiBase?: string }
): Promise<ProcessScheduleResult> {
  const dryRun = Boolean(options?.dryRun);
  const attempt = (row.attempt_count ?? 0) + 1;
  const result = await attemptLiveScheduleRow(supabase, row, {
    dryRun,
    apiBase: options?.apiBase,
    attempt,
  });
  result.attempt = attempt;
  if (dryRun) return result;

  if (result.status === "failed") {
    await notifyLiveScheduleRowDiscord({
      kind: "failed",
      tweetId: row.tweet_id,
      attempt,
      error: result.error,
      nextRetryAt: result.nextRetryAt ?? null,
      maxAttempts: MAX_AGENT_ATTEMPTS,
    });
  } else if (
    row.status === "failed" &&
    (result.status === "imported" || result.status === "skipped")
  ) {
    result.recovered = true;
    await notifyLiveScheduleRowDiscord({
      kind: "recovered",
      tweetId: row.tweet_id,
      attempt,
      imported: result.imported ?? 0,
      rowStatus: result.status,
    });
  }
  return result;
}

async function attemptLiveScheduleRow(
  supabase: SupabaseClient,
  row: XLiveScheduleRow,
  options: { dryRun: boolean; apiBase?: string; attempt: number }
): Promise<ProcessScheduleResult> {
  const { dryRun, apiBase, attempt } = options;

  const fail = async (rawMessage: string): Promise<ProcessScheduleResult> => {
    const message = redactAgentSecrets(rawMessage).slice(0, 2000);
    const nextRetryAt =
      PERMANENT_ERRORS.has(message) || attempt >= MAX_AGENT_ATTEMPTS
        ? null
        : nextRetryAtFor(attempt);
    if (!dryRun) {
      await markSchedule(supabase, row.tweet_id, {
        status: "failed",
        error_message: message,
        parsed_json: null,
        attempt,
        next_retry_at: nextRetryAt,
      });
    }
    return {
      tweet_id: row.tweet_id,
      status: "failed",
      items: [],
      error: message,
      dryRun,
      nextRetryAt,
    };
  };

  if (!row.image_url) {
    return fail("Missing image_url");
  }

  try {
    const weekStart =
      row.schedule_week_start ?? scheduleWeekStartFromPostedAt(row.posted_at);
    const isWorldEnd = row.source === WORLD_END_SOURCE;
    if (isWorldEnd && !weekStart) return fail("World End poster has no week");

    if (isWorldEnd && weekStart && (await hasOwnScheduleForWeek(supabase, weekStart))) {
      const note = "Mild-R's own schedule is already in for this week";
      if (!dryRun) {
        await markSchedule(supabase, row.tweet_id, {
          status: "skipped",
          error_message: note,
          attempt,
        });
      }
      return { tweet_id: row.tweet_id, status: "skipped", items: [], toInsert: [], dryRun, error: note };
    }

    const extracted = isWorldEnd && weekStart
      ? await extractWorldEndItemsFromImage({ imageUrl: row.image_url, weekStart })
      : await extractScheduleItemsFromImage({
          imageUrl: row.image_url,
          postedAt: row.posted_at,
          weekStart,
        });
    const { weekFixes } = extracted;
    // A provisional live that should have started already has nothing left to announce.
    const items = isWorldEnd
      ? extracted.items.filter(
          (item) => new Date(`${item.date}T${item.time}:00+07:00`).getTime() > Date.now()
        )
      : extracted.items;
    // This poster replaces what World End filled in for the week, days it leaves empty included.
    const staleIds =
      weekStart && items.length > 0 ? await loadProvisionalIds(supabase, weekStart) : [];
    const fixNote = formatWeekFixes(weekFixes);
    const withFixNote = (message: string | null) =>
      [message, fixNote].filter(Boolean).join(" · ") || null;

    if (items.length === 0) {
      if (!dryRun) {
        await markSchedule(supabase, row.tweet_id, {
          status: "skipped",
          parsed_json: weekFixes.length ? { week_fixes: weekFixes } : [],
          error_message: withFixNote("No extractable lives"),
          attempt,
        });
      }
      return {
        tweet_id: row.tweet_id,
        status: "skipped",
        items: [],
        toInsert: [],
        skippedDates: [],
        dryRun,
        weekFixes,
      };
    }

    const { toInsert, skippedDates } = await filterItemsMissingOnCalendar(
      supabase,
      items
    );

    if (toInsert.length === 0) {
      if (!dryRun) {
        await removeProvisionalRows(supabase, staleIds);
        await markSchedule(supabase, row.tweet_id, {
          status: "skipped",
          parsed_json: weekFixes.length ? { extracted: items, week_fixes: weekFixes } : items,
          error_message: withFixNote(
            `All dates already on calendar: ${skippedDates.join(", ")}`
          ),
          attempt,
        });
      }
      return {
        tweet_id: row.tweet_id,
        status: "skipped",
        items,
        toInsert: [],
        skippedDates,
        dryRun,
        error: `All dates already on calendar (${skippedDates.length})`,
        weekFixes,
      };
    }

    if (dryRun) {
      return {
        tweet_id: row.tweet_id,
        status: "pending",
        items,
        toInsert,
        skippedDates,
        dryRun: true,
        weekFixes,
      };
    }

    const { inserted } = await postManualLiveItems(toInsert, { apiBase });
    await removeProvisionalRows(supabase, staleIds);
    await markSchedule(supabase, row.tweet_id, {
      status: "imported",
      parsed_json: {
        extracted: items,
        imported: toInsert,
        skipped_dates: skippedDates,
        ...(weekFixes.length ? { week_fixes: weekFixes } : {}),
      },
      error_message: withFixNote(
        skippedDates.length > 0
          ? `Skipped existing dates: ${skippedDates.join(", ")}`
          : null
      ),
      attempt,
    });
    return {
      tweet_id: row.tweet_id,
      status: "imported",
      items,
      toInsert,
      skippedDates,
      imported: inserted,
      weekFixes,
    };
  } catch (err) {
    return fail(err instanceof Error ? err.message : String(err));
  }
}

const SCHEDULE_ROW_COLUMNS =
  "id, tweet_id, image_url, image_source_url, posted_at, schedule_week_start, status, attempt_count, source";

/**
 * Rows to process: pending first (Mild-R's own poster before World End, then newest
 * first), then failed rows whose next_retry_at has passed. A tweetId bypasses status filters.
 */
export async function loadPendingLiveSchedules(
  supabase: SupabaseClient,
  options?: { limit?: number; tweetId?: string }
): Promise<XLiveScheduleRow[]> {
  const limit = Math.max(1, Math.min(options?.limit ?? 1, 20));

  if (options?.tweetId) {
    const { data, error } = await supabase
      .from("mild_r_x_live_schedules")
      .select(SCHEDULE_ROW_COLUMNS)
      .eq("tweet_id", options.tweetId)
      .limit(1);
    if (error) throw error;
    return (data ?? []) as XLiveScheduleRow[];
  }

  const { data: pending, error: pendingErr } = await supabase
    .from("mild_r_x_live_schedules")
    .select(SCHEDULE_ROW_COLUMNS)
    .eq("status", "pending")
    .order("source", { ascending: true }) // "mildr" sorts before "world_end"
    .order("posted_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (pendingErr) throw pendingErr;

  const rows = (pending ?? []) as XLiveScheduleRow[];
  if (rows.length >= limit) return rows;

  const { data: due, error: dueErr } = await supabase
    .from("mild_r_x_live_schedules")
    .select(SCHEDULE_ROW_COLUMNS)
    .eq("status", "failed")
    .not("next_retry_at", "is", null)
    .lte("next_retry_at", new Date().toISOString())
    .order("next_retry_at", { ascending: true })
    .limit(limit - rows.length);
  if (dueErr) throw dueErr;

  return [...rows, ...((due ?? []) as XLiveScheduleRow[])];
}
