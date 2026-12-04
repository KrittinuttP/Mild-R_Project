import { isCafeMission } from "@/lib/cafe-board";
import type { CafePage } from "@/types/vtuber";

export const CAFE_SECTION_KEYS = [
  "mainSiteLink",
  "heroCutout",
  "kvSpoil",
  "kvMotion",
  "dispatch",
  "notices",
  "daySchedule",
  "operations",
  "signatureMenu",
  "preorder",
  "venueMenu",
  "goods",
  "caseFile",
  "tapes",
  "closing",
] as const;

export type CafeSectionKey = (typeof CAFE_SECTION_KEYS)[number];

/**
 * Content blocks on `/cafe` (excludes chrome / nav toggles). `kvSpoil` and
 * `kvMotion` are not blocks of their own: they are steps of the Key Visual mode.
 */
export const CAFE_CONTENT_SECTION_KEYS = CAFE_SECTION_KEYS.filter(
  (key) => key !== "mainSiteLink" && key !== "kvSpoil" && key !== "kvMotion"
) as Exclude<CafeSectionKey, "mainSiteLink" | "kvSpoil" | "kvMotion">[];

export type CafeContentSectionKey = (typeof CAFE_CONTENT_SECTION_KEYS)[number];

/**
 * How /cafe/settings lists the switches: one group per part of the /cafe page,
 * in page order and named like the header nav, so staff can tell which switch
 * runs which part. `href` opens that part of the public page (what visitors
 * see); `sub` rows depend on the row above them. Every content key must sit in
 * exactly one group (the settings page lists any key left out at the end).
 */
export type CafeSettingsGroup = {
  title: string;
  note?: string;
  href?: string;
  rows: { key: CafeContentSectionKey; sub?: boolean }[];
};

export const CAFE_SETTINGS_GROUPS: CafeSettingsGroup[] = [
  {
    title: "Overview",
    note: "หัวหน้า: KV ชื่องาน วันเวลา สถานที่",
    href: "/cafe#overview",
    rows: [{ key: "heroCutout" }, { key: "dispatch" }],
  },
  {
    title: "Menu",
    note: "เสบียงนักสืบ 2 เมนู",
    href: "/cafe#menu",
    rows: [{ key: "signatureMenu" }, { key: "preorder", sub: true }],
  },
  {
    title: "Activities",
    note: "ไทม์ไลน์ของวันและภารกิจ 01–04",
    href: "/cafe#activities",
    rows: [{ key: "daySchedule" }, { key: "operations" }],
  },
  { title: "Clue Dossier", href: "/cafe#goods", rows: [{ key: "goods" }] },
  { title: "Venue Menu", href: "/cafe#venue-menu", rows: [{ key: "venueMenu" }] },
  {
    title: "News & Videos",
    note: "เลือกโพสต์และคลิปที่จะแสดงได้ที่ Feeds ด้านล่าง",
    href: "/cafe#notices",
    rows: [{ key: "notices" }, { key: "tapes" }],
  },
  { title: "ท้ายหน้า", rows: [{ key: "closing" }] },
  { title: "หน้าอื่น", href: "/cafe/event", rows: [{ key: "caseFile" }] },
];


/**
 * Key Visual on the cafe board, from most to least hidden:
 * `hidden` blacked-out silhouette · `spoil` partly revealed · `full` the KV ·
 * `motion` the Live2D KV (half body), with the full KV as its poster.
 * Stored as switches (`heroCutout`, `kvSpoil`, `kvMotion`) so the settings
 * table keeps one boolean per row; `heroCutout` on always means the full KV,
 * and `kvMotion` only counts while it is on.
 */
export const KV_MODES = ["hidden", "spoil", "full", "motion"] as const;
export type KvMode = (typeof KV_MODES)[number];

export const KV_MODE_META: Record<KvMode, { label: string; labelLocal: string }> = {
  hidden: { label: "Top Secret", labelLocal: "ถมดำ" },
  spoil: { label: "Spoil", labelLocal: "สปอย" },
  full: { label: "Declassified", labelLocal: "KV เต็ม" },
  motion: { label: "Live2D", labelLocal: "KV ขยับได้" },
};

export function kvModeOf(visibility: CafeSectionVisibilityMap): KvMode {
  if (visibility.heroCutout) return visibility.kvMotion ? "motion" : "full";
  return visibility.kvSpoil ? "spoil" : "hidden";
}

/** The switches to save for a Key Visual mode. */
export function kvModeSwitches(
  mode: KvMode
): Pick<CafeSectionVisibilityMap, "heroCutout" | "kvSpoil" | "kvMotion"> {
  return {
    heroCutout: mode === "full" || mode === "motion",
    kvSpoil: mode === "spoil",
    kvMotion: mode === "motion",
  };
}

export type CafeSectionVisibilityMap = Record<CafeSectionKey, boolean>;

/**
 * Content sections that, while off, go into the "Sealed Files" stack on /cafe
 * (one stack instead of a sealed box in each place). Header links follow.
 */
export const CAFE_SEALABLE_KEYS = [
  "signatureMenu",
  "venueMenu",
  "daySchedule",
  "operations",
  "goods",
] as const satisfies readonly CafeSectionKey[];

export function cafeHasSealedFiles(visibility: CafeSectionVisibilityMap) {
  return CAFE_SEALABLE_KEYS.some((key) => !visibility[key]);
}

/** Menu links of /cafe hidden while their section is sealed. */
export function cafeSealedNav(visibility: CafeSectionVisibilityMap) {
  return {
    menu: !visibility.signatureMenu,
    venue: !visibility.venueMenu,
    activities: !visibility.daySchedule && !visibility.operations,
    /** The missions are sealed: no way in to the mission file from the header. */
    missions: !visibility.operations,
    goods: !visibility.goods,
    story: !visibility.caseFile,
    any: cafeHasSealedFiles(visibility),
  };
}

export const CAFE_SECTION_META: Record<
  CafeSectionKey,
  { label: string; labelLocal: string }
> = {
  mainSiteLink: {
    label: "Main Site Link",
    labelLocal: "ปุ่มกลับเว็บหลัก · เว็บหลัก →",
  },
  heroCutout: {
    label: "Key Visual",
    labelLocal: "รูป KV คาเฟ่ · ถมดำ / สปอย / KV เต็ม / ขยับได้",
  },
  kvSpoil: {
    label: "Key Visual · Spoil",
    labelLocal: "โหมดสปอยของรูป KV (ใช้เมื่อ KV เต็มยังปิดอยู่)",
  },
  kvMotion: {
    label: "Key Visual · Live2D",
    labelLocal: "โหมด KV ขยับได้ (ครึ่งตัว · ใช้เมื่อ KV เต็มเปิดอยู่)",
  },
  dispatch: {
    label: "Crime Scene Details",
    labelLocal: "สถานที่และเวลาของงาน",
  },
  notices: {
    label: "Notice Board",
    labelLocal: "ประกาศจาก X @Mild_Honeycomb · ไม่มีโพสต์ที่แสดง = ซ่อนเอง",
  },
  daySchedule: {
    label: "Case Incident Log",
    labelLocal: "ไทม์ไลน์ 09:00 → 17:00 และกล่องภารกิจบนเส้น",
  },
  operations: {
    label: "Operations Briefing",
    labelLocal: "การ์ดรายละเอียดภารกิจ 01–04 · ปิดแล้วกล่องภารกิจในไทม์ไลน์จะกดไม่ได้",
  },
  signatureMenu: {
    label: "Investigator's Provisions",
    labelLocal: "เสบียงนักสืบ: คุกกี้ Mild & Honey และชีสพาย Sherlock Berry",
  },
  preorder: {
    label: "Pre-order",
    labelLocal: "ตั๋วจองและปุ่มจอง · ต้องเปิดเสบียงด้วย · ขึ้นเฉพาะช่วงจองที่ตั้งไว้ใน cafe.json",
  },
  venueMenu: {
    label: "Venue Menu",
    labelLocal: "แถบเมนูร้าน (เครื่องดื่ม · อาหาร) กดดูรูปเต็ม",
  },
  goods: {
    label: "The Clue Dossier",
    labelLocal: "ของที่ได้จากภารกิจ",
  },
  caseFile: {
    label: "Case File",
    labelLocal: "แฟ้มคดี · เว็บตูน /cafe/event (ปิด = เข้าหน้านั้นไม่ได้)",
  },
  tapes: {
    label: "Case Tapes",
    labelLocal: "คลิปจาก YouTube ของคาเฟ่ · ไม่มีคลิปที่แสดง = ซ่อนเอง",
  },
  closing: {
    label: "See You at the Scene",
    labelLocal: "ข้อความชวนมาคาเฟ่ท้ายหน้า",
  },
};

export function defaultCafeVisibility(): CafeSectionVisibilityMap {
  return {
    mainSiteLink: true,
    heroCutout: true,
    // No saved row yet: the Key Visual falls back to spoil, not the silhouette.
    kvSpoil: true,
    // The Live2D KV is opt-in: no saved row keeps the still KV.
    kvMotion: false,
    dispatch: true,
    daySchedule: true,
    operations: true,
    signatureMenu: true,
    preorder: true,
    venueMenu: true,
    goods: true,
    caseFile: true,
    notices: true,
    tapes: true,
    closing: true,
  };
}

/** Same length as the real text, so the black bar drawn over it keeps a natural width. */
function filler(text: string) {
  return text.replace(/\S/g, "x");
}

function fill(text?: string) {
  return text ? filler(text) : text;
}

/**
 * The booking tape, ticket and buttons show only from `startsAt` until
 * `endsAt` (16 Nov 2026 12:00 – 30 Nov 2026 23:59, Bangkok). Before the
 * start the server drops the preorder entirely, so nothing about it reaches
 * the page source. A missing date leaves that side open.
 */
export function preorderIsListed(
  preorder: CafePage["preorder"],
  now = Date.now()
): boolean {
  if (!preorder) return false;
  const starts = preorder.startsAt ? Date.parse(preorder.startsAt) : Number.NaN;
  if (Number.isFinite(starts) && now < starts) return false;
  const ends = preorder.endsAt ? Date.parse(preorder.endsAt) : Number.NaN;
  return !Number.isFinite(ends) || now < ends;
}

const BANGKOK_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Bangkok calendar day as a whole-day number, so day differences ignore the clock time. */
function bangkokDayNumber(ms: number) {
  const [year, month, day] = BANGKOK_DAY.format(ms).split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/**
 * Calendar days of booking left after today, Bangkok time: 0 on the closing
 * day. `null` when there is no valid end date or booking is not open.
 */
export function preorderDaysLeft(
  preorder: CafePage["preorder"],
  now: number
): number | null {
  if (!preorder?.endsAt || !preorderIsListed(preorder, now)) return null;
  const ends = Date.parse(preorder.endsAt);
  if (!Number.isFinite(ends)) return null;
  return Math.max(0, bangkokDayNumber(ends) - bangkokDayNumber(now));
}

/**
 * Hidden sections keep their layout but lose their content: text becomes
 * filler, photos, links and dates are dropped, and ids are renumbered.
 * Section headings stay real.
 */
function redactSections(
  cafe: CafePage,
  visibility: CafeSectionVisibilityMap
): CafePage {
  const out = { ...cafe };

  if (!visibility.dispatch) {
    const { schedule, location } = cafe.dispatch;
    out.dispatch = {
      ...cafe.dispatch,
      schedule: { label: filler(schedule.label), detail: fill(schedule.detail) },
      location: { label: filler(location.label), detail: fill(location.detail) },
    };
  }

  if (!visibility.daySchedule && cafe.daySchedule) {
    out.daySchedule = {
      ...cafe.daySchedule,
      dateLabel: fill(cafe.daySchedule.dateLabel),
      items: cafe.daySchedule.items.map((item) => ({
        time: fill(item.time),
        label: fill(item.label),
        title: fill(item.title),
        titleLocal: fill(item.titleLocal),
        detail: fill(item.detail),
      })),
    };
  }

  // With the missions sealed there is no mission card to jump to, so the timeline boxes stop linking.
  if (!visibility.operations && out.daySchedule) {
    out.daySchedule = {
      ...out.daySchedule,
      items: out.daySchedule.items.map((item) => ({ ...item, href: undefined, link: undefined })),
    };
  }

  if (!visibility.operations && cafe.operations) {
    out.operations = {
      ...cafe.operations,
      caseEntry: undefined,
      intro: fill(cafe.operations.intro),
      groups: cafe.operations.groups.map((group) => ({
        ...group,
        detail: fill(group.detail),
        finale: undefined,
        rules: undefined,
        items: group.items.map((item, index) => ({
          id: `${group.id}-${index + 1}`,
          kind: isCafeMission(item) ? "mission" : (item.kind ?? "teaser"),
          name: filler(item.name),
          nameLocal: fill(item.nameLocal),
          detail: fill(item.detail),
        })),
      })),
    };
  }

  if (!visibility.signatureMenu) {
    out.signatureMenu = {
      ...cafe.signatureMenu,
      missionNote: undefined,
      missionLink: undefined,
      items: cafe.signatureMenu.items.map((item, index) => ({
        id: `menu-${index + 1}`,
        name: filler(item.name),
        nameLocal: fill(item.nameLocal),
        description: fill(item.description),
        priceLabel: fill(item.priceLabel),
      })),
    };
    if (cafe.promoSets) {
      out.promoSets = {
        ...cafe.promoSets,
        note: fill(cafe.promoSets.note),
        items: cafe.promoSets.items.map((item, index) => ({
          id: `set-${index + 1}`,
          name: filler(item.name),
          priceLabel: fill(item.priceLabel),
          menu: item.menu?.map(filler),
          // No image and no link into the dossier: only the shape of the list.
          gifts: item.gifts?.map((gift) => ({ name: filler(gift.name), qty: gift.qty })),
          giveaways: item.giveaways?.map(filler),
          highlight: item.highlight,
        })),
      };
    }
  }

  // The line under the menu names mission 01, so it waits for the missions too.
  if (!visibility.operations && out.signatureMenu.missionNote) {
    out.signatureMenu = { ...out.signatureMenu, missionNote: undefined, missionLink: undefined };
  }

  // Giveaways have their own reveal day: the goods toggle covers the
  // dossier and the gift lists on the set cards together.
  if (visibility.signatureMenu && !visibility.goods && out.promoSets) {
    out.promoSets = {
      ...out.promoSets,
      items: out.promoSets.items.map((item) => ({
        ...item,
        gifts: item.gifts?.map((gift) => ({ name: filler(gift.name) })),
        giveaways: item.giveaways?.map(filler),
      })),
    };
  }

  const offerPreorder =
    visibility.signatureMenu &&
    visibility.preorder &&
    preorderIsListed(cafe.preorder);
  if (!offerPreorder) {
    out.preorder = undefined;
    // The pre-order card in the activities would announce the booking early.
    if (out.operations) {
      out.operations = {
        ...out.operations,
        groups: out.operations.groups
          .map((group) => ({
            ...group,
            items: group.items.filter((item) => item.kind !== "preorder"),
          }))
          .filter((group) => group.items.length > 0),
      };
    }
  }

  if (!visibility.venueMenu && cafe.venueMenu) {
    out.venueMenu = {
      ...cafe.venueMenu,
      note: fill(cafe.venueMenu.note),
      items: cafe.venueMenu.items.map((item, index) => ({
        id: `venue-${index + 1}`,
        image: "",
        caption: fill(item.caption),
        captionLocal: fill(item.captionLocal),
        group: fill(item.group),
      })),
    };
  }

  if (!visibility.goods && cafe.goods) {
    out.goods = {
      ...cafe.goods,
      items: cafe.goods.items.map((item, index) => ({
        id: `goods-${index + 1}`,
        kind: item.kind,
        name: filler(item.name),
        nameLocal: fill(item.nameLocal),
        description: fill(item.description),
      })),
    };
  }

  // The disclaimer stays real: the footer prints it on every cafe page.
  if (!visibility.closing) {
    out.closing = { ...cafe.closing, body: [] };
  }

  return out;
}

/**
 * The cafe data as the browser may see it. Hidden content is replaced on the
 * server — the KV by its spoil or blacked-out copy, hidden sections by
 * filler — so nothing classified is ever sent.
 */
export function cafeForVisibility(
  cafe: CafePage,
  visibility: CafeSectionVisibilityMap
): CafePage {
  const {
    heroCutoutSilhouette,
    heroCutoutSpoil,
    heroCutoutSpoilPin,
    heroHalf,
    heroHalfPin,
    heroMotion,
    ...listed
  } = cafe;
  // Goods for sale are not announced yet: drop them before anything is sent.
  const rest =
    listed.goods && !listed.goods.saleListed
      ? {
          ...listed,
          goods: {
            ...listed.goods,
            items: listed.goods.items.filter((item) => item.kind === "giveaway"),
          },
        }
      : listed;
  const mode = kvModeOf(visibility);
  const redacted = redactSections(rest, visibility);
  if ((mode === "full" || mode === "motion") && heroHalf) {
    // Once out, the KV is shown half body, so the board never sends the full-body file
    // (the acrylic stand gets its own picture before goods go on sale).
    // The Live2D KV reaches the page only in its own mode.
    return {
      ...redacted,
      heroCutout: heroHalf,
      heroHalf,
      heroHalfPin,
      ...(mode === "motion" && heroMotion ? { heroMotion } : {}),
    };
  }
  const shown =
    mode === "full" || mode === "motion"
      ? undefined
      : mode === "spoil"
        ? (heroCutoutSpoil ?? heroCutoutSilhouette)
        : heroCutoutSilhouette;
  if (!shown) return redacted;

  // The goods sample cut from the KV follows the board, so the full KV
  // never reaches the page through it either.
  const color = cafe.heroCutout;
  return {
    ...redacted,
    heroCutout: shown,
    // The spoil cutout is wider, so its heart sits elsewhere on the figure.
    heroCutoutPin: shown === heroCutoutSpoil ? heroCutoutSpoilPin : undefined,
    goods: redacted.goods
      ? {
          ...redacted.goods,
          items: redacted.goods.items.map((item) =>
            item.image === color ? { ...item, image: shown } : item
          ),
        }
      : redacted.goods,
  };
}

export function isCafeSectionKey(value: string): value is CafeSectionKey {
  return (CAFE_SECTION_KEYS as readonly string[]).includes(value);
}

export const CAFE_SETTINGS_COOKIE = "mild_r_site_admin";
