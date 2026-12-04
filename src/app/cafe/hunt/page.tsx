import type { Metadata } from "next";

import { HuntCase } from "@/components/cafe/hunt/HuntCase";
import { HuntFrame } from "@/components/cafe/hunt/HuntFrame";
import { HuntShell } from "@/components/cafe/hunt/HuntShell";
import { mildRData } from "@/data/vtuber-data";
import { CAFE_CASE_TITLE, cafeHunt } from "@/lib/cafe-hunt";

export const metadata: Metadata = {
  title: `${CAFE_CASE_TITLE} | ${mildRData.cafe.title}`,
  description: `แฟ้มภารกิจ: ทำภารกิจให้ครบ ${cafeHunt.missions.length} ภารกิจในงาน แล้วลงชื่อลุ้นรับรางวัล`,
};

/** Case file. Progress lives in the visitor's browser, so this page is the same for everyone. */
export default function CafeHuntPage() {
  const cafe = mildRData.cafe;
  const caseNo = cafe.edition?.caseNo;

  return (
    <HuntFrame>
      <HuntShell
        title={CAFE_CASE_TITLE}
        cafeTitle={cafe.title}
        caseNo={caseNo}
        count={cafeHunt.missions.length}
      >
        <HuntCase
          huntTitle={cafeHunt.title}
          cafeTitle={cafe.title}
          drawAt={cafeHunt.drawAt}
          prize={cafeHunt.prize}
          items={cafeHunt.items}
          missions={cafeHunt.missions}
          caseNo={caseNo}
        />
      </HuntShell>
    </HuntFrame>
  );
}
