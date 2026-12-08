import type { Metadata } from "next";

import { HbdStandaloneBar } from "@/components/hbd/HbdStandaloneBar";
import { HbdUploadClient } from "@/components/hbd/HbdUploadClient";

export const metadata: Metadata = {
  title: "ส่งการ์ดอวยพร | Mild-R HBD 2026",
  description:
    "อัปโหลดการ์ดอวยพรวันเกิด Mild-R · 12 Dec 2026 — จากฮันนี่ถึง mutant สาวของเรา",
};

/** Standalone copy of /hbd/2026/upload for sharing with uploaders (reached from /upload/hbd). */
export default function StandaloneHbdSendPage() {
  return (
    <>
      <HbdStandaloneBar wide />
      <HbdUploadClient standalone />
    </>
  );
}
