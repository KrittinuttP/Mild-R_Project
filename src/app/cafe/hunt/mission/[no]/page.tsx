import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { TYPE } from "@/components/cafe/board/pieces";
import { HuntFrame, WALL_LINK, WALL_NOTE } from "@/components/cafe/hunt/HuntFrame";
import { MissionPoster } from "@/components/cafe/hunt/MissionPoster";
import { MISSION_PRINT_CSS, MissionStaffGate } from "@/components/cafe/hunt/MissionStaffGate";
import { mildRData } from "@/data/vtuber-data";
import { cafeHunt } from "@/lib/cafe-hunt";
import { missionPosters } from "@/lib/cafe-mission-posters";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "QR ภารกิจ · Staff",
  description: "Staff only.",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

type CafeMissionPosterPageProps = {
  params: Promise<{ no: string }>;
};

/** One mission poster (/cafe/hunt/mission/01 …), for a phone or tablet at the counter, or one printed sheet. */
export default async function CafeMissionPosterPage({ params }: CafeMissionPosterPageProps) {
  if (!(await isSiteAdminUnlocked())) return <MissionStaffGate />;

  const { no } = await params;
  const posters = missionPosters();
  const index = posters.findIndex((poster) => poster.no === no);
  const poster = posters[index];
  if (!poster) notFound();

  const previous = posters[index - 1];
  const next = posters[index + 1];

  return (
    <HuntFrame>
      <style>{MISSION_PRINT_CSS}</style>
      {poster.by === "staff" && !poster.qrUrl ? (
        <p role="alert" data-mission-chrome className={cn(WALL_NOTE, "mb-6")}>
          ยังสร้าง QR ไม่ได้ ตรวจว่าตั้ง <code className={TYPE}>NEXT_PUBLIC_SITE_URL</code> และ{" "}
          <code className={TYPE}>CAFE_MISSION_TOKENS</code> ครบแล้ว
        </p>
      ) : null}

      <MissionPoster
        poster={poster}
        evidenceCount={cafeHunt.items.length}
        caseNo={mildRData.cafe.edition?.caseNo}
      />

      <nav
        aria-label="ภารกิจอื่น"
        data-mission-chrome
        className="mt-5 flex items-center justify-between gap-3"
      >
        {previous ? (
          <Link href={`/cafe/hunt/mission/${previous.no}`} className={WALL_LINK}>
            ← Mission {previous.no}
          </Link>
        ) : (
          <span />
        )}
        <Link href="/cafe/hunt/mission" className={WALL_LINK}>
          ทั้งหมด
        </Link>
        {next ? (
          <Link href={`/cafe/hunt/mission/${next.no}`} className={WALL_LINK}>
            Mission {next.no} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </HuntFrame>
  );
}
