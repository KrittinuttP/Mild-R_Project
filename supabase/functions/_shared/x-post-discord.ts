/**
 * Discord alerts for X posts (Lumina Project posts + Mild-R's own live schedule posts).
 *
 * Rooms (webhook URLs are Supabase secrets; a room whose secret is not set is skipped):
 *   LUMINA_DISCORD_WEBHOOK_URL                  lumina alert: every Lumina post that is not a live schedule
 *   LUMINA_DISCORD_SCHEDULE_WEBHOOK_URL_<GEN>   one room per gen (e.g. _WORLD_END, _FIRST_MYTH); built
 *                                               from the post's group tag, so a new gen only needs a secret
 *   LUMINA_DISCORD_MILDR_SCHEDULE_WEBHOOK_URL   mildr-schedule (test room): Mild-R's own schedule only
 *                                               (Mild-R's X)
 *   Phase 2 honey rooms; only the Mild-R schedule room pings LUMINA_DISCORD_HONEY_ROLE_ID (@ฮันนี่)
 *   (Mos, 20 Dec 2026: no ping for Lumina posts or World End schedules):
 *   LUMINA_DISCORD_HONEY_WEBHOOK_URL            same posts as lumina alert
 *   LUMINA_DISCORD_HONEY_MILDR_SCHEDULE_WEBHOOK_URL      honey Mild-R schedule (Mild-R's X)
 *   LUMINA_DISCORD_HONEY_WORLD_END_SCHEDULE_WEBHOOK_URL  honey World End schedule (Lumina's X)
 *
 * Quiet hours (Mos, 21 Dec 2026): 01:00–07:59 Bangkok, Lumina posts are not sent (Mild-R's own
 * schedule posts still are). Held pairs are left unrecorded, so the first run from 08:00 sends them
 * (the 72 h alert window covers the gap). The site still updates all night; ops alerts and
 * LIVE NOW alerts are not affected.
 *
 * LUMINA_DISCORD_MODE: "live" sends; anything else (default) is a dry run that only records what
 * would be sent. Every (post, room) pair is recorded in mild_r.discord_post_alerts, so a post is
 * sent to a room at most once. Failures go to the ops channel (DISCORD_WEBHOOK_URL), never to fan
 * rooms. Logs carry the room name, never the URL.
 */

import { notifyJobDiscord } from "./discord-job-alert.ts";
import {
  groupInfo,
  groupRoomSlug,
  groupSecretSuffix,
  isKnownGroup,
  LUMINA_DEFAULT_COLOR,
  WORLD_END_GROUP,
} from "./lumina-x-rules.ts";

// Supabase client from esm.sh (Deno); typed loosely so this file has no URL import.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseLike = any;

export type AlertSource = "mildr" | "lumina";

export type AlertRoom = {
  /** Stored in discord_post_alerts.destination and shown in logs */
  destination: string;
  /** Secret holding the webhook URL */
  envName: string;
  /** Honey room (its own headline copy) */
  honey?: boolean;
  /** Ping @ฮันนี่ in this room */
  ping?: boolean;
  /** Per-gen schedule room: a missing secret is reported to ops once */
  group?: string;
};

export type AlertItem = {
  source: AlertSource;
  tweetId: string;
  rooms: AlertRoom[];
  payload: (room: AlertRoom) => Record<string, unknown>;
};

export type DispatchSummary = {
  mode: "live" | "dry_run";
  seeded: number;
  dryRun: number;
  sent: number;
  failed: number;
  noRoom: number;
  skipped: number;
  /** Lumina pairs left for after quiet hours (not recorded, sent from 08:00). */
  held: number;
};

const ALERTS_VIEW = "mild_r_discord_post_alerts";
const MAX_ATTEMPTS = 3;
const SEND_GAP_MS = 400;
const DONE_STATUSES = new Set(["sent", "dry_run", "seeded", "no_room"]);
const DEFAULT_SCHEDULE_PAGE_URL = "https://www.mildhoneycomb.com/live#this-week";
const TCO_RE = /https?:\/\/t\.co\/\S+/g;

/** Lumina alerts stay silent from 01:00 until 08:00 Asia/Bangkok (UTC+7, no DST). */
const QUIET_FROM_HOUR = 1;
const QUIET_UNTIL_HOUR = 8;

export function inDiscordQuietHours(now: Date = new Date()): boolean {
  const bangkokHour = (now.getUTCHours() + 7) % 24;
  return bangkokHour >= QUIET_FROM_HOUR && bangkokHour < QUIET_UNTIL_HOUR;
}

export function alertMode(): "live" | "dry_run" {
  return Deno.env.get("LUMINA_DISCORD_MODE")?.trim().toLowerCase() === "live" ? "live" : "dry_run";
}

function honeyRoleId(): string | undefined {
  const raw = Deno.env.get("LUMINA_DISCORD_HONEY_ROLE_ID")?.trim();
  return raw && /^\d{5,25}$/.test(raw) ? raw : undefined;
}

function webhookUrl(room: AlertRoom): string | undefined {
  return Deno.env.get(room.envName)?.trim() || undefined;
}

// ── Rooms ────────────────────────────────────────────────────────────────

export const ROOM_LUMINA_ALERT: AlertRoom = {
  destination: "lumina-alert",
  envName: "LUMINA_DISCORD_WEBHOOK_URL",
};
export const ROOM_HONEY_ALERT: AlertRoom = {
  destination: "honey-lumina-alert",
  envName: "LUMINA_DISCORD_HONEY_WEBHOOK_URL",
  honey: true,
};
export const ROOM_MILDR_SCHEDULE: AlertRoom = {
  destination: "mildr-schedule",
  envName: "LUMINA_DISCORD_MILDR_SCHEDULE_WEBHOOK_URL",
};
export const ROOM_HONEY_MILDR_SCHEDULE: AlertRoom = {
  destination: "honey-mildr-schedule",
  envName: "LUMINA_DISCORD_HONEY_MILDR_SCHEDULE_WEBHOOK_URL",
  honey: true,
  ping: true,
};
export const ROOM_HONEY_WORLD_END_SCHEDULE: AlertRoom = {
  destination: "honey-world-end-schedule",
  envName: "LUMINA_DISCORD_HONEY_WORLD_END_SCHEDULE_WEBHOOK_URL",
  honey: true,
};

export function genScheduleRoom(group: string): AlertRoom {
  return {
    destination: `lumina-schedule-${groupRoomSlug(group)}`,
    envName: `LUMINA_DISCORD_SCHEDULE_WEBHOOK_URL_${groupSecretSuffix(group)}`,
    group,
  };
}

/** Rooms for one Lumina post. */
export function luminaRooms(post: { is_live_schedule: boolean; schedule_group: string | null }): AlertRoom[] {
  if (!post.is_live_schedule || !post.schedule_group) {
    return [ROOM_LUMINA_ALERT, ROOM_HONEY_ALERT];
  }
  const rooms = [genScheduleRoom(post.schedule_group)];
  // World End schedules also go to the honey World End schedule room; mildr-schedule is Mild-R's own posts only.
  if (post.schedule_group === WORLD_END_GROUP) {
    rooms.push(ROOM_HONEY_WORLD_END_SCHEDULE);
  }
  // A group not in LUMINA_GROUPS may be a new gen, or a post that only looks like a schedule
  // (e.g. a campaign tag in the same spot). Also send it to the alert rooms so it is never lost.
  if (!isKnownGroup(post.schedule_group)) {
    rooms.push(ROOM_LUMINA_ALERT, ROOM_HONEY_ALERT);
  }
  return rooms;
}

/** Rooms for one of Mild-R's own live schedule posts. */
export const MILDR_SCHEDULE_ROOMS: AlertRoom[] = [ROOM_MILDR_SCHEDULE, ROOM_HONEY_MILDR_SCHEDULE];

// ── Payloads ─────────────────────────────────────────────────────────────

export type LuminaPostForAlert = {
  tweet_id: string;
  author_name: string | null;
  author_username: string | null;
  author_avatar: string | null;
  text: string | null;
  media_urls: string[] | null;
  posted_at: string | null;
  original_url: string | null;
  is_live_schedule: boolean;
  schedule_group: string | null;
  is_event: boolean;
  is_lumina_news: boolean;
  is_goods: boolean;
};

export type MildrSchedulePostForAlert = {
  tweet_id: string;
  author_name: string | null;
  author_username: string | null;
  author_avatar: string | null;
  text: string | null;
  media_urls: string[] | null;
  schedule_image_url: string | null;
  posted_at: string | null;
  original_url: string | null;
};

function cleanText(text: string | null, max = 1500): string {
  const t = (text ?? "").replace(TCO_RE, "").replace(/[ \t]+\n/g, "\n").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function firstImage(urls: string[] | null | undefined): string | null {
  return (
    (urls ?? []).find(
      (u) => /^https:\/\//i.test(u) && (u.includes("twimg.com") || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u))
    ) ?? null
  );
}

function postUrl(p: { original_url: string | null; author_username: string | null; tweet_id: string }, fallbackUser: string) {
  return p.original_url || `https://x.com/${p.author_username || fallbackUser}/status/${p.tweet_id}`;
}

/**
 * `content` = one short line above the card (also the phone notification text).
 * Rooms with `ping` start it with the @ฮันนี่ role mention.
 */
function withHeadline(room: AlertRoom, headline: string, payload: Record<string, unknown>): Record<string, unknown> {
  const roleId = room.ping ? honeyRoleId() : undefined;
  if (roleId) {
    // Mentions only ping from `content` (not embeds); allow exactly this role.
    return { ...payload, content: `<@&${roleId}> ${headline}`, allowed_mentions: { roles: [roleId] } };
  }
  return { ...payload, content: headline, allowed_mentions: { parse: [] } };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Week a schedule post covers, e.g. "Sun 13 – Sat 19 Dec" (dates in English, Bangkok time).
 * Same rule as the Mild-R live schedule registry (scheduleWeekStartFromPostedAt): a post on
 * Saturday is for the next Sun–Sat week; any other day, the Sun–Sat week it falls in
 * (e.g. Fri 11 Dec World End update = Sun 6 – Sat 12 Dec).
 */
export function scheduleWeekLabel(postedAt: string | null | undefined): string | null {
  if (!postedAt) return null;
  const ms = new Date(postedAt).getTime();
  if (!Number.isFinite(ms)) return null;
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
  const [y, m, d] = ymd.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const startOffset = day === 6 ? 1 : -day;
  const start = new Date(Date.UTC(y, m - 1, d + startOffset));
  const end = new Date(Date.UTC(y, m - 1, d + startOffset + 6));
  const fmt = (dt: Date, withMonth: boolean) =>
    `${WEEKDAYS[dt.getUTCDay()]} ${dt.getUTCDate()}${withMonth ? ` ${MONTHS[dt.getUTCMonth()]}` : ""}`;
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  return `${fmt(start, !sameMonth)} – ${fmt(end, true)}`;
}

function withWeek(line: string, postedAt: string | null): string {
  const week = scheduleWeekLabel(postedAt);
  return week ? `${line} · ${week}` : line;
}

/** Line above the card for a Lumina post (copy chosen by Mos, 17 Dec 2026). */
function luminaHeadline(post: LuminaPostForAlert, room: AlertRoom, groupName: string): string {
  if (post.is_live_schedule) {
    if (room.honey && post.schedule_group === WORLD_END_GROUP) {
      return withWeek("ตารางไลฟ์ World End สัปดาห์ใหม่มาแล้ว 🌍", post.posted_at);
    }
    return withWeek(`📅 ตารางไลฟ์ ${groupName} สัปดาห์ใหม่มาแล้ว`, post.posted_at);
  }
  // One category per post (lumina-x-rules.ts): Lumina News → event → goods → announcement.
  // Events read as announcements (Mos, 18 Dec: many are follow-up details, not a new event);
  // they still beat goods, so a ticket post with prices never shows as goods.
  if (post.is_lumina_news) return "📺 Lumina News รอบใหม่";
  if (post.is_goods) return "🛍️ กู๊ดใหม่จาก Lumina";
  return "📢 ประกาศใหม่จาก Lumina";
}

/** Line above the card for Mild-R's own schedule post. */
function mildrScheduleHeadline(room: AlertRoom, postedAt: string | null): string {
  return withWeek(
    room.honey ? "ตารางไลฟ์ของมายด์อาร์มาแล้ว เจอกันในไลฟ์นะ 💖" : "📅 ตารางไลฟ์มายด์อาร์สัปดาห์ใหม่",
    postedAt
  );
}

export function buildLuminaPayload(post: LuminaPostForAlert, room: AlertRoom): Record<string, unknown> {
  const url = postUrl(post, "LuminaVProject");
  const info = groupInfo(post.schedule_group);
  const title = post.is_live_schedule
    ? `📅 ตารางไลฟ์ ${info.name}`
    : post.is_lumina_news
      ? "📺 Lumina News"
      : post.is_goods
        ? "🛍️ กู๊ดจาก Lumina"
        : "📢 ประกาศจาก Lumina";
  const body = cleanText(post.text);
  const embed: Record<string, unknown> = {
    author: {
      name: post.author_name || "Lumina Project",
      url: "https://x.com/LuminaVProject",
      ...(post.author_avatar ? { icon_url: post.author_avatar } : {}),
    },
    title,
    url,
    description: [body, `🔗 ดูโพสต์บน X → ${url}`].filter(Boolean).join("\n\n"),
    color: post.is_live_schedule ? info.color : LUMINA_DEFAULT_COLOR,
    footer: { text: "Lumina Project · X" },
  };
  const image = firstImage(post.media_urls);
  if (image) embed.image = { url: image };
  if (post.posted_at) embed.timestamp = post.posted_at;
  // No username: each room shows its own webhook name and avatar (set in Discord).
  return withHeadline(room, luminaHeadline(post, room, info.name), { embeds: [embed] });
}

export function buildMildrSchedulePayload(post: MildrSchedulePostForAlert, room: AlertRoom): Record<string, unknown> {
  const url = postUrl(post, "MildRWorldEnd");
  const page = Deno.env.get("LIVE_SCHEDULE_PAGE_URL")?.trim() || DEFAULT_SCHEDULE_PAGE_URL;
  const body = cleanText(post.text);
  const embed: Record<string, unknown> = {
    author: {
      name: post.author_name || "Mild-R",
      url: "https://x.com/MildRWorldEnd",
      ...(post.author_avatar ? { icon_url: post.author_avatar } : {}),
    },
    title: "📅 ตารางไลฟ์ Mild-R",
    url,
    description: [body, `🔗 ดูโพสต์บน X → ${url}`, `🗓️ ดูตารางไลฟ์ทั้งสัปดาห์ → ${page}`]
      .filter(Boolean)
      .join("\n\n"),
    color: 0xf472b6,
    footer: { text: "Mild-R · X" },
  };
  const image = post.schedule_image_url || firstImage(post.media_urls);
  if (image) embed.image = { url: image };
  if (post.posted_at) embed.timestamp = post.posted_at;
  return withHeadline(room, mildrScheduleHeadline(room, post.posted_at), { embeds: [embed] });
}

// ── Sending ──────────────────────────────────────────────────────────────

async function postWebhook(
  room: AlertRoom,
  url: string,
  payload: Record<string, unknown>
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[x-post-discord] ${room.destination} webhook HTTP`, res.status, body.slice(0, 200));
      return { ok: false, reason: `HTTP ${res.status} ${body.slice(0, 120)}`.trim() };
    }
    return { ok: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.error(`[x-post-discord] ${room.destination}`, reason);
    return { ok: false, reason: reason.slice(0, 160) };
  }
}

type AlertRow = { source: string; tweet_id: string; destination: string; status: string; attempts: number };

async function loadAlertRows(supabase: SupabaseLike, items: AlertItem[]): Promise<Map<string, AlertRow>> {
  const rows = new Map<string, AlertRow>();
  const bySource = new Map<AlertSource, string[]>();
  for (const item of items) {
    const list = bySource.get(item.source) ?? [];
    list.push(item.tweetId);
    bySource.set(item.source, list);
  }
  for (const [source, ids] of bySource) {
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await supabase
        .from(ALERTS_VIEW)
        .select("source, tweet_id, destination, status, attempts")
        .eq("source", source)
        .in("tweet_id", ids.slice(i, i + 200));
      if (error) throw new Error(`discord_post_alerts read: ${error.message}`);
      for (const row of (data ?? []) as AlertRow[]) {
        rows.set(`${row.source}|${row.tweet_id}|${row.destination}`, row);
      }
    }
  }
  return rows;
}

async function saveAlertRow(
  supabase: SupabaseLike,
  row: { source: AlertSource; tweet_id: string; destination: string; status: string; attempts: number; detail?: string | null }
) {
  const { error } = await supabase.from(ALERTS_VIEW).upsert(
    { ...row, detail: row.detail ?? null, updated_at: new Date().toISOString() },
    { onConflict: "source,tweet_id,destination" }
  );
  if (error) throw new Error(`discord_post_alerts write: ${error.message}`);
}

async function noRoomReportedBefore(supabase: SupabaseLike, destination: string): Promise<boolean> {
  const { count, error } = await supabase
    .from(ALERTS_VIEW)
    .select("tweet_id", { count: "exact", head: true })
    .eq("destination", destination)
    .eq("status", "no_room");
  if (error) return true; // unsure → stay quiet rather than repeat
  return (count ?? 0) > 0;
}

/**
 * Record or send every (post, room) pair not handled before.
 * seed = true marks them as already handled without sending (first run of a source).
 */
export async function dispatchPostAlerts(
  supabase: SupabaseLike,
  items: AlertItem[],
  options: { seed?: boolean } = {}
): Promise<DispatchSummary> {
  const mode = alertMode();
  const summary: DispatchSummary = { mode, seeded: 0, dryRun: 0, sent: 0, failed: 0, noRoom: 0, skipped: 0, held: 0 };
  if (items.length === 0) return summary;
  const quiet = inDiscordQuietHours();

  const existing = await loadAlertRows(supabase, items);
  let sentOnce = false;

  for (const item of items) {
    for (const room of item.rooms) {
      const prev = existing.get(`${item.source}|${item.tweetId}|${room.destination}`);
      if (prev && (DONE_STATUSES.has(prev.status) || prev.attempts >= MAX_ATTEMPTS)) {
        summary.skipped += 1;
        continue;
      }
      const base = { source: item.source, tweet_id: item.tweetId, destination: room.destination };
      const url = webhookUrl(room);

      if (options.seed) {
        await saveAlertRow(supabase, { ...base, status: "seeded", attempts: 0 });
        summary.seeded += 1;
        continue;
      }
      if (mode === "dry_run") {
        await saveAlertRow(supabase, {
          ...base,
          status: "dry_run",
          attempts: 0,
          detail: url ? "room set" : "room not set",
        });
        summary.dryRun += 1;
        continue;
      }
      if (quiet && item.source === "lumina") {
        summary.held += 1;
        continue;
      }
      if (!url) {
        if (room.group && !(await noRoomReportedBefore(supabase, room.destination))) {
          const isNew = !isKnownGroup(room.group);
          await notifyJobDiscord({
            source: "edge-lumina-no-room",
            status: "notice",
            message: `${isNew ? "พบกลุ่มใหม่" : "ยังไม่มีห้อง"} #Lumina${room.group} → สร้างห้อง ${room.destination} แล้วตั้ง secret ${room.envName}`,
            meta: { group: room.group, destination: room.destination, tweet: item.tweetId },
          });
        }
        await saveAlertRow(supabase, { ...base, status: "no_room", attempts: 0 });
        summary.noRoom += 1;
        continue;
      }

      if (sentOnce) await new Promise((r) => setTimeout(r, SEND_GAP_MS));
      sentOnce = true;
      const attempts = (prev?.attempts ?? 0) + 1;
      const result = await postWebhook(room, url, item.payload(room));
      if (result.ok) {
        await saveAlertRow(supabase, { ...base, status: "sent", attempts });
        summary.sent += 1;
      } else {
        await saveAlertRow(supabase, { ...base, status: "failed", attempts, detail: result.reason });
        summary.failed += 1;
        await notifyJobDiscord({
          source: "edge-lumina-discord",
          status: "error",
          message: `ส่งเข้าห้อง ${room.destination} ไม่สำเร็จ (ครั้งที่ ${attempts}/${MAX_ATTEMPTS}): ${result.reason}`,
          meta: { source: item.source, tweet: item.tweetId, destination: room.destination },
        });
      }
    }
  }
  return summary;
}

/** True once any alert row (incl. the seed marker) exists for this source. */
export async function sourceHasAlertRows(supabase: SupabaseLike, source: AlertSource): Promise<boolean> {
  const { count, error } = await supabase
    .from(ALERTS_VIEW)
    .select("tweet_id", { count: "exact", head: true })
    .eq("source", source);
  if (error) throw new Error(`discord_post_alerts read: ${error.message}`);
  return (count ?? 0) > 0;
}

/** Marker row so a source is seeded once, even when it had no recent post to mark. */
export async function markSourceSeeded(supabase: SupabaseLike, source: AlertSource): Promise<void> {
  await saveAlertRow(supabase, { source, tweet_id: "_seed", destination: "_seed", status: "seeded", attempts: 0 });
}

/** One test message to one room, ignoring mode and the alert log. Run by hand only. */
export async function sendTestToRoom(
  room: AlertRoom,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; reason?: string }> {
  const url = webhookUrl(room);
  if (!url) return { ok: false, reason: `${room.envName} not set` };
  const result = await postWebhook(room, url, payload);
  return result.ok ? { ok: true } : { ok: false, reason: result.reason };
}

/** One sample to the mildr-schedule test room. */
export function sendTestToMildrSchedule(payload: Record<string, unknown>) {
  return sendTestToRoom(ROOM_MILDR_SCHEDULE, payload);
}
