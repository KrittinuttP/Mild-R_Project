/**
 * Read-only check: titles for "ไปช่อง X" lives, read from the host's row on their gen's poster.
 * Never writes to the database. Uses 1 Gemini call per cell.
 *
 *   npm run check:host-titles                      # what the agent would change right now (max 2)
 *   npm run check:host-titles -- --host=Eveshaiah  # that talent's whole week, to compare by eye
 */
import { createClient } from "@supabase/supabase-js";

import {
  fillHostLiveTitles,
  findHostSeat,
  loadHostPosters,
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
    console.log(results.length ? "\nPASS · nothing was saved" : "PASS · no upcoming live to fill");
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
