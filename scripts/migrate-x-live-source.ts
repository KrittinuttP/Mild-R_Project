/**
 * World End stand-in schedule: x_live_schedules.source (migration 20261226100000_x_live_schedules_source.sql).
 *
 *   npm run db:migrate:x-live-source            # read only: shows the current state
 *   npm run db:migrate:x-live-source -- --yes   # applies the SQL file, then checks again
 *
 * Adds one column (default 'mildr') and recreates the view; no row is changed or removed.
 * Safe to run again. Prints PASS / FAIL and exits 0 / 1. Never prints values from .env.
 * Undo: revert the code first, then drop the column after recreating the view without it.
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const SQL_FILE = "supabase/migrations/20261226100000_x_live_schedules_source.sql";

async function readState(client: pg.Client) {
  const cols = await client.query<{ table_schema: string }>(
    `select table_schema from information_schema.columns
     where column_name = 'source'
       and (table_schema, table_name) in (('mild_r', 'x_live_schedules'), ('public', 'mild_r_x_live_schedules'))`
  );
  const has = new Set(cols.rows.map((row) => row.table_schema));
  const rows = await client.query<{ n: string }>(`select count(*)::text as n from mild_r.x_live_schedules`);
  return { table: has.has("mild_r"), view: has.has("public"), rows: Number(rows.rows[0].n) };
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL is missing (.env)");
  const client = new pg.Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    const before = await readState(client);
    console.log("before:", JSON.stringify(before));
    if (before.table && before.view) {
      console.log("PASS · already migrated, nothing to do");
      return;
    }
    if (!process.argv.includes("--yes")) {
      console.log(`Not migrated yet. Run again with --yes to apply ${SQL_FILE}`);
      return;
    }
    await client.query("begin");
    try {
      await client.query(fs.readFileSync(path.resolve(SQL_FILE), "utf8"));
      const after = await readState(client);
      console.log("after: ", JSON.stringify(after));
      if (!after.table || !after.view || after.rows < before.rows) {
        throw new Error("the check after the migration does not match");
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
    console.log("PASS · migrated");
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error("FAIL ·", error instanceof Error ? error.message : error);
  process.exit(1);
});
