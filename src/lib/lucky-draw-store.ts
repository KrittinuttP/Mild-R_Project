import { createAdminClient } from "@/lib/supabase/admin";
import type { LuckyDrawCampaign, LuckyDrawContact } from "@/lib/lucky-draw";

/** Server-only: writes with the service role. Never import from the browser. */

export type CreateLuckyDrawEntryInput = LuckyDrawContact & {
  campaign: LuckyDrawCampaign;
  sourceRef?: string | null;
  meta?: Record<string, unknown>;
};

/** `already` = this account entered this campaign before; no new row. */
export type LuckyDrawEntryOutcome = "entered" | "already";

/** Postgres unique_violation — raised by lucky_draw_entries_one_per_contact. */
const UNIQUE_VIOLATION = "23505";

export async function createLuckyDrawEntry(
  input: CreateLuckyDrawEntryInput
): Promise<LuckyDrawEntryOutcome> {
  const supabase = createAdminClient();
  const { error } = await supabase.from("mild_r_lucky_draw_entries").insert({
    campaign: input.campaign,
    contact_name: input.contactName,
    contact_channel: input.contactChannel,
    contact_handle: input.contactHandle,
    source_ref: input.sourceRef ?? null,
    meta: input.meta ?? {},
  });

  if (!error) return "entered";
  if (error.code === UNIQUE_VIOLATION) return "already";
  throw new Error(error.message);
}

/* ---------- Admin (/admin/lucky-draw) ---------- */

export type LuckyDrawStatus = "entered" | "void" | "won";

/** One row as the admin page sees it. The handle is masked unless the row won. */
export type LuckyDrawAdminEntry = {
  id: string;
  contactName: string;
  contactChannel: "x" | "discord";
  contactHandle: string;
  handleMasked: boolean;
  status: LuckyDrawStatus;
  prizeLabel: string | null;
  drawnAt: string | null;
  createdAt: string;
};

export type LuckyDrawRange = { from: string | null; to: string | null };

/** Rows a single page load can return; far above what one cafe weekend brings. */
const LIST_LIMIT = 3000;

/** "minnie_na" → "mi•••na". Short handles keep only the first letter. */
export function maskContactHandle(handle: string): string {
  if (handle.length <= 4) return `${handle.slice(0, 1)}•••`;
  return `${handle.slice(0, 2)}•••${handle.slice(-2)}`;
}

type EntryRow = {
  id: string;
  contact_name: string;
  contact_channel: "x" | "discord";
  contact_handle: string;
  status: LuckyDrawStatus;
  prize_label: string | null;
  drawn_at: string | null;
  created_at: string;
};

const ENTRY_COLUMNS =
  "id, contact_name, contact_channel, contact_handle, status, prize_label, drawn_at, created_at";

function toAdminEntry(row: EntryRow): LuckyDrawAdminEntry {
  const showFull = row.status === "won";
  return {
    id: row.id,
    contactName: row.contact_name,
    contactChannel: row.contact_channel,
    contactHandle: showFull ? row.contact_handle : maskContactHandle(row.contact_handle),
    handleMasked: !showFull,
    status: row.status,
    prizeLabel: row.prize_label,
    drawnAt: row.drawn_at,
    createdAt: row.created_at,
  };
}

/**
 * Entries of one campaign inside [from, to] (either side may be open),
 * oldest first. The order is fixed (created_at, then id), so the draw
 * numbers stay the same on every load while nobody is voided.
 */
export async function listLuckyDrawEntries(
  campaign: LuckyDrawCampaign,
  range: LuckyDrawRange
): Promise<LuckyDrawAdminEntry[]> {
  const supabase = createAdminClient();
  let query = supabase
    .from("mild_r_lucky_draw_entries")
    .select(ENTRY_COLUMNS)
    .eq("campaign", campaign);
  if (range.from) query = query.gte("created_at", range.from);
  if (range.to) query = query.lte("created_at", range.to);
  const { data, error } = await query
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(LIST_LIMIT);
  if (error) throw new Error(error.message);
  return ((data ?? []) as EntryRow[]).map(toAdminEntry);
}

export class LuckyDrawAdminError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function readEntry(id: string, campaign: LuckyDrawCampaign): Promise<EntryRow> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("mild_r_lucky_draw_entries")
    .select(ENTRY_COLUMNS)
    .eq("id", id)
    .eq("campaign", campaign)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new LuckyDrawAdminError("ไม่พบรายชื่อนี้", 404);
  return data as EntryRow;
}

/**
 * entered ↔ void, and won → void (the winner did not reply; the past draw
 * time stays on the row as history). A winner is never restored by this.
 */
export async function setLuckyDrawEntryStatus(
  id: string,
  campaign: LuckyDrawCampaign,
  status: "entered" | "void"
): Promise<LuckyDrawAdminEntry> {
  const row = await readEntry(id, campaign);
  if (status === "entered" && row.status !== "void") {
    throw new LuckyDrawAdminError("คืนสิทธิ์ได้เฉพาะรายชื่อที่ void ไว้", 409);
  }
  if (status === "void" && row.status === "void") return toAdminEntry(row);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("mild_r_lucky_draw_entries")
    .update({ status })
    .eq("id", id)
    .eq("status", row.status)
    .select(ENTRY_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new LuckyDrawAdminError("รายชื่อนี้ถูกเปลี่ยนไปแล้ว กรุณาโหลดใหม่", 409);
  return toAdminEntry(data as EntryRow);
}

/**
 * Record the wheel's result. Refuses when the campaign already has a winner,
 * when the row is not `entered`, or when it lies outside the locked range
 * (so the number typed matches the list that went into the wheel).
 */
export async function markLuckyDrawWinner(
  id: string,
  campaign: LuckyDrawCampaign,
  prizeLabel: string,
  range: LuckyDrawRange
): Promise<LuckyDrawAdminEntry> {
  const row = await readEntry(id, campaign);
  if (row.status !== "entered") {
    throw new LuckyDrawAdminError("รายชื่อนี้ไม่มีสิทธิ์สุ่ม", 409);
  }
  const created = new Date(row.created_at).getTime();
  if (
    (range.from && created < new Date(range.from).getTime()) ||
    (range.to && created > new Date(range.to).getTime())
  ) {
    throw new LuckyDrawAdminError("รายชื่อนี้อยู่นอกช่วงเวลาที่ล็อกไว้", 409);
  }

  const supabase = createAdminClient();
  const { count, error: countError } = await supabase
    .from("mild_r_lucky_draw_entries")
    .select("id", { count: "exact", head: true })
    .eq("campaign", campaign)
    .eq("status", "won");
  if (countError) throw new Error(countError.message);
  if ((count ?? 0) > 0) {
    throw new LuckyDrawAdminError("มีผู้ชนะแล้ว ถ้าจะเปลี่ยน ให้ void ผู้ชนะเดิมก่อน", 409);
  }

  const { data, error } = await supabase
    .from("mild_r_lucky_draw_entries")
    .update({ status: "won", prize_label: prizeLabel, drawn_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "entered")
    .select(ENTRY_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new LuckyDrawAdminError("รายชื่อนี้ถูกเปลี่ยนไปแล้ว กรุณาโหลดใหม่", 409);
  return toAdminEntry(data as EntryRow);
}
