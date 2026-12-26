import { NextResponse } from "next/server";

import { fillHostLiveTitles, markOwnChannelCollabs } from "@/lib/host-live-titles";
import { hasLiveAgentSecret } from "@/lib/live-agent-auth";
import {
  loadPendingLiveSchedules,
  processLiveScheduleRow,
  redactAgentSecrets,
} from "@/lib/live-schedule-agent";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  LIVE_SCHEDULE_AGENT_SOURCE,
  summarizeLiveAgentRun,
  writeSyncLog,
} from "@/lib/sync-logs";
import {
  ensureWorldEndScheduleRows,
  removeProvisionalCoveredByReal,
} from "@/lib/world-end-schedule";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RunBody = {
  limit?: unknown;
  dryRun?: unknown;
  tweetId?: unknown;
  /** Retry cron: no sync log when nothing is pending / due. */
  quietWhenIdle?: unknown;
};

/**
 * What the other gens' posters add: the real title of "ไปช่อง X" lives, and which lives on Mild-R's
 * channel are collabs. A nice-to-have: it never fails the run.
 */
async function readOtherGenPosters(supabase: ReturnType<typeof createAdminClient>) {
  if (!process.env.GEMINI_API_KEY?.trim()) return;
  try {
    for (const r of await markOwnChannelCollabs(supabase)) {
      const found = r.error
        ? `failed (${redactAgentSecrets(r.error)})`
        : r.guests.join(", ") || "no guests";
      console.log(`[live-agent] guests: ${r.title} → ${found}`);
    }
  } catch (err) {
    console.error("[live-agent] guests:", err);
  }
  try {
    for (const r of await fillHostLiveTitles(supabase)) {
      console.log(
        `[live-agent] host title: ${r.from} → ${r.to ?? `unchanged (${redactAgentSecrets(r.reason ?? "")})`}`
      );
    }
  } catch (err) {
    console.error("[live-agent] host titles:", err);
  }
}

export async function POST(request: Request) {
  if (!hasLiveAgentSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: RunBody = {};
  try {
    body = (await request.json()) as RunBody;
  } catch {
    body = {};
  }

  const limitRaw = Number(body.limit ?? 1);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(limitRaw, 5))
    : 1;
  const dryRun = body.dryRun === true;
  const quietWhenIdle = body.quietWhenIdle === true;
  const tweetId =
    typeof body.tweetId === "string" && body.tweetId.trim()
      ? body.tweetId.trim()
      : undefined;

  const apiBase = new URL(request.url).origin;
  const supabase = createAdminClient();

  // World End stand-in: a problem here must not stop Mild-R's own poster from being read.
  if (!dryRun && !tweetId) {
    try {
      await ensureWorldEndScheduleRows(supabase);
      await removeProvisionalCoveredByReal(supabase);
    } catch (err) {
      console.error("[live-agent] world end:", err);
    }
  }

  try {
    const rows = await loadPendingLiveSchedules(supabase, { limit, tweetId });

    if (rows.length === 0) {
      // Only on runs with no poster to read, to stay inside maxDuration.
      if (!dryRun && !tweetId) await readOtherGenPosters(supabase);
      if (!quietWhenIdle) {
        await writeSyncLog(
          summarizeLiveAgentRun({
            dryRun,
            via: "api",
            processed: 0,
            results: [],
          })
        );
      }
      return NextResponse.json({
        ok: true,
        dryRun,
        processed: 0,
        message: "No pending rows",
        results: [],
      });
    }

    if (!process.env.GEMINI_API_KEY?.trim()) {
      await writeSyncLog({
        source: LIVE_SCHEDULE_AGENT_SOURCE,
        status: "error",
        message: "GEMINI_API_KEY is not configured on this server",
        saved_count: 0,
        meta: { via: "api" },
      });
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on this server" },
        { status: 500 }
      );
    }

    const results = [];
    for (const row of rows) {
      results.push(
        await processLiveScheduleRow(supabase, row, { dryRun, apiBase })
      );
    }

    const summaryResults = results.map((r) => ({
      tweet_id: r.tweet_id,
      status: r.status,
      items: r.items.length,
      toInsert: r.toInsert?.length ?? null,
      skippedDates: r.skippedDates ?? [],
      imported: r.imported,
      error: r.error,
      attempt: r.attempt,
      nextRetryAt: r.nextRetryAt ?? null,
      recovered: r.recovered ?? false,
    }));

    await writeSyncLog(
      summarizeLiveAgentRun({
        dryRun,
        via: "api",
        processed: results.length,
        results: summaryResults,
      })
    );

    return NextResponse.json({
      ok: true,
      dryRun,
      processed: results.length,
      results: summaryResults,
    });
  } catch (err) {
    const message = redactAgentSecrets(
      err instanceof Error ? err.message : String(err)
    );
    await writeSyncLog({
      source: LIVE_SCHEDULE_AGENT_SOURCE,
      status: "error",
      message: message.slice(0, 500),
      saved_count: 0,
      meta: { via: "api", dryRun },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
