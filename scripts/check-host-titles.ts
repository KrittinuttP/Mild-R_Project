/**
 * Read-only check of what the other gens' posters add: titles for "ไปช่อง X" lives, and guests on
 * Mild-R's own channel. Never writes to the database. Uses 1 Gemini call per live or cell.
 *
 *   npm run check:host-titles                      # what the agent would change right now
 *   npm run check:host-titles -- --host=Eveshaiah  # that talent's whole week, to compare by eye
 */
import { createClient } from "@supabase/supabase-js";

import {
  fillHostLiveTitles,
  findHostSeat,
  loadHostPosters,
  markOwnChannelCollabs,
  readHostCell,
} from "../src/lib/host-live-titles";
import { redactAgentSecrets } from "../src/lib/live-schedule-agent";

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

function errorText(err: unknown): string {
  return redactAgentSecrets(err instanceof Error ? err.message : String(err));
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key || !process.env.GEMINI_API_KEY?.trim()) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or GEMINI_API_KEY");
  }
  const supabase = createClient(url, key);
  const host = process.argv.find((a) => a.startsWith("--host="))?.slice(7);

  if (!host) {
    const results = await fillHostLiveTitles(supabase, { dryRun: true });
    for (const r of results) {
      console.log(`${r.from} → ${r.to ?? `(unchanged: ${redactAgentSecrets(r.reason ?? "")})`}`);
    }
    if (results.length === 0) console.log("No upcoming live on another channel to fill");

    const checks = await markOwnChannelCollabs(supabase, { dryRun: true });
    for (const c of checks) {
      const found = c.error
        ? `FAIL · ${redactAgentSecrets(c.error)}`
        : c.guests.length
          ? `collab with ${c.guests.join(", ")}`
          : "solo";
      console.log(`${c.title} → ${found}`);
    }
    if (checks.length === 0) console.log("No upcoming solo live to check for guests");
    const failed = checks.some((c) => c.error);
    console.log(failed ? "\nFAIL · see above" : "\nPASS · nothing was saved");
    if (failed) process.exitCode = 1;
    return;
  }

  const seat = findHostSeat(host);
  if (!seat) throw new Error(`${host} is not on a known poster`);
  const poster = (await loadHostPosters(supabase)).find((p) => p.group === seat.group);
  if (!poster) throw new Error(`No recent ${seat.group} poster`);
  console.log(`${host} · ${seat.group} row ${seat.row + 1} · week of ${poster.weekStart}`);
  console.log(`https://x.com/i/status/${poster.tweetId}\n`);
  let failed = 0;
  for (let weekday = 0; weekday < 7; weekday++) {
    try {
      const cell = await readHostCell({
        imageUrl: poster.imageUrl,
        seat,
        weekStart: poster.weekStart,
        weekday,
      });
      console.log(`  ${WEEKDAYS[weekday]}  ${cell ? `${cell.time}  ${cell.title}` : "(no live)"}`);
    } catch (err) {
      failed += 1;
      console.log(`  ${WEEKDAYS[weekday]}  FAIL · ${errorText(err)}`);
    }
  }
  console.log(failed ? `\nFAIL · ${failed} cell(s)` : "\nPASS · compare the lines above with the poster");
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error("FAIL ·", errorText(err));
  process.exit(1);
});
