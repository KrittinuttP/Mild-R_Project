/**
 * Schedule the Lumina X feed sync: every 30 minutes at :15 and :45, all day (Mild-R x-feed runs at
 * :00 / :30). The site updates at night too; Discord fan rooms stay quiet 01:00–08:00 Bangkok
 * (see _shared/x-post-discord.ts). 17:15 UTC (00:15 Bangkok) is the daily 24 h catch-up run.
 *   npx tsx --env-file=.env scripts/setup-lumina-feed-cron.ts
 * Discord sending stays in trial mode until LUMINA_DISCORD_MODE=live is set as a Supabase secret.
 */
import pg from "pg";

const JOB_NAME = "run-lumina-x-incremental";
const SCHEDULE = "15,45 * * * *";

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
