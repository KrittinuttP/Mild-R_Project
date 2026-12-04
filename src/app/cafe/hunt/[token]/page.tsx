import type { Metadata } from "next";

import { HuntBook } from "@/components/cafe/hunt/HuntBook";
import { HuntCase } from "@/components/cafe/hunt/HuntCase";
import { HuntFrame } from "@/components/cafe/hunt/HuntFrame";
import { HuntShell } from "@/components/cafe/hunt/HuntShell";
import { mildRData } from "@/data/vtuber-data";
import { CAFE_CASE_TITLE, cafeHunt } from "@/lib/cafe-hunt";
import { resolveCafeHuntToken } from "@/lib/cafe-hunt-tokens";

export const metadata: Metadata = {
  title: `${CAFE_CASE_TITLE} | ${mildRData.cafe.title}`,
  // Each URL holds a secret code: keep these pages out of search engines.
  robots: { index: false, follow: false },
};

type CafeHuntTokenPageProps = {
  params: Promise<{ token: string }>;
};

/**
 * Where a phone camera app lands after scanning a QR. The code is checked
 * here on the server. An evidence code opens the stamp book, which stamps the
 * piece and moves the address to /cafe/hunt/evidence. A staff-mission code
 * (and a wrong code) opens the case file, which marks the mission (or shows
 * "QR นี้ใช้ไม่ได้") and moves the address back to /cafe/hunt.
 */
export default async function CafeHuntTokenPage({
  params,
}: CafeHuntTokenPageProps) {
  const { token } = await params;
  const target = token.length <= 200 ? resolveCafeHuntToken(token) : null;

  const cafe = mildRData.cafe;
  const caseNo = cafe.edition?.caseNo;

  if (target?.kind === "evidence" && cafeHunt.items[target.index]) {
    return (
      <HuntFrame>
        <HuntShell
          title={cafeHunt.title}
          cafeTitle={cafe.title}
          caseNo={caseNo}
          count={cafeHunt.items.length}
        >
          <HuntBook
            arrival={{ kind: "found", index: target.index, token }}
            items={cafeHunt.items}
            missions={cafeHunt.missions}
            caseNo={caseNo}
          />
        </HuntShell>
      </HuntFrame>
    );
  }

  return (
    <HuntFrame>
      <HuntShell
        title={CAFE_CASE_TITLE}
        cafeTitle={cafe.title}
        caseNo={caseNo}
        count={cafeHunt.missions.length}
      >
        <HuntCase
          arrival={
            target?.kind === "mission"
              ? { kind: "mission", missionId: target.missionId, token }
              : { kind: "invalid" }
          }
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
