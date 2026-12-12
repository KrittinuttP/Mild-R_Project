import type { Metadata } from "next";

import { HbdScroll } from "@/components/hbd/HbdScroll";
import { ShortFooter } from "@/components/layout/ShortFooter";
import { MediaProtection } from "@/components/media/MediaProtection";
import { mildRData } from "@/data/vtuber-data";
import { loadApprovedHbdWishes } from "@/lib/hbd-submissions-store";

export const metadata: Metadata = {
  title: "คำอวยพรวันเกิด | Mild-R HBD 2026",
  description:
    "คำอวยพรวันเกิด Mild-R จากฮันนี่ — สุขสันต์วันเกิดในโอกาส 12 Dec 2026",
};

/** Always fetch approved wishes fresh — avoid stale ISR after admin approve */
export const dynamic = "force-dynamic";

/**
 * Standalone reading page (hbd2026. domain shows it at `/`): the same cards as
 * /hbd/2026, without the site menu, back link or send links, and only the credit footer.
 */
export default async function Hbd2026WishesPage() {
  const approved = await loadApprovedHbdWishes();
  const hbd = {
    ...mildRData.hbd,
    wishes: approved,
  };

  return (
    <>
      <MediaProtection />
      <main className="flex-1 bg-[#140a0d]">
        <HbdScroll data={mildRData} hbd={hbd} standalone />
      </main>
      <ShortFooter />
    </>
  );
}
