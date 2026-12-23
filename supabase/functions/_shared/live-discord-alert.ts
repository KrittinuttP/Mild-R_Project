/**
 * Fan-facing Discord alerts for upcoming / live streams.
 * Channels:
 *   LIVE_DISCORD_WEBHOOK_URL (falls back to Live_DISCORD_WEBHOOK_URL) — the original live channel.
 *   LIVE_DISCORD_HONEY_WEBHOOK_URL — a second channel; LIVE NOW messages there ping the role in
 *   LIVE_DISCORD_HONEY_ROLE_ID (@ฮันนี่), other kinds are posted without a ping (Mos, 23 Dec 2026).
 * Schedule alerts (new / moved) also link the fan site's live schedule (LIVE_SCHEDULE_PAGE_URL).
 * Separate from ops job alerts (DISCORD_WEBHOOK_URL). When the @ฮันนี่ channel fails, the ops
 * channel gets an error alert; failures never go to the live channels themselves.
 */

import { notifyJobDiscord } from "./discord-job-alert.ts";

export type LiveDiscordAlertKind =
  | "scheduled_new"
  | "rescheduled"
  | "soon_30min"
  | "live_now";

export type LiveDiscordAlertInput = {
  kind: LiveDiscordAlertKind;
  title: string;
  videoUrl: string;
  scheduledStart?: string | null;
  previousStart?: string | null;
  channelName?: string | null;
  /** Prefer cached Storage URL, then YouTube CDN, then hqdefault from videoId. */
  thumbnailUrl?: string | null;
  videoId?: string | null;
};

/** Public cover URL Discord can fetch (https). */
export function resolveLiveCoverUrl(entry: {
  thumbnailUrl?: string | null;
  videoId?: string | null;
  videoUrl?: string | null;
}): string | null {
  const direct = entry.thumbnailUrl?.trim();
  if (direct && /^https?:\/\//i.test(direct)) return direct;

  const fromField = entry.videoId?.trim();
  const fromUrl = entry.videoUrl
    ? entry.videoUrl.match(
        /(?:youtu\.be\/|v=|\/live\/|\/shorts\/)([A-Za-z0-9_-]{6,})/
      )?.[1]
    : undefined;
  const id = fromField || fromUrl;
  if (id && !id.startsWith("manual-")) {
    return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  }
  return null;
}

/** Discord embed colors (decimal) */
const COLORS: Record<LiveDiscordAlertKind, number> = {
  scheduled_new: 3447003, // blue
  rescheduled: 15105570, // orange
  soon_30min: 15844367, // gold
  live_now: 15158332, // red
};

const TITLES: Record<LiveDiscordAlertKind, string> = {
  scheduled_new: "📅 ประกาศตารางไลฟ์ใหม่",
  rescheduled: "⏳ แจ้งการเปลี่ยนแปลงเวลาไลฟ์",
  soon_30min: "⏰ เตรียมรับชม · ไลฟ์จะเริ่มในอีก ~30 นาที",
  live_now: "🔴 LIVE NOW · การถ่ายทอดสดเริ่มต้นแล้ว!",
};

/** "Starting soon" shows the real minutes left: a late run can have a little less than 30. */
function titleFor(entry: LiveDiscordAlertInput): string {
  if (entry.kind !== "soon_30min" || !entry.scheduledStart) return TITLES[entry.kind];
  const minutes = Math.round((new Date(entry.scheduledStart).getTime() - Date.now()) / 60000);
  if (!Number.isFinite(minutes)) return TITLES[entry.kind];
  return `⏰ เตรียมรับชม · ไลฟ์จะเริ่มในอีก ~${Math.max(1, minutes)} นาที`;
}

/** Live schedule on the fan site, linked from schedule alerts (new / moved). */
const DEFAULT_SCHEDULE_PAGE_URL = "https://www.mildhoneycomb.com/live#this-week";

function schedulePageUrl(): string {
  return Deno.env.get("LIVE_SCHEDULE_PAGE_URL")?.trim() || DEFAULT_SCHEDULE_PAGE_URL;
}

type LiveWebhookTarget = {
  /** Shown in logs instead of the URL. */
  label: string;
  url: string;
  /** Role pinged at the top of LIVE NOW messages to this channel. */
  roleId?: string;
};

function liveWebhookTargets(): LiveWebhookTarget[] {
  const main =
    Deno.env.get("LIVE_DISCORD_WEBHOOK_URL")?.trim() ||
    Deno.env.get("Live_DISCORD_WEBHOOK_URL")?.trim() ||
    undefined;
  const honey = Deno.env.get("LIVE_DISCORD_HONEY_WEBHOOK_URL")?.trim() || undefined;
  const roleRaw = Deno.env.get("LIVE_DISCORD_HONEY_ROLE_ID")?.trim();
  const roleId = roleRaw && /^\d{5,25}$/.test(roleRaw) ? roleRaw : undefined;

  const targets: LiveWebhookTarget[] = [];
  if (main) targets.push({ label: "live", url: main });
  if (honey && honey !== main) targets.push({ label: "honey", url: honey, roleId });
  return targets;
}

function bangkokParts(iso: string | null | undefined): {
  date: string;
  time: string;
  full: string;
} | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;

  const date = d.toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const time = d.toLocaleTimeString("th-TH", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return {
    date,
    time: `${time} น.`,
    full: `${date} · ${time} น. (BKK)`,
  };
}

export function buildLiveDiscordPayload(
  entry: LiveDiscordAlertInput,
  options: { mentionRoleId?: string } = {}
) {
  const when = bangkokParts(entry.scheduledStart);
  const prev = bangkokParts(entry.previousStart);
  const lines: string[] = [`**${entry.title}**`];

  if (entry.channelName) {
    lines.push(`ช่อง ${entry.channelName}`);
  }

  if (entry.kind === "rescheduled") {
    if (prev && when) {
      lines.push(`เปลี่ยนเป็น ${when.time} (จากเดิม ${prev.time})`);
    } else if (when) {
      lines.push(`เวลาใหม่: ${when.full}`);
    }
  } else if (entry.kind !== "live_now" && when) {
    lines.push(when.full);
  }

  lines.push(entry.videoUrl);

  if (entry.kind === "scheduled_new" || entry.kind === "rescheduled") {
    lines.push(`🗓️ ดูตารางไลฟ์ทั้งสัปดาห์ → ${schedulePageUrl()}`);
  }

  const coverUrl = resolveLiveCoverUrl(entry);
  const embed: Record<string, unknown> = {
    title: titleFor(entry),
    description: lines.join("\n"),
    color: COLORS[entry.kind],
    timestamp: new Date().toISOString(),
  };
  if (coverUrl) {
    // Full-width cover under the text (YouTube 16:9)
    embed.image = { url: coverUrl };
  }

  const payload: Record<string, unknown> = {
    username: "Mild-R Live",
    embeds: [embed],
  };
  if (options.mentionRoleId) {
    // Mentions only ping from `content` (not embeds); allow exactly this role.
    payload.content = `<@&${options.mentionRoleId}>`;
    payload.allowed_mentions = { roles: [options.mentionRoleId] };
  }
  return payload;
}

/**
 * POST one payload to one channel. Never throws. A failure is written to the function log
 * (channel label, never the URL) and returned as a short reason.
 */
async function postLiveWebhook(
  target: LiveWebhookTarget,
  payload: Record<string, unknown>
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const res = await fetch(target.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[live-discord] ${target.label} webhook HTTP`, res.status, body.slice(0, 200));
      return { ok: false, reason: `HTTP ${res.status} ${body.slice(0, 120)}`.trim() };
    }
    return { ok: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.error(`[live-discord] ${target.label}`, reason);
    return { ok: false, reason: reason.slice(0, 160) };
  }
}

/**
 * Send the alert to every configured live channel at once; one failing channel does not stop
 * the others. Never throws. True when at least one channel got it; no-ops if none is set.
 */
export async function notifyLiveDiscord(entry: LiveDiscordAlertInput): Promise<boolean> {
  const targets = liveWebhookTargets();
  if (targets.length === 0) {
    console.warn("[live-discord] LIVE_DISCORD_WEBHOOK_URL unset — skip");
    return false;
  }

  const results = await Promise.all(
    targets.map((target) =>
      postLiveWebhook(
        target,
        buildLiveDiscordPayload(entry, {
          mentionRoleId: entry.kind === "live_now" ? target.roleId : undefined,
        })
      )
    )
  );

  // @ฮันนี่ channel down → tell the ops channel (DISCORD_WEBHOOK_URL), never the live channels.
  for (const [index, result] of results.entries()) {
    if (result.ok || targets[index].label !== "honey") continue;
    await notifyJobDiscord({
      source: "edge-live-discord-honey",
      status: "error",
      message: `ส่งแจ้งเตือนไลฟ์เข้าช่อง @ฮันนี่ ไม่สำเร็จ: ${result.reason}`,
      meta: { kind: entry.kind, title: entry.title, video: entry.videoUrl },
    });
  }

  return results.some((result) => result.ok);
}
