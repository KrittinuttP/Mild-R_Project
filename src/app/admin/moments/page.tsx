import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminMomentsClient } from "@/components/admin/AdminMomentsClient";
import { ADMIN_MOMENTS_LOGIN } from "@/lib/admin-next";
import { loadMomentPhotosAdmin } from "@/lib/moment-photos";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";

export const metadata: Metadata = {
  title: "Admin · Moments upload",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminMomentsPage() {
  // No team session: straight to the password form, then back here.
  if (!(await isSiteAdminUnlocked())) redirect(ADMIN_MOMENTS_LOGIN);

  const { photos, ready } = await loadMomentPhotosAdmin();

  return (
    <AdminShell>
      <AdminMomentsClient photos={photos} ready={ready} />
    </AdminShell>
  );
}
