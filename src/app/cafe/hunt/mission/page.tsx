import type { Metadata } from "next";
import Link from "next/link";

import { LABEL, TYPE } from "@/components/cafe/board/pieces";
import { HuntFrame, WALL_LINK, WALL_NOTE } from "@/components/cafe/hunt/HuntFrame";
import { MissionPoster } from "@/components/cafe/hunt/MissionPoster";
import { MISSION_PRINT_CSS, MissionStaffGate } from "@/components/cafe/hunt/MissionStaffGate";
import { mildRData } from "@/data/vtuber-data";
import { cafeHunt } from "@/lib/cafe-hunt";
import { cafeMissionTokens } from "@/lib/cafe-hunt-tokens";
import { missionPosters, missionSiteUrl } from "@/lib/cafe-mission-posters";
import { isSiteAdminUnlocked } from "@/lib/site-admin-auth";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "QR ภารกิจ · Staff",
  description: "Staff only.",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

/**
 * Every mission poster on one page, for staff: open one on a phone or tablet,
 * or print them all (one per A4 page). The QR links hold the secret mission
 * codes, so the page needs the team password.
 */
export default async function CafeMissionPostersPage() {
  if (!(await isSiteAdminUnlocked())) return <MissionStaffGate />;

  const base = missionSiteUrl();
  const hasTokens = cafeMissionTokens() !== null;
  const posters = missionPosters();
  const caseNo = mildRData.cafe.edition?.caseNo;

  return (
    <HuntFrame width="wide">
      <style>{MISSION_PRINT_CSS}</style>
      <div data-mission-chrome className="max-w-3xl">
        <p className={LABEL}>Staff · Mission QR</p>
        <h1 className="mt-1.5 text-[28px] leading-[1.25] font-bold text-cafe-cream">
          QR ภารกิจสำหรับพนักงาน
        </h1>
        <p className="mt-2 text-sm leading-[1.7] text-cafe-muted">
          ลูกค้าทำภารกิจเสร็จ ให้สแกน QR ของภารกิจนั้น แล้วยื่นของรางวัล แตะที่ QR เพื่อขยาย
          พิมพ์หน้านี้ได้ทั้งชุด (ภารกิจละ 1 แผ่น A4) ห้ามส่งต่อลิงก์หรือรูป QR
        </p>
      </div>

      {!base ? (
        <p role="alert" data-mission-chrome className={cn(WALL_NOTE, "mt-6 max-w-3xl")}>
          ยังไม่ได้ตั้ง <code className={TYPE}>NEXT_PUBLIC_SITE_URL</code> จึงสร้าง QR ไม่ได้
        </p>
      ) : null}
      {base && !hasTokens ? (
        <p role="alert" data-mission-chrome className={cn(WALL_NOTE, "mt-6 max-w-3xl")}>
          ยังไม่ได้ตั้ง <code className={TYPE}>CAFE_MISSION_TOKENS</code> ให้ครบ{" "}
          {cafeHunt.missions.filter((mission) => mission.by === "staff").length} รหัส
          (รหัสละอย่างน้อย 16 ตัวอักษร ใช้ตัวพิมพ์เล็กกับตัวเลขเท่านั้น ไม่ซ้ำกัน
          และไม่ซ้ำกับรหัสหลักฐาน)
          จึงยังไม่มี QR ภารกิจ และยังลงชื่อลุ้นรางวัลไม่ได้
        </p>
      ) : null}

      <ul className="mt-8 grid gap-x-8 gap-y-10 md:grid-cols-2 print:mt-0 print:block">
        {posters.map((poster) => (
          <li key={poster.id} className="flex flex-col items-center print:break-after-page print:pt-[6mm]">
            <MissionPoster poster={poster} evidenceCount={cafeHunt.items.length} caseNo={caseNo} />
            <Link
              href={`/cafe/hunt/mission/${poster.no}`}
              data-mission-chrome
              className={cn(WALL_LINK, "mt-3")}
            >
              เปิดเฉพาะ Mission {poster.no}
            </Link>
          </li>
        ))}
      </ul>
    </HuntFrame>
  );
}
