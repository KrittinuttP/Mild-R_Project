import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminHbdClient } from "@/components/admin/AdminHbdClient";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import { adminLoginUrl } from "@/lib/admin-next";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";

export const metadata: Metadata = {
  title: "Admin · HBD submissions",
  robots: { index: false, follow: false, nocache: true },
};

type AdminHbdPageProps = {
  searchParams: Promise<{ focus?: string | string[] }>;
};

export default async function AdminHbdPage({ searchParams }: AdminHbdPageProps) {
  if (!(await isSiteAdminUnlocked())) {
    // Keep the Discord `?focus=<id>` through the password form.
    const { focus } = await searchParams;
    const id = typeof focus === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(focus) ? focus : null;
    redirect(adminLoginUrl(id ? `/admin/hbd?focus=${id}` : "/admin/hbd"));
  }

  return (
    <AdminShell>
      <AdminHbdClient />
    </AdminShell>
  );
}
