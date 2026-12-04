import { NextResponse } from "next/server";

import { cafeHunt } from "@/lib/cafe-hunt";
import {
  LuckyDrawAdminError,
  listLuckyDrawEntries,
  markLuckyDrawWinner,
  setLuckyDrawEntryStatus,
  type LuckyDrawRange,
} from "@/lib/lucky-draw-store";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Only the cafe hunt is drawn from this page for now. */
const CAMPAIGN = cafeHunt.campaign;
const PRIZE_MAX = 80;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function guard() {
  if (!(await isSiteAdminUnlocked())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json({ error: "Supabase ไม่พร้อม" }, { status: 503 });
  }
  return null;
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = (await request.json()) as unknown;
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** An ISO date-time with an offset, or null. Anything else is rejected. */
function parseInstant(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || value.length > 40) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

function parseRange(from: unknown, to: unknown): LuckyDrawRange | null {
  const start = parseInstant(from);
  const end = parseInstant(to);
  if (start === undefined || end === undefined) return null;
  if (start && end && start > end) return null;
  return { from: start, to: end };
}

function fail(error: unknown, label: string) {
  if (error instanceof LuckyDrawAdminError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(`[lucky_draw] ${label} failed`, error);
  return NextResponse.json({ error: "ทำรายการไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
}

/** List entries. Query: ?from=ISO&to=ISO (both optional). */
export async function GET(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const range = parseRange(params.get("from"), params.get("to"));
  if (!range) {
    return NextResponse.json({ error: "ช่วงเวลาไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    const entries = await listLuckyDrawEntries(CAMPAIGN, range);
    return NextResponse.json(
      { campaign: CAMPAIGN, range, entries },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return fail(error, "list");
  }
}

/** Void or restore one entry. Body: { id, status: "void" | "entered" }. */
export async function PATCH(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  const body = await readJson(request);
  const id = typeof body?.id === "string" ? body.id : "";
  const status = body?.status;
  if (!UUID_RE.test(id) || (status !== "void" && status !== "entered")) {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    const entry = await setLuckyDrawEntryStatus(id, CAMPAIGN, status);
    return NextResponse.json({ entry });
  } catch (error) {
    return fail(error, "status");
  }
}

/** Record the winner. Body: { id, prizeLabel, from, to } (from/to = the locked range). */
export async function POST(request: Request) {
  const denied = await guard();
  if (denied) return denied;
  const body = await readJson(request);
  const id = typeof body?.id === "string" ? body.id : "";
  const prizeLabel =
    typeof body?.prizeLabel === "string" ? body.prizeLabel.replace(/\s+/g, " ").trim() : "";
  const range = parseRange(body?.from, body?.to);
  if (!UUID_RE.test(id) || !prizeLabel || prizeLabel.length > PRIZE_MAX || !range) {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    const entry = await markLuckyDrawWinner(id, CAMPAIGN, prizeLabel, range);
    return NextResponse.json({ entry });
  } catch (error) {
    return fail(error, "winner");
  }
}
