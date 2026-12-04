import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminLuckyDrawClient } from "@/components/admin/AdminLuckyDrawClient";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import { ADMIN_LUCKY_DRAW_LOGIN } from "@/lib/admin-next";
import { cafeHunt } from "@/lib/cafe-hunt";
import { bangkokInputToIso, isBangkokInput } from "@/lib/lucky-draw";
import { listLuckyDrawEntries, type LuckyDrawAdminEntry } from "@/lib/lucky-draw-store";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Admin · Lucky draw",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** One Bangkok `datetime-local` value from the URL, or "". */
function inputParam(value: string | string[] | undefined): string {
  return isBangkokInput(value) ? value : "";
}

export default async function AdminLuckyDrawPage({ searchParams }: PageProps) {
  if (!(await isSiteAdminUnlocked())) redirect(ADMIN_LUCKY_DRAW_LOGIN);

  // The range and the lock live in the URL, so a reload keeps the same numbered list.
  const params = await searchParams;
  let from = inputParam(params.from);
  let to = inputParam(params.to);
  if (from && to && from > to) [from, to] = ["", ""];
  const lockedAt = inputParam(params.locked);

  let entries: LuckyDrawAdminEntry[] = [];
  let loadError: string | null = null;
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    loadError = "Supabase ไม่พร้อม";
  } else {
    try {
      entries = await listLuckyDrawEntries(cafeHunt.campaign, {
        from: bangkokInputToIso(from),
        to: bangkokInputToIso(to, true),
      });
    } catch (error) {
      console.error("[lucky_draw] page list failed", error);
      loadError = "โหลดรายชื่อไม่สำเร็จ กรุณาโหลดหน้าใหม่";
    }
  }

  return (
    <AdminShell>
      <AdminLuckyDrawClient
        campaign={cafeHunt.campaign}
        title={cafeHunt.title}
        drawAt={cafeHunt.drawAt}
        initialEntries={entries}
        initialFrom={from}
        initialTo={to}
        initialLockedAt={lockedAt}
        loadError={loadError}
      />
    </AdminShell>
  );
}
