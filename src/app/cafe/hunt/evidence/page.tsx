import type { Metadata } from "next";

import { HuntBook } from "@/components/cafe/hunt/HuntBook";
import { HuntFrame } from "@/components/cafe/hunt/HuntFrame";
import { HuntShell } from "@/components/cafe/hunt/HuntShell";
import { mildRData } from "@/data/vtuber-data";
import { cafeHunt } from "@/lib/cafe-hunt";

export const metadata: Metadata = {
  title: `${cafeHunt.title} | ${mildRData.cafe.title}`,
  description:
    "สมุดสะสมหลักฐาน: สแกน QR หลักฐานให้ครบทุกจุดในงาน เพื่อทำภารกิจไขปริศนาประจำคดี",
};

/** Stamp book of the evidence mission. Progress lives in the visitor's browser, so this page is the same for everyone. */
export default function CafeHuntEvidencePage() {
  const cafe = mildRData.cafe;
  const caseNo = cafe.edition?.caseNo;

  return (
    <HuntFrame>
      <HuntShell
        title={cafeHunt.title}
        cafeTitle={cafe.title}
        caseNo={caseNo}
        count={cafeHunt.items.length}
      >
        <HuntBook
          items={cafeHunt.items}
          missions={cafeHunt.missions}
          caseNo={caseNo}
        />
      </HuntShell>
    </HuntFrame>
  );
}
