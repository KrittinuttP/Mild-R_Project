import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { notifyJobDiscord } from "../_shared/discord-job-alert.ts";
import { notifyLiveDiscord } from "../_shared/live-discord-alert.ts";
import {
  LUMINA_RELATED_CHANNEL_IDS,
  MAIN_CHANNEL_ID,
  getLuminaSourceTitle,
} from "./lumina-master.ts";
import { collectPreviewIdsToDelete, type PreviewLikeRow } from "./preview-match.ts";
import {
  isHiddenChannel,
  isRealLive,
  membersPlaylistId,
  mentionsMildRVideo,
  PIXELA_OFFICIAL_CHANNEL_ID,
  saveVideoItems,
  tagsMildRCollab,
  VIDEO_PARTS,
  type YoutubeVideoItem,
} from "./video-classify.ts";

const YOUTUBE_API_KEY = Deno.env.get("YOUTUBE_API_KEY") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

/**
 * PostgREST intermittently rejects the per-request token with "JWT issued at future"
 * (token clock slightly ahead of the DB clock); a short retry gets past the skew.
 */
const JWT_CLOCK_SKEW_RE = /JWT issued at future/i;
const JWT_SKEW_RETRY_DELAYS_MS = [1000, 2000];

async function fetchWithJwtSkewRetry(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(input, init);
    if (res.status !== 401 || attempt >= JWT_SKEW_RETRY_DELAYS_MS.length) return res;
    if (!JWT_CLOCK_SKEW_RE.test(await res.clone().text())) return res;
    console.warn(`JWT issued at future · retry ${attempt + 1}`);
    await new Promise((resolve) => setTimeout(resolve, JWT_SKEW_RETRY_DELAYS_MS[attempt]));
  }
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  global: { fetch: fetchWithJwtSkewRetry },
});

/** Readable text for thrown non-Error values (e.g. PostgREST error objects). */
function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const { message, error, details, code } = err as Record<string, unknown>;
    const text = [message ?? error, details, code]
      .filter((part): part is string => typeof part === "string" && part.length > 0)
      .join(" · ");
    if (text) return text;
    try {
      return JSON.stringify(err).slice(0, 500);
    } catch {
      // fall through
    }
  }
  return String(err);
}

/** Sync logs are readable from the site, so strip anything credential-like. */
function redactSecrets(text: string): string {
  return text
    .replace(/([?&]key=)[^&\s"']+/gi, "$1***")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer ***")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "***")
    .replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+/g, "sb_$1_***");
}

const SEARCH_KEYWORD = "@MildRWorldEnd";
const REFRESH_LOOKBACK_DAYS = 30;
/** Reminder before a live. It may be a few minutes late (missed cron run); after that it is skipped, not sent at the wrong time. */
const REMINDER_MINUTES = 30;
const REMINDER_GRACE_MINUTES = 3;
/** Ignore tiny YouTube schedule jitter / half-hour snap noise */
const RESCHEDULE_MIN_DELTA_MS = 2 * 60 * 1000;
const COLLAB_TITLE_RE =
  /\bft\.?\b|\bfeat\.?\b|featuring|collab|コラボ|คอลแลป|คอลแลบ|คอลาบ|ร่วมกับ/i;

function classifyLiveOwnership(channelId: string, title: string) {
  const is_own_channel = channelId === MAIN_CHANNEL_ID;
  const is_collab = !is_own_channel || COLLAB_TITLE_RE.test(title);
  return { is_own_channel, is_collab };
}

/** Other channels' lives: see tagsMildRCollab (handle, or ft./คอลแลป + Mild-R in the title). */
function liveIsMildRCollab(row: StreamRow) {
  const description = row.metadata?.description;
  return tagsMildRCollab(row.title, typeof description === "string" ? description : null);
}

function isMildRLive(row: StreamRow) {
  return row.is_own_channel || liveIsMildRCollab(row);
}

function parseLikeCount(raw: string | undefined | null): number | null {
  if (raw == null || raw === "") return null;
  const n = parseInt(String(raw), 10);
  return Number.isFinite(n) ? n : null;
}

type StreamRow = {
  video_id: string;
  channel_id: string;
  channel_name: string;
  source_title: string | null;
  title: string;
  url: string;
  scheduled_start: string | null;
  scheduled_start_first: string | null;
  actual_start: string | null;
  actual_end: string | null;
  thumbnail_url: string | null;
  views_on_end: number | null;
  latest_views: number;
  likes_on_end: number | null;
  latest_likes: number | null;
  is_own_channel: boolean;
  is_collab: boolean;
  metadata: Record<string, unknown>;
};

type ExistingStream = {
  views_on_end: number | null;
  likes_on_end: number | null;
  latest_likes: number | null;
  scheduled_start: string | null;
  scheduled_start_first: string | null;
  actual_start: string | null;
  notified_live: boolean;
  metadata: Record<string, unknown> | null;
};

function isCancelledMeta(meta: Record<string, unknown> | null | undefined): boolean {
  if (!meta) return false;
  if (meta.cancelled === true) return true;
  if (String(meta.status ?? "").toLowerCase() === "cancelled") return true;
  return false;
}

/** Upcoming waiting-room style schedule (not started / not clearly past). */
function isFanAlertSchedule(
  scheduledStart: string | null | undefined,
  actualStart: string | null | undefined,
  actualEnd: string | null | undefined
): boolean {
  if (!scheduledStart || actualStart || actualEnd) return false;
  const t = new Date(scheduledStart).getTime();
  if (!Number.isFinite(t)) return false;
  // Allow slight lateness so late discovery still announces
  return t >= Date.now() - 15 * 60 * 1000;
}

function scheduleDeltaMs(
  a: string | null | undefined,
  b: string | null | undefined
): number | null {
  if (!a || !b) return null;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return null;
  return Math.abs(ta - tb);
}

async function saveToDatabase(streams: StreamRow[]) {
  if (streams.length === 0) return;

  const videoIds = streams.map((s) => s.video_id);
  const existingById = new Map<string, ExistingStream>();

  for (let i = 0; i < videoIds.length; i += 200) {
    const chunk = videoIds.slice(i, i + 200);
    const { data, error: lookupError } = await supabase
      .from("mild_r_live_streams")
      .select(
        "video_id, views_on_end, likes_on_end, latest_likes, scheduled_start, scheduled_start_first, actual_start, notified_live, metadata"
      )
      .in("video_id", chunk);

    if (lookupError) {
      console.error("❌ lookup existing streams:", lookupError.message);
      throw lookupError;
    }

    for (const row of data || []) {
      existingById.set(row.video_id as string, {
        views_on_end: (row.views_on_end as number | null) ?? null,
        likes_on_end: (row.likes_on_end as number | null) ?? null,
        latest_likes: (row.latest_likes as number | null) ?? null,
        scheduled_start: (row.scheduled_start as string | null) ?? null,
        scheduled_start_first:
          (row.scheduled_start_first as string | null) ?? null,
        actual_start: (row.actual_start as string | null) ?? null,
        notified_live: Boolean(row.notified_live),
        metadata:
          row.metadata && typeof row.metadata === "object"
            ? (row.metadata as Record<string, unknown>)
            : null,
      });
    }
  }

  type PendingLiveAlert = {
    kind: "scheduled_new" | "rescheduled";
    title: string;
    videoUrl: string;
    scheduledStart: string | null;
    previousStart?: string | null;
    channelName: string | null;
    thumbnailUrl: string | null;
    videoId: string;
  };
  const pendingAlerts: PendingLiveAlert[] = [];
  const rescheduledIds: string[] = [];

  // - views_on_end / likes_on_end / scheduled_start_first: first-seen lock
  // - scheduled_start: refresh while not started; freeze once actual_start exists
  // - metadata: preserve custom flags like member, preview, etc.
  // - notified_*: owned by monitorLiveNotifications, which can run at the same time, so never upserted here
  const merged = streams.map((row) => {
    const existing = existingById.get(row.video_id);
    const started =
      existing?.actual_start != null || row.actual_start != null;

    const nextScheduled = started
      ? (existing?.scheduled_start ?? row.scheduled_start)
      : row.scheduled_start;

    const isReal = !row.video_id.startsWith("manual-");
    const cancelled = isCancelledMeta({
      ...(existing?.metadata ?? {}),
      ...(row.metadata ?? {}),
    });

    if (
      isReal &&
      !cancelled &&
      !started &&
      !row.actual_end &&
      isFanAlertSchedule(nextScheduled, row.actual_start, row.actual_end)
    ) {
      if (!existing) {
        // First insert → waiting room / new schedule
        pendingAlerts.push({
          kind: "scheduled_new",
          title: row.title,
          videoUrl: row.url,
          scheduledStart: nextScheduled,
          channelName: row.channel_name,
          thumbnailUrl: row.thumbnail_url,
          videoId: row.video_id,
        });
      } else {
        const delta = scheduleDeltaMs(
          existing.scheduled_start,
          nextScheduled
        );
        if (
          delta != null &&
          delta >= RESCHEDULE_MIN_DELTA_MS &&
          existing.scheduled_start &&
          nextScheduled &&
          !existing.notified_live
        ) {
          pendingAlerts.push({
            kind: "rescheduled",
            title: row.title,
            videoUrl: row.url,
            scheduledStart: nextScheduled,
            previousStart: existing.scheduled_start,
            channelName: row.channel_name,
            thumbnailUrl: row.thumbnail_url,
            videoId: row.video_id,
          });
          rescheduledIds.push(row.video_id);
        }
      }
    }

    return {
      ...row,
      views_on_end: existing?.views_on_end ?? row.views_on_end,
      likes_on_end: existing?.likes_on_end ?? row.likes_on_end,
      latest_likes:
        row.latest_likes != null
          ? row.latest_likes
          : (existing?.latest_likes ?? row.latest_likes),
      scheduled_start_first:
        existing?.scheduled_start_first ??
        row.scheduled_start ??
        row.scheduled_start_first,
      scheduled_start: nextScheduled,
      metadata: {
        ...(existing?.metadata ?? {}),
        ...(row.metadata ?? {}),
      },
    };
  });

  const { error } = await supabase
    .from("mild_r_live_streams")
    .upsert(merged, { onConflict: "video_id" });

  if (error) {
    console.error("❌ Database Error:", error.message);
    throw error;
  }

  console.log(`💾 บันทึกสำเร็จ: ${merged.length} รายการ`);

  for (const alert of pendingAlerts) {
    await notifyLiveDiscord(alert);
  }
  if (pendingAlerts.length > 0) {
    console.log(
      `📢 Live Discord: ${pendingAlerts.length} schedule alert(s)`
    );
  }

  if (rescheduledIds.length > 0) {
    // New start time: let the 30 minute reminder fire again.
    const { error: resetError } = await supabase
      .from("mild_r_live_streams")
      .update({ notified_30min: false })
      .in("video_id", rescheduledIds)
      .eq("notified_live", false);
    if (resetError) console.error("reset reminder:", resetError.message);
  }

  await removeMatchingPreviews(merged);
  await archiveThumbnails(merged);
}

/** When a real live matches a manual mock, keep the real row and delete the mock. */
async function removeMatchingPreviews(reals: StreamRow[]) {
  const realOnly = reals.filter((r) => !r.video_id.startsWith("manual-"));
  if (realOnly.length === 0) return;

  const { data, error } = await supabase
    .from("mild_r_live_streams")
    .select(
      "video_id, channel_id, is_own_channel, scheduled_start, scheduled_start_first, actual_start, actual_end, metadata"
    )
    .or("video_id.like.manual-%,metadata->>preview.eq.true");

  if (error) {
    console.error("❌ preview lookup:", error.message);
    return;
  }

  const mocks = (data || []) as PreviewLikeRow[];
  const toDelete = collectPreviewIdsToDelete(realOnly, mocks);
  if (toDelete.length === 0) return;

  const { error: delError } = await supabase
    .from("mild_r_live_streams")
    .delete()
    .in("video_id", toDelete);

  if (delError) {
    console.error("❌ preview delete:", delError.message);
    return;
  }

  console.log(
    `🧹 ลบ mock ที่จับคู่ไลฟ์จริงแล้ว: ${toDelete.length} รายการ (${toDelete.join(", ")})`
  );
}

const CANCEL_AFTER_MS = 3 * 60 * 60 * 1000;
const BUCKET = "live-thumbs";

/** SHA-256 hex of an image — YouTube keeps the thumbnail URL when a cover changes, so compare bytes. */
async function sha256Hex(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Plain YouTube thumbnail URLs get a cache-buster so the CDN hands over the current cover. */
function freshThumbUrl(url: string) {
  return url.includes("?") ? url : `${url}?t=${Date.now()}`;
}

async function fetchImage(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const contentType = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
  return { bytes: new Uint8Array(await res.arrayBuffer()), contentType };
}

function isThumbLocked(row: StreamRow) {
  if (row.actual_end) return true;
  if (row.actual_start) return false;
  const scheduled = row.scheduled_start ?? row.scheduled_start_first;
  if (!scheduled) return false;
  const start = new Date(scheduled).getTime();
  if (!Number.isFinite(start)) return false;
  return Date.now() - start >= CANCEL_AFTER_MS;
}

/** Archive every cover version while upcoming/live; freeze after ended/cancelled. */
async function archiveThumbnails(streams: StreamRow[]) {
  for (const row of streams) {
    const sourceUrl = row.thumbnail_url;
    if (!sourceUrl) continue;

    try {
      const { data: current, error: curErr } = await supabase
        .from("mild_r_live_stream_thumbnails")
        .select("id, public_url, content_hash")
        .eq("video_id", row.video_id)
        .eq("is_current", true)
        .maybeSingle();

      if (curErr) {
        console.error("thumb current lookup:", curErr.message);
        continue;
      }

      const locked = isThumbLocked(row);
      if (locked && current) continue;

      let image: { bytes: Uint8Array; contentType: string };
      try {
        image = await fetchImage(freshThumbUrl(sourceUrl));
      } catch (err) {
        console.error(`thumb fetch ${row.video_id}:`, err instanceof Error ? err.message : err);
        continue;
      }
      const hash = await sha256Hex(image.bytes);

      if (current) {
        let currentHash = current.content_hash as string | null;
        if (!currentHash) {
          // Archived before content hashes existed: hash the stored copy once and keep it.
          try {
            currentHash = await sha256Hex((await fetchImage(current.public_url as string)).bytes);
            await supabase
              .from("mild_r_live_stream_thumbnails")
              .update({ content_hash: currentHash })
              .eq("id", current.id);
          } catch (err) {
            console.error(`thumb rehash ${row.video_id}:`, err instanceof Error ? err.message : err);
            continue;
          }
        }
        if (currentHash === hash) continue;
      }

      const { contentType, bytes } = image;
      const ext = contentType.includes("png")
        ? "png"
        : contentType.includes("webp")
          ? "webp"
          : "jpg";
      const path = `${row.video_id}/${Date.now()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, bytes, {
          contentType,
          upsert: false,
          cacheControl: "31536000",
        });

      if (upErr) {
        console.error(`thumb upload ${row.video_id}:`, upErr.message);
        continue;
      }

      const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
      const publicUrl = pub.publicUrl;

      if (current?.id) {
        await supabase
          .from("mild_r_live_stream_thumbnails")
          .update({ is_current: false })
          .eq("id", current.id);
      }

      const { error: insErr } = await supabase
        .from("mild_r_live_stream_thumbnails")
        .insert({
          video_id: row.video_id,
          storage_path: path,
          public_url: publicUrl,
          source_url: sourceUrl,
          content_hash: hash,
          is_current: true,
        });

      if (insErr) {
        console.error(`thumb insert ${row.video_id}:`, insErr.message);
        continue;
      }

      await supabase
        .from("mild_r_live_streams")
        .update({ thumbnail_cached_url: publicUrl })
        .eq("video_id", row.video_id);
      if (current) console.log(`🖼️ ปกใหม่ ${row.video_id} (เก็บปกเดิมไว้ในประวัติ)`);
    } catch (err) {
      console.error(
        `thumb archive ${row.video_id}:`,
        err instanceof Error ? err.message : err
      );
    }
  }
}

/** One videos.list pass: real lives → StreamRow, everything else (uploads, Shorts, Premieres) kept raw. */
async function getVideoDetails(
  videoIds: string[]
): Promise<{ lives: StreamRow[]; uploads: YoutubeVideoItem[] }> {
  const liveStreams: StreamRow[] = [];
  const uploads: YoutubeVideoItem[] = [];
  if (videoIds.length === 0) return { lives: liveStreams, uploads };

  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const idsParam = chunk.join(",");
    const url =
      `https://www.googleapis.com/youtube/v3/videos?part=${VIDEO_PARTS}&id=${idsParam}&key=${YOUTUBE_API_KEY}`;

    const res = await fetch(url);
    const data = await res.json();

    if (data.error) {
      throw new Error(data.error.message || "YouTube videos.list failed");
    }

    for (const item of data.items || []) {
      if (!isRealLive(item)) {
        uploads.push(item as YoutubeVideoItem);
        continue;
      }

      const viewCount = item.statistics?.viewCount
        ? parseInt(item.statistics.viewCount, 10)
        : 0;
      const likeCount = parseLikeCount(item.statistics?.likeCount);
      const ended = Boolean(item.liveStreamingDetails.actualEndTime);
      const channelId = item.snippet.channelId as string;
      const title = item.snippet.title as string;
      const { is_own_channel, is_collab } = classifyLiveOwnership(
        channelId,
        title
      );

      liveStreams.push({
        video_id: item.id,
        channel_id: channelId,
        channel_name: item.snippet.channelTitle,
        source_title: getLuminaSourceTitle(channelId),
        title,
        url: `https://www.youtube.com/watch?v=${item.id}`,
        scheduled_start: item.liveStreamingDetails.scheduledStartTime || null,
        scheduled_start_first:
          item.liveStreamingDetails.scheduledStartTime || null,
        actual_start: item.liveStreamingDetails.actualStartTime || null,
        actual_end: item.liveStreamingDetails.actualEndTime || null,
        thumbnail_url: item.snippet.thumbnails?.high?.url || null,
        views_on_end: ended ? viewCount : null,
        latest_views: viewCount,
        likes_on_end: ended ? likeCount : null,
        latest_likes: likeCount,
        is_own_channel,
        is_collab,
        metadata: {
          description: item.snippet.description,
          tags: item.snippet.tags || [],
          likes: item.statistics?.likeCount ?? null,
          ...(isHiddenChannel(channelId) ? { hidden: true } : {}),
        },
      });
    }
  }

  return { lives: liveStreams, uploads };
}

async function saveUploads(uploads: YoutubeVideoItem[]) {
  const rows = await saveVideoItems(supabase, uploads, getLuminaSourceTitle);
  if (rows.length > 0) {
    console.log(`🎬 บันทึกคลิป: ${rows.length} รายการ`);
  }
  return rows.length;
}

/**
 * Keyword search returns fan clips from any channel; only Mild-R's own uploads are kept.
 * Other official channels come in through checkGuestChannelPlaylists.
 */
function isOwnUpload(item: YoutubeVideoItem) {
  return item.snippet.channelId === MAIN_CHANNEL_ID;
}

/** Members-only uploads (UUMO playlist); members-only lives are skipped. */
async function checkMembersPlaylist() {
  const url =
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${membersPlaylistId(MAIN_CHANNEL_ID)}&maxResults=15&key=${YOUTUBE_API_KEY}`;
  const data = await (await fetch(url)).json();
  if (data.error) {
    console.error("members playlist:", data.error.message);
    return 0;
  }
  const videoIds = (data.items || []).map(
    (item: { snippet: { resourceId: { videoId: string } } }) =>
      item.snippet.resourceId.videoId
  ) as string[];
  if (videoIds.length === 0) return 0;

  const { uploads } = await getVideoDetails(videoIds);
  const rows = await saveVideoItems(supabase, uploads, getLuminaSourceTitle, {
    membersOnly: true,
  });
  if (rows.length > 0) console.log(`🔒 บันทึกคลิปเมมเบอร์: ${rows.length} รายการ`);
  return rows.length;
}

/** Step 1: main uploads playlist (low quota) */
async function checkMainChannel() {
  console.log("▶️ [Step 1] กำลังตรวจสอบช่องหลัก...");
  const playlistId = MAIN_CHANNEL_ID.replace(/^UC/, "UU");
  const url =
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${playlistId}&maxResults=15&key=${YOUTUBE_API_KEY}`;

  const res = await fetch(url);
  const data = await res.json();

  if (data.error) {
    throw new Error(data.error.message || "YouTube playlistItems failed");
  }

  const memberVideos = await checkMembersPlaylist();

  if (!data.items || data.items.length === 0) {
    return { saved: 0, videos: memberVideos, memberVideos };
  }

  const videoIds = data.items.map(
    (item: { snippet: { resourceId: { videoId: string } } }) =>
      item.snippet.resourceId.videoId
  );
  const { lives, uploads } = await getVideoDetails(videoIds);
  await saveToDatabase(lives);
  const videos = await saveUploads(uploads);
  return { saved: lives.length, videos: videos + memberVideos, memberVideos };
}

async function searchByEventType(
  eventType: "upcoming" | "live" | "completed",
  options?: { publishedAfter?: string; order?: string }
) {
  const params = new URLSearchParams({
    part: "snippet",
    q: SEARCH_KEYWORD,
    eventType,
    type: "video",
    maxResults: "25",
    key: YOUTUBE_API_KEY,
  });
  if (options?.publishedAfter) {
    params.set("publishedAfter", options.publishedAfter);
  }
  if (options?.order) {
    params.set("order", options.order);
  }

  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/search?${params.toString()}`
  );
  const data = await res.json();

  if (data.error) {
    throw new Error(data.error.message || `YouTube search (${eventType}) failed`);
  }

  return data;
}

async function fetchPlaylistVideoIds(channelId: string, maxResults = 8) {
  const playlistId = channelId.replace(/^UC/, "UU");
  const url =
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${playlistId}&maxResults=${maxResults}&key=${YOUTUBE_API_KEY}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.error) {
    console.error(`playlist ${channelId}:`, data.error.message);
    return [] as string[];
  }
  return (data.items || []).map(
    (item: { snippet: { resourceId: { videoId: string } } }) =>
      item.snippet.resourceId.videoId
  ) as string[];
}

/**
 * Master Lumina related IDs + any outside-agency hosts already in DB
 * (Search API often lags on ft. tags; playlist poll is the reliable path).
 */
async function loadGuestChannelIds(): Promise<string[]> {
  const ids = new Set<string>([
    ...LUMINA_RELATED_CHANNEL_IDS,
    PIXELA_OFFICIAL_CHANNEL_ID,
  ]);

  // One row per live, not per channel, so read every page or some channels go missing.
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("mild_r_live_streams")
      .select("channel_id")
      .eq("is_own_channel", false)
      .not("channel_id", "is", null)
      .order("video_id")
      .range(offset, offset + pageSize - 1);

    if (error) {
      console.error("guest channel lookup:", error.message);
      break;
    }
    for (const row of data || []) {
      if (row.channel_id) ids.add(row.channel_id as string);
    }
    if ((data?.length ?? 0) < pageSize) break;
  }

  ids.delete(MAIN_CHANNEL_ID);
  return [...ids];
}

/**
 * Poll recent uploads on Lumina master list (+ learned guests).
 * `livesOnly` (action "guest-live") skips clips; they stay on the 6-hourly "search" round.
 */
async function checkGuestChannelPlaylists({ livesOnly = false } = {}) {
  console.log(
    `▶️ [Step 2b] กำลังเช็ค playlist จาก master Lumina (${LUMINA_RELATED_CHANNEL_IDS.length} ช่อง)...`
  );
  const channelIds = await loadGuestChannelIds();
  const videoIds: string[] = [];

  for (const channelId of channelIds) {
    const ids = await fetchPlaylistVideoIds(channelId, 8);
    videoIds.push(...ids);
  }

  const unique = [...new Set(videoIds)];
  if (livesOnly && unique.length === 0) {
    // Playlist errors are only logged per channel; all of them empty means quota or key trouble.
    throw new Error(`guest-live: no videos from ${channelIds.length} channels`);
  }
  const { lives, uploads } = await getVideoDetails(unique);
  const guestCollabs = lives.filter(
    (row) => !row.is_own_channel && liveIsMildRCollab(row)
  );
  await saveToDatabase(guestCollabs);
  const videos = livesOnly
    ? 0
    : await saveUploads(uploads.filter(mentionsMildRVideo));
  return {
    channels: channelIds.length,
    master: LUMINA_RELATED_CHANNEL_IDS.length,
    scanned: unique.length,
    saved: guestCollabs.length,
    videos,
  };
}

/**
 * Action "search-live": keyword search for upcoming + live streams on any channel (2 search.list calls).
 * Clips and ended lives stay on the 6-hourly "search" round.
 */
async function searchRelatedLives() {
  console.log("▶️ [search-live] กำลังค้นหาไลฟ์คอลแลปจากทุกช่อง...");
  const [upcoming, live] = await Promise.all([
    searchByEventType("upcoming"),
    searchByEventType("live"),
  ]);
  const videoIds = [
    ...new Set(
      [...(upcoming.items || []), ...(live.items || [])]
        .map((item: { id?: { videoId?: string } }) => item.id?.videoId)
        .filter(Boolean) as string[]
    ),
  ];
  const { lives } = await getVideoDetails(videoIds);
  const kept = lives.filter(isMildRLive);
  await saveToDatabase(kept);
  return {
    saved: kept.length,
    scanned: videoIds.length,
    upcoming: upcoming.items?.length ?? 0,
    live: live.items?.length ?? 0,
  };
}

/** Step 2: keyword search upcoming + live + recent completed + recent mentions */
async function searchRelatedChannels() {
  console.log("▶️ [Step 2] กำลังค้นหาช่องอื่นๆ...");

  const publishedAfter = new Date(
    Date.now() - 21 * 24 * 60 * 60 * 1000
  ).toISOString();

  const [upcoming, live, completed, mentions] = await Promise.all([
    searchByEventType("upcoming"),
    searchByEventType("live"),
    searchByEventType("completed", {
      publishedAfter,
      order: "date",
    }),
    (async () => {
      const params = new URLSearchParams({
        part: "snippet",
        q: SEARCH_KEYWORD,
        type: "video",
        maxResults: "25",
        order: "date",
        publishedAfter,
        key: YOUTUBE_API_KEY,
      });
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/search?${params.toString()}`
      );
      const data = await res.json();
      if (data.error) {
        throw new Error(
          data.error.message || "YouTube search (mentions) failed"
        );
      }
      return data;
    })(),
  ]);

  // Sequential after search — avoids huge parallel playlist fan-out timeouts
  const playlistScan = await checkGuestChannelPlaylists();
  const items = [
    ...(upcoming.items || []),
    ...(live.items || []),
    ...(completed.items || []),
    ...(mentions.items || []),
  ];

  let searchSaved = 0;
  let searchVideos = 0;
  if (items.length > 0) {
    const videoIds = [
      ...new Set(
        items
          .map((item: { id?: { videoId?: string } }) => item.id?.videoId)
          .filter(Boolean) as string[]
      ),
    ];
    const { lives, uploads } = await getVideoDetails(videoIds);
    const kept = lives.filter(isMildRLive);
    const dropped = lives.length - kept.length;
    if (dropped > 0) {
      console.log(`⏭️ [Step 2] ข้าม ${dropped} ไลฟจากช่องอื่นที่ไม่ใช่คอลแลป (ไม่มี @MildRWorldEnd หรือ ft./คอลแลป + Mild-R)`);
    }
    await saveToDatabase(kept);
    searchSaved = kept.length;
    searchVideos = await saveUploads(uploads.filter(isOwnUpload));
  }

  const saved = searchSaved + playlistScan.saved;
  const videos = searchVideos + playlistScan.videos;
  const skipped = saved === 0 && videos === 0;
  if (skipped) {
    console.log("⏭️ [Step 2] ข้ามการทำงาน: ไม่พบไลฟ์ที่เกี่ยวข้องจากช่องอื่น");
  }

  return {
    saved,
    videos,
    skipped,
    searchSaved,
    playlistSaved: playlistScan.saved,
    playlistChannels: playlistScan.channels,
    upcoming: upcoming.items?.length ?? 0,
    live: live.items?.length ?? 0,
    completed: completed.items?.length ?? 0,
    mentions: mentions.items?.length ?? 0,
  };
}

/** Step 3: refresh views/likes for DB streams in the last N days (cheap videos.list). */
async function loadRecentVideoIds(): Promise<string[]> {
  const since = new Date(
    Date.now() - REFRESH_LOOKBACK_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const ids = new Set<string>();
  const pageSize = 500;
  let offset = 0;

  for (;;) {
    const { data, error } = await supabase
      .from("mild_r_live_streams")
      .select("video_id")
      .not("video_id", "like", "manual-%")
      .or(
        `actual_end.gte.${since},scheduled_start.gte.${since},actual_start.gte.${since}`
      )
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(`refresh lookup: ${error.message}`);
    }

    const batch = data ?? [];
    for (const row of batch) {
      if (row.video_id) ids.add(row.video_id as string);
    }
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  return [...ids];
}

async function loadRecentUploadIds(): Promise<string[]> {
  const since = new Date(
    Date.now() - REFRESH_LOOKBACK_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const { data, error } = await supabase
    .from("mild_r_videos")
    .select("video_id")
    .gte("published_at", since)
    .limit(1000);
  if (error) {
    throw new Error(`refresh videos lookup: ${error.message}`);
  }
  return (data ?? []).map((row: { video_id: string }) => row.video_id);
}

async function refreshRecentStreams() {
  console.log(
    `▶️ [Step 3] Refresh streams ย้อนหลัง ${REFRESH_LOOKBACK_DAYS} วัน (DB → videos.list)...`
  );
  const [videoIds, uploadIds] = await Promise.all([
    loadRecentVideoIds(),
    loadRecentUploadIds(),
  ]);

  const { lives } = await getVideoDetails(videoIds);
  await saveToDatabase(lives);

  const { uploads } = await getVideoDetails(uploadIds);
  const videos = await saveUploads(uploads);

  return {
    lookbackDays: REFRESH_LOOKBACK_DAYS,
    scanned: videoIds.length,
    saved: lives.length,
    videosScanned: uploadIds.length,
    videos,
    skipped: lives.length === 0 && videos === 0,
  };
}

type MonitorRow = {
  video_id: string;
  title: string | null;
  url: string | null;
  channel_name: string | null;
  scheduled_start: string | null;
  actual_start: string | null;
  actual_end: string | null;
  thumbnail_url: string | null;
  thumbnail_cached_url: string | null;
  notified_30min: boolean;
  notified_live: boolean;
  metadata: Record<string, unknown> | null;
};

function isRealYoutubeId(videoId: string): boolean {
  return Boolean(videoId) && !videoId.startsWith("manual-");
}

/** Light videos.list — only liveStreamingDetails + snippet.title */
async function fetchStreamingStatus(videoIds: string[]): Promise<
  Map<
    string,
    {
      title: string;
      actualStart: string | null;
      actualEnd: string | null;
      scheduledStart: string | null;
    }
  >
> {
  const out = new Map<
    string,
    {
      title: string;
      actualStart: string | null;
      actualEnd: string | null;
      scheduledStart: string | null;
    }
  >();
  if (videoIds.length === 0) return out;

  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const url =
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,liveStreamingDetails&id=${chunk.join(",")}&key=${YOUTUBE_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) {
      throw new Error(data.error.message || "YouTube videos.list (monitor) failed");
    }
    for (const item of data.items || []) {
      const details = item.liveStreamingDetails || {};
      out.set(item.id as string, {
        title: (item.snippet?.title as string) || "",
        actualStart: (details.actualStartTime as string) || null,
        actualEnd: (details.actualEndTime as string) || null,
        scheduledStart: (details.scheduledStartTime as string) || null,
      });
    }
  }
  return out;
}

/**
 * Fan live alerts — performance-first:
 * - 30 minutes before: DB clock only (0 YouTube quota); cron runs every minute so it lands on time
 * - LIVE: if actual_start already in DB → notify without API
 * - else videos.list only for due candidates in a tight window
 */
async function monitorLiveNotifications() {
  console.log("▶️ [monitor] Live Discord notifications...");
  const now = Date.now();
  const soonFrom = new Date(now).toISOString();
  const soonTo = new Date(now + 35 * 60 * 1000).toISOString();
  const liveFrom = new Date(now - 3 * 60 * 60 * 1000).toISOString();
  const liveTo = new Date(now + 15 * 60 * 1000).toISOString();

  const { data: rows, error } = await supabase
    .from("mild_r_live_streams")
    .select(
      "video_id, title, url, channel_name, scheduled_start, actual_start, actual_end, thumbnail_url, thumbnail_cached_url, notified_30min, notified_live, metadata"
    )
    .eq("notified_live", false)
    .is("actual_end", null)
    .not("scheduled_start", "is", null)
    .gte("scheduled_start", liveFrom)
    .lte("scheduled_start", soonTo);

  if (error) throw error;

  const candidates = ((rows ?? []) as MonitorRow[]).filter(
    (r) => isRealYoutubeId(r.video_id) && !isCancelledMeta(r.metadata)
  );

  let notified30 = 0;
  let notifiedLive = 0;
  let ytPolled = 0;

  // —— 30 minutes before (DB only) ——
  for (const row of candidates) {
    if (row.notified_30min || !row.scheduled_start || row.actual_start) continue;
    const minutesLeft = (new Date(row.scheduled_start).getTime() - now) / 60000;
    const due =
      minutesLeft <= REMINDER_MINUTES &&
      minutesLeft > REMINDER_MINUTES - REMINDER_GRACE_MINUTES;
    if (!due) continue;

    await notifyLiveDiscord({
      kind: "soon_30min",
      title: row.title || row.video_id,
      videoUrl: row.url || `https://www.youtube.com/watch?v=${row.video_id}`,
      scheduledStart: row.scheduled_start,
      channelName: row.channel_name,
      thumbnailUrl: row.thumbnail_cached_url || row.thumbnail_url,
      videoId: row.video_id,
    });
    const { error: updErr } = await supabase
      .from("mild_r_live_streams")
      .update({ notified_30min: true })
      .eq("video_id", row.video_id);
    if (updErr) {
      console.error("notify_30min update", row.video_id, updErr.message);
      continue;
    }
    notified30 += 1;
  }

  // —— LIVE: already have actual_start in DB ——
  for (const row of candidates) {
    if (row.notified_live) continue;
    if (!row.actual_start) continue;
    const videoUrl =
      row.url || `https://www.youtube.com/watch?v=${row.video_id}`;
    await notifyLiveDiscord({
      kind: "live_now",
      title: row.title || row.video_id,
      videoUrl,
      scheduledStart: row.scheduled_start,
      channelName: row.channel_name,
      thumbnailUrl: row.thumbnail_cached_url || row.thumbnail_url,
      videoId: row.video_id,
    });
    const { error: updErr } = await supabase
      .from("mild_r_live_streams")
      .update({
        notified_live: true,
        notified_30min: true,
      })
      .eq("video_id", row.video_id);
    if (updErr) {
      console.error("notify_live update", row.video_id, updErr.message);
      continue;
    }
    row.notified_live = true;
    notifiedLive += 1;
  }

  // —— LIVE: poll YouTube only for due rows still missing actual_start ——
  const pollIds = candidates
    .filter((r) => {
      if (r.notified_live || r.actual_start) return false;
      if (!r.scheduled_start) return false;
      const t = new Date(r.scheduled_start).getTime();
      if (!Number.isFinite(t)) return false;
      return t >= new Date(liveFrom).getTime() && t <= new Date(liveTo).getTime();
    })
    .map((r) => r.video_id);

  if (pollIds.length > 0) {
    ytPolled = pollIds.length;
    const statusMap = await fetchStreamingStatus(pollIds);
    for (const videoId of pollIds) {
      const st = statusMap.get(videoId);
      if (!st?.actualStart) continue;
      const row = candidates.find((r) => r.video_id === videoId);
      if (!row || row.notified_live) continue;

      const title = st.title || row.title || videoId;
      const videoUrl =
        row.url || `https://www.youtube.com/watch?v=${videoId}`;
      await notifyLiveDiscord({
        kind: "live_now",
        title,
        videoUrl,
        scheduledStart: st.scheduledStart || row.scheduled_start,
        channelName: row.channel_name,
        thumbnailUrl: row.thumbnail_cached_url || row.thumbnail_url,
        videoId: videoId,
      });

      const patch: Record<string, unknown> = {
        actual_start: st.actualStart,
        notified_live: true,
        notified_30min: true,
      };
      if (st.actualEnd) patch.actual_end = st.actualEnd;
      if (st.scheduledStart) patch.scheduled_start = st.scheduledStart;
      if (st.title) patch.title = st.title;

      const { error: updErr } = await supabase
        .from("mild_r_live_streams")
        .update(patch)
        .eq("video_id", videoId);
      if (updErr) {
        console.error("notify_live yt update", videoId, updErr.message);
        continue;
      }
      notifiedLive += 1;
    }
  }

  const skipped = notified30 === 0 && notifiedLive === 0;
  return {
    candidates: candidates.length,
    windowSoon: { from: soonFrom, to: soonTo },
    windowLivePoll: { from: liveFrom, to: liveTo },
    notified30,
    notifiedLive,
    ytPolled,
    skipped,
  };
}

async function writeSyncLog(entry: {
  source: string;
  status: "success" | "error" | "skipped";
  message?: string;
  saved_count?: number;
  meta?: Record<string, unknown>;
}) {
  const { error } = await supabase.from("mild_r_sync_logs").insert({
    source: entry.source,
    status: entry.status,
    message: entry.message ?? null,
    saved_count: entry.saved_count ?? 0,
    meta: entry.meta ?? null,
  });
  if (error) {
    console.error("❌ Sync log Error:", error.message);
  }
  await notifyJobDiscord(entry);
}

const INVALID_ACTION_MESSAGE =
  'Invalid action. Use "main", "search", "guest-live", "search-live", "refresh", or "monitor".';

Deno.serve(async (req) => {
  try {
    if (!YOUTUBE_API_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return new Response(
        JSON.stringify({ error: "Missing Edge Function secrets" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const { action } = await req.json().catch(() => ({}));

    if (action === "main") {
      const result = await checkMainChannel();
      await writeSyncLog({
        source: "edge-main",
        status: "success",
        message: `Main channel check saved ${result.saved} streams · ${result.videos} videos`,
        saved_count: result.saved,
        meta: result,
      });
      return new Response(
        JSON.stringify({ success: true, task: "main", ...result }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    if (action === "search") {
      const result = await searchRelatedChannels();
      await writeSyncLog({
        source: "edge-search",
        status: result.skipped ? "skipped" : "success",
        message: result.skipped
          ? "No related live/upcoming/completed streams or videos"
          : `Related search saved ${result.saved} streams · ${result.videos} videos`,
        saved_count: result.saved,
        meta: result,
      });
      return new Response(
        JSON.stringify({ success: true, task: "search", ...result }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    if (action === "guest-live" || action === "search-live") {
      const result =
        action === "guest-live"
          ? await checkGuestChannelPlaylists({ livesOnly: true })
          : await searchRelatedLives();
      await writeSyncLog({
        source: `edge-${action}`,
        status: result.saved === 0 ? "skipped" : "success",
        message:
          result.saved === 0
            ? "No collab lives on other channels"
            : `Collab lives saved ${result.saved} streams`,
        saved_count: result.saved,
        meta: result,
      });
      return new Response(
        JSON.stringify({ success: true, task: action, ...result }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    if (action === "refresh") {
      const result = await refreshRecentStreams();
      await writeSyncLog({
        source: "edge-refresh",
        status: result.skipped ? "skipped" : "success",
        message: result.skipped
          ? `No streams or videos refreshed in last ${result.lookbackDays} days`
          : `Refreshed ${result.saved}/${result.scanned} streams · ${result.videos}/${result.videosScanned} videos (${result.lookbackDays}d)`,
        saved_count: result.saved,
        meta: result,
      });
      return new Response(
        JSON.stringify({ success: true, task: "refresh", ...result }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    if (action === "monitor") {
      const result = await monitorLiveNotifications();
      // Quiet when nothing to alert — avoid ops Discord spam every minute
      if (!result.skipped) {
        await writeSyncLog({
          source: "edge-live-monitor",
          status: "success",
          message: `Live alerts · 30min=${result.notified30} live=${result.notifiedLive} ytPolled=${result.ytPolled}`,
          saved_count: result.notified30 + result.notifiedLive,
          meta: result,
        });
      }
      return new Response(
        JSON.stringify({ success: true, task: "monitor", ...result }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    await writeSyncLog({
      source: "edge-unknown",
      status: "error",
      message: INVALID_ACTION_MESSAGE,
    });

    return new Response(
      JSON.stringify({
        error: INVALID_ACTION_MESSAGE,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    const message = redactSecrets(errorMessage(err));
    console.error(message);
    await writeSyncLog({
      source: "edge-error",
      status: "error",
      message,
    });
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
