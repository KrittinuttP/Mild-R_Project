/**
 * Schedule the Lumina X feed sync: every 2 hours at :30, 08:30–00:30 Bangkok (9 runs a day;
 * nothing 01:00–08:00). Mild-R x-feed stays hourly at :00. pg_cron uses UTC: 01:30–17:30 UTC.
 * 17:30 UTC (00:30 Bangkok) is also the daily 24 h catch-up run in x-feed-sync.
 *   npx tsx --env-file=.env scripts/setup-lumina-feed-cron.ts
 * Discord sending stays in trial mode until LUMINA_DISCORD_MODE=live is set as a Supabase secret.
 */
import pg from "pg";

const JOB_NAME = "run-lumina-x-incremental";
const SCHEDULE = "30 1-17/2 * * *";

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

  const fnUrl = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/x-feed-sync`;
  const authHeader = `Bearer ${serviceRole}`;

  const sql = `
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

do $$
begin
  perform cron.unschedule('${JOB_NAME}');
exception when others then
  null;
end $$;

select cron.schedule(
  '${JOB_NAME}',
  '${SCHEDULE}',
  $cron$
  select net.http_post(
    url := ${pgClientLiteral(fnUrl)},
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', ${pgClientLiteral(authHeader)}
    ),
    body := '{"action":"lumina-incremental"}'::jsonb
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
      `select jobid, jobname, schedule, active from cron.job where jobname = $1`,
      [JOB_NAME]
    );
    console.log("OK scheduled:");
    for (const row of jobs.rows) {
      console.log(`- ${row.jobname} @ ${row.schedule} (active=${row.active})`);
    }
    console.log("target:", fnUrl);
    console.log("note: 30 1-17/2 * * * (UTC) = 08:30, 10:30 … 22:30, 00:30 Bangkok");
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
