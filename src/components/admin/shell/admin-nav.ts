import {
  Brush,
  Cake,
  ChartLine,
  Coins,
  Eye,
  Gift,
  House,
  QrCode,
  Radio,
  Settings2,
  Upload,
  X as XIcon,
  type LucideIcon,
} from "lucide-react";

export type PendingKey = "hbd" | "fanart";

export type AdminNavItem = {
  href: string;
  label: string;
  /** Second line in the phone menu. */
  description: string;
  icon: LucideIcon;
  /** Shows the review queue's count as a badge. */
  badge?: PendingKey;
  /** Opens in a new tab (full cafe preview). */
  newTab?: boolean;
};

export type AdminNavGroup = {
  key: string;
  label?: string;
  /** Cafe tools keep the cafe's own look: the group is marked so it is clearly not the main site. */
  cafe?: boolean;
  items: AdminNavItem[];
};

export const ADMIN_HOME = "/admin";

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    key: "home",
    items: [{ href: ADMIN_HOME, label: "หน้าแรก", description: "งานรอตรวจและสถานะระบบ", icon: House }],
  },
  {
    key: "review",
    label: "รอตรวจ",
    items: [
      { href: "/admin/hbd", label: "คำอวยพร HBD", description: "การ์ดที่ส่งจาก /hbd/2026/upload", icon: Cake, badge: "hbd" },
      { href: "/admin/fanart", label: "แฟนอาร์ต", description: "รูปที่ส่งจาก /fanart/upload", icon: Brush, badge: "fanart" },
    ],
  },
  {
    key: "moments",
    label: "Moments",
    items: [
      { href: "/admin/moments", label: "อัปโหลดรูป", description: "เพิ่มรูปเข้าแกลเลอรี Moments", icon: Upload },
      { href: "/admin/x-gallery", label: "รูปจาก X", description: "ซ่อนหรือแสดงรูปจากโพสต์ X", icon: XIcon },
    ],
  },
  {
    key: "system",
    label: "ไลฟ์และระบบ",
    items: [
      { href: "/live/ops/trends", label: "สถิติสตรีม", description: "ยอดวิว Solo / Collab / Member", icon: ChartLine },
      { href: "/live/ops", label: "Sync YouTube", description: "สถานะการดึงข้อมูลและ log", icon: Radio },
      { href: "/admin/x-credits", label: "เครดิต X", description: "ยอดคงเหลือ ตัวจำลอง ลิงก์เติม", icon: Coins },
    ],
  },
  {
    key: "cafe",
    label: "คาเฟ่ · Sherlock Sweetie",
    cafe: true,
    items: [
      { href: "/admin/lucky-draw", label: "สุ่มรางวัล", description: "รายชื่อสมุดสะสมหลักฐาน · วงล้อ", icon: Gift },
      { href: "/cafe/hunt/mission", label: "QR ภารกิจ", description: "ใบ QR ให้ลูกค้าสแกนรับตรา (ห้ามแชร์)", icon: QrCode, newTab: true },
      { href: "/cafe/settings", label: "ตั้งค่าคาเฟ่", description: "เปิด/ปิด section บนหน้า /cafe (ธีมคาเฟ่)", icon: Settings2 },
      { href: "/cafe/secret", label: "พรีวิวคาเฟ่เต็ม", description: "เปิดแท็บใหม่ ดูคาเฟ่แบบเปิดทุกส่วน", icon: Eye, newTab: true },
    ],
  },
];

export const ADMIN_NAV_ITEMS = ADMIN_NAV.flatMap((group) => group.items);

/** The menu item for this path: the longest href it starts with ("/live/ops/trends" beats "/live/ops"). */
export function activeAdminHref(pathname: string): string | null {
  let best: string | null = null;
  for (const { href } of ADMIN_NAV_ITEMS) {
    const hit = href === ADMIN_HOME ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
    if (hit && (!best || href.length > best.length)) best = href;
  }
  return best;
}
