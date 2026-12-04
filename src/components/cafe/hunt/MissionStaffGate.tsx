import Link from "next/link";

import { LABEL } from "@/components/cafe/board/pieces";
import { GOLD_BUTTON, HuntFrame } from "@/components/cafe/hunt/HuntFrame";
import { cn } from "@/lib/utils";

/** Shown instead of the mission QR pages to anyone without the team password. */
export function MissionStaffGate() {
  return (
    <HuntFrame>
      <section className="bg-cafe-cream px-[18px] pt-6 pb-[22px] text-cafe-ink shadow-[0_14px_28px_rgba(0,0,0,0.45)]">
        <p className={cn(LABEL, "text-[10.5px] text-cafe-gold-deep sm:text-[10.5px]")}>Staff only</p>
        <h1 className="mt-1 text-[22px] leading-[1.3] font-bold">หน้านี้สำหรับทีมงาน</h1>
        <p className="mt-2 text-[15px] leading-[1.6] text-cafe-ink-soft">
          ใส่รหัสทีมที่หน้าตั้งค่าคาเฟ่ก่อน แล้วกลับมาเปิดหน้านี้อีกครั้ง
        </p>
        <Link
          href="/cafe/settings"
          className={cn(GOLD_BUTTON, "mt-[18px] min-h-[54px] text-[17px] font-bold focus-visible:outline-cafe-ink")}
        >
          ไปหน้าตั้งค่าคาเฟ่
        </Link>
      </section>
    </HuntFrame>
  );
}

/** Print rules for the poster pages: no site menu, one poster per A4 page. */
export const MISSION_PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }
  html, body, [data-cafe-root] { background: #fff !important; }
  [data-cafe-root] header, [data-cafe-root] footer, [data-cafe-root] nav,
  [data-cafe-root] > button, [data-mission-chrome] { display: none !important; }
  /* The green wall (HuntFrame) and its room for the fixed header. */
  [data-cafe-root] main > div { background: #fff !important; }
  [data-cafe-root] main > div > div { max-width: none !important; padding: 0 !important; }
}`;
