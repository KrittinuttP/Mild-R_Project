import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { AdminHome } from "@/components/admin/home/AdminHome";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import { safeAdminNext } from "@/lib/admin-next";
import { loadPendingCounts } from "@/lib/admin-pending";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";

export const metadata: Metadata = {
  title: "Admin · ภาพรวม",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

type AdminPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const { next: rawNext } = await searchParams;
  const next = safeAdminNext(typeof rawNext === "string" ? rawNext : null);

  if (!(await isSiteAdminUnlocked())) {
    return (
      <div className="relative min-h-dvh overflow-x-clip bg-r-bg px-4 py-10 text-r-text sm:px-8 sm:py-14">
        <AdminLoginForm next={next} />
      </div>
    );
  }
  if (next) redirect(next);

  const pending = await loadPendingCounts();
  return (
    <AdminShell initialCounts={{ hbd: pending.hbd.count, fanart: pending.fanart.count }}>
      <AdminHome pending={pending} />
    </AdminShell>
  );
}
