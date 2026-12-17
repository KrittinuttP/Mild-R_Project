/**
 * Run the Lumina X feed by hand (Edge Function x-feed-sync).
 *   npx tsx --env-file=.env scripts/run-lumina-feed.ts sync   # one lumina-incremental run
 *   npx tsx --env-file=.env scripts/run-lumina-feed.ts test   # samples to the mildr-schedule test room only
 *   npx tsx --env-file=.env scripts/run-lumina-feed.ts test-all   # one test message per room (no honey rooms)
 *   npx tsx --env-file=.env scripts/run-lumina-feed.ts test-alert # lumina alert room: announcement, Lumina News, goods
 *   npx tsx --env-file=.env scripts/run-lumina-feed.ts test-latest # lumina alert room: the newest Lumina post only
 *   npx tsx --env-file=.env scripts/run-lumina-feed.ts reclassify # re-sort stored posts with the current rules (no Discord, no credits)
 * "sync" sends to Discord only when LUMINA_DISCORD_MODE=live is set as a Supabase secret;
 * otherwise it only records what would be sent. "test" ignores the mode and posts up to 3
 * samples (World End schedule, Lumina alert, Mild-R schedule) to mildr-schedule — no other room.
 * "test-all" sends one test message to every room that has a secret (lumina alert, each gen
 * room, mildr-schedule). Honey rooms are never tested.
 */

const ACTIONS = {
  sync: "lumina-incremental",
  test: "lumina-test",
  "test-all": "lumina-test",
  "test-alert": "lumina-test",
  "test-latest": "lumina-test",
  reclassify: "lumina-reclassify",
} as const;
const TEST_ROOMS: Record<string, string> = {
  "test-all": "all",
  "test-alert": "alert-types",
  "test-latest": "latest",
};

async function main() {
  const arg = (process.argv[2] ?? "") as keyof typeof ACTIONS;
  const action = ACTIONS[arg];
  if (!action) {
    console.error("Usage: tsx --env-file=.env scripts/run-lumina-feed.ts <sync|test|test-all|test-alert|test-latest|reclassify>");
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRole) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    process.exit(1);
  }

  const fnUrl = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/x-feed-sync`;
  const res = await fetch(fnUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serviceRole}`,
    },
    body: JSON.stringify(TEST_ROOMS[arg] ? { action, rooms: TEST_ROOMS[arg] } : { action }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  // Raw posts can be long; print the summary only.
  if (action === "lumina-test") {
    console.log(JSON.stringify({ status: res.status, ...body }, null, 2));
  } else {
    const { alerts, groups, ...rest } = body;
    console.log(JSON.stringify({ status: res.status, ...rest, groups, alerts }, null, 2));
  }
  if (!res.ok || body.success !== true) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
