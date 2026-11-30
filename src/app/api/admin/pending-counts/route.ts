import { NextResponse } from "next/server";

import { loadPendingCounts } from "@/lib/admin-pending";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";

export const runtime = "nodejs";

/** Menu badges: how many HBD cards / fan art pictures wait for review. */
export async function GET() {
  if (!(await isSiteAdminUnlocked())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const counts = await loadPendingCounts();
  return NextResponse.json(counts, { headers: { "Cache-Control": "no-store" } });
}
