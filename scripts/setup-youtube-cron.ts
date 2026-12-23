/**
 * Schedule YouTube tracker cron jobs using env from .env / .env.local
 *   npx tsx --env-file=.env scripts/setup-youtube-cron.ts
 */
import pg from "pg";

/** Collab lives on known channels (Lumina + past guests); no search quota. Away from the :00/:30 jobs. */
const GUEST_LIVE_CRON = "12,42 * * * *";
// Collab lives on any channel, every 3 hours (BKK 01:22, 04:22, ... 19:22, 22:22); 2 of the 100 daily search.list calls per run.
const SEARCH_LIVE_CRON = "22 */3 * * *";

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!databaseUrl || !supabaseUrl || !serviceRole) {
    console.error(
      "Missing DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, or SUPABASE_SERVICE_ROLE_KEY"
    );
    process.exit(1);
  }

  const fnUrl = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/youtube-tracker`;
  const authHeader = `Bearer ${serviceRole}`;

  const sql = `
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

do $$
begin
  perform cron.unschedule('run-youtube-step1-main');
exception when others then
  null;
end $$;

do $$
begin
  perform cron.unschedule('run-youtube-step2-search');
exception when others then
  null;
end $$;

do $$
begin
  perform cron.unschedule('run-youtube-guest-live');
exception when others then
  null;
end $$;

do $$
begin
  perform cron.unschedule('run-youtube-search-live');
exception when others then
  null;
end $$;

do $$
begin
  perform cron.unschedule('run-youtube-step3-refresh');
exception when others then
  null;
end $$;

do $$
begin
  perform cron.unschedule('run-youtube-live-monitor');
exception when others then
  null;
end $$;

select cron.schedule(
  'run-youtube-step1-main',
  '*/30 * * * *',
  $cron$
  select net.http_post(
    url := ${pgClientLiteral(fnUrl)},
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', ${pgClientLiteral(authHeader)}
    ),
    body := '{"action":"main"}'::jsonb
  ) as request_id;
  $cron$
);

-- Every 6h aligned to Bangkok midnight (UTC 17:00 = 00:00 BKK):
-- BKK 00:00 / 06:00 / 12:00 / 18:00 → UTC 17 / 23 / 05 / 11
select cron.schedule(
  'run-youtube-step2-search',
  '0 5,11,17,23 * * *',
  $cron$
  select net.http_post(
    url := ${pgClientLiteral(fnUrl)},
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', ${pgClientLiteral(authHeader)}
    ),
    body := '{"action":"search"}'::jsonb
  ) as request_id;
  $cron$
);

select cron.schedule(
  'run-youtube-guest-live',
  '${GUEST_LIVE_CRON}',
  $cron$
  select net.http_post(
    url := ${pgClientLiteral(fnUrl)},
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', ${pgClientLiteral(authHeader)}
    ),
    body := '{"action":"guest-live"}'::jsonb
  ) as request_id;
  $cron$
);

select cron.schedule(
  'run-youtube-search-live',
  '${SEARCH_LIVE_CRON}',
  $cron$
  select net.http_post(
    url := ${pgClientLiteral(fnUrl)},
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', ${pgClientLiteral(authHeader)}
    ),
    body := '{"action":"search-live"}'::jsonb
  ) as request_id;
  $cron$
);

-- Every hour at :00 (UTC) = every hour BKK as well
select cron.schedule(
  'run-youtube-step3-refresh',
  '0 * * * *',
  $cron$
  select net.http_post(
    url := ${pgClientLiteral(fnUrl)},
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', ${pgClientLiteral(authHeader)}
    ),
    body := '{"action":"refresh"}'::jsonb
  ) as request_id;
  $cron$
);

-- Live Discord alerts every minute, so the 30 minute reminder lands on time
select cron.schedule(
  'run-youtube-live-monitor',
  '* * * * *',
  $cron$
  select net.http_post(
    url := ${pgClientLiteral(fnUrl)},
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', ${pgClientLiteral(authHeader)}
    ),
    body := '{"action":"monitor"}'::jsonb
  ) as request_id;
  $cron$
);
`;

  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  try {
    await client.query(sql);
    const jobs = await client.query(
      `select jobid, jobname, schedule, active from cron.job where jobname like 'run-youtube-%' order by jobname`
    );
    console.log("OK scheduled:");
    for (const row of jobs.rows) {
      console.log(`- ${row.jobname} @ ${row.schedule} (active=${row.active})`);
    }
    console.log("target:", fnUrl);
  } finally {
    await client.end();
  }
}

function pgClientLiteral(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
