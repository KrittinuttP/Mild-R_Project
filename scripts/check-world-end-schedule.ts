/**
 * Read-only check: what the agent reads from the latest World End posters (Mild-R's row only).
 * Never writes to the database. Uses 1 Gemini call per poster.
 *
 *   npm run check:world-end                 # latest 3 posters
 *   npm run check:world-end -- --limit=1
 */
import { createClient } from "@supabase/supabase-js";

import {
  extractWorldEndItemsFromImage,
  redactAgentSecrets,
} from "../src/lib/live-schedule-agent";
import { fullSizeXImage } from "../src/lib/world-end-schedule";
import { scheduleWeekStartFromPostedAt } from "../src/lib/x-live-schedules";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key || !process.env.GEMINI_API_KEY?.trim()) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or GEMINI_API_KEY");
  }
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const limit = Math.min(Math.max(Number(limitArg?.slice(8) ?? 3) || 3, 1), 5);

  const { data, error } = await createClient(url, key)
    .from("mild_r_lumina_x_posts")
    .select("tweet_id, media_urls, posted_at")
    .eq("is_live_schedule", true)
    .eq("schedule_group", "WorldEnd")
    .order("posted_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  if (!data?.length) throw new Error("No World End schedule posts found");

  let failed = 0;
  for (const post of data) {
    const image = (post.media_urls as string[] | null)?.[0];
    const weekStart = scheduleWeekStartFromPostedAt(post.posted_at as string);
    console.log(`\nhttps://x.com/i/status/${post.tweet_id} · week of ${weekStart}`);
    try {
      if (!image || !weekStart) throw new Error("post has no image or date");
      const { items } = await extractWorldEndItemsFromImage({
        imageUrl: fullSizeXImage(image),
        weekStart,
      });
      for (const item of items) {
        const tag = item.member ? " [MEMBER]" : item.own ? "" : ` [${item.channel}]`;
        console.log(`  ${item.date} ${item.time}  ${item.title}${tag}`);
      }
      if (items.length === 0) console.log("  (no lives)");
    } catch (err) {
      failed += 1;
      console.log(`  FAIL · ${redactAgentSecrets(err instanceof Error ? err.message : String(err))}`);
    }
  }
  console.log(failed ? `\nFAIL · ${failed} poster(s)` : "\nPASS · compare the lines above with the posters");
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error("FAIL ·", redactAgentSecrets(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
