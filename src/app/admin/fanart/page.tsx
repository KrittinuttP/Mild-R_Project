import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminFanartClient } from "@/components/admin/AdminFanartClient";
import { ADMIN_FANART_LOGIN } from "@/lib/admin-next";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";

export const metadata: Metadata = {
  title: "Admin · Fan art submissions",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminFanartPage() {
  // No team session: straight to the password form, then back here.
  if (!(await isSiteAdminUnlocked())) redirect(ADMIN_FANART_LOGIN);

  return (
    <AdminShell>
      <AdminFanartClient />
    </AdminShell>
  );
}
