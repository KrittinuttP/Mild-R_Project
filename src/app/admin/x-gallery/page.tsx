import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminXGalleryClient } from "@/components/admin/AdminXGalleryClient";
import { ADMIN_X_GALLERY_LOGIN } from "@/lib/admin-next";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";
import { loadXGalleryAdmin } from "@/lib/x-gallery";

export const metadata: Metadata = {
  title: "Admin · Moments from X",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminXGalleryPage() {
  // No team session: straight to the password form, then back here.
  if (!(await isSiteAdminUnlocked())) redirect(ADMIN_X_GALLERY_LOGIN);

  const { posts, hideSupported } = await loadXGalleryAdmin();

  return (
    <AdminShell>
      <AdminXGalleryClient posts={posts} hideSupported={hideSupported} />
    </AdminShell>
  );
}
