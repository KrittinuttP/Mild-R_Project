import huntData from "@/data/mild-r/cafe-hunt.json";
import type { LuckyDrawCampaign } from "@/lib/lucky-draw";

/**
 * Cafe case file — public settings (missions, evidence names, time window).
 * The QR tokens are NOT here: see cafe-hunt-tokens.ts (server only).
 */

export type CafeHuntItem = {
  id: string;
  name: string;
  /** Where the QR is placed. Shown after the piece is found. */
  place: string;
  /** Clue shown before the piece is found. */
  hint: string;
};

/**
 * One of the event's missions. `staff`: done at the cafe, proven by the QR a
 * staff member shows. `evidence`: done on the site by finding every piece.
 */
export type CafeHuntMission = {
  /** Same id as the mission in cafe.json (`mission-01` …). */
  id: string;
  name: string;
  /** One short line on what to do; `|` marks Thai wrap points. */
  how: string;
  by: "staff" | "evidence";
};

export type CafeHuntConfig = {
  campaign: LuckyDrawCampaign;
  title: string;
  /** ISO date-time. null = no limit on that side. */
  opensAt: string | null;
  closesAt: string | null;
  /** Free text shown on the ticket, e.g. the day the wheel is spun. */
  drawAt: string;
  /** What the draw gives, e.g. "Acrylic Standee 16 cm". */
  prize: string;
  /** Every mission must be done before the draw form opens; any order. */
  missions: CafeHuntMission[];
  items: CafeHuntItem[];
};

export const cafeHunt = huntData as CafeHuntConfig;

export const CAFE_HUNT_ITEM_COUNT = cafeHunt.items.length;

/** Name of the hub page (/cafe/hunt); the evidence book keeps `cafeHunt.title`. */
export const CAFE_CASE_TITLE = "แฟ้มภารกิจ";

/** Missions proven by a staff QR, in mission order (one code each). */
export const cafeStaffMissions = cafeHunt.missions.filter(
  (mission) => mission.by === "staff"
);

/** "01" for the first mission, as printed on the posters. */
export function cafeMissionNo(mission: CafeHuntMission): string {
  return String(cafeHunt.missions.indexOf(mission) + 1).padStart(2, "0");
}

/** Whether this browser holds what the mission needs (the server checks again on entry). */
export function isCafeMissionDone(
  mission: CafeHuntMission,
  held: { stamps: Record<string, unknown>; missions: Record<string, unknown> }
): boolean {
  if (mission.by === "staff") return Boolean(held.missions[mission.id]);
  return (
    cafeHunt.items.length > 0 &&
    cafeHunt.items.every((item) => Boolean(held.stamps[item.id]))
  );
}

/** Entries are accepted only inside the window (when one is set). */
export function isCafeHuntOpen(now: Date = new Date()): boolean {
  const time = now.getTime();
  if (cafeHunt.opensAt && time < new Date(cafeHunt.opensAt).getTime()) {
    return false;
  }
  if (cafeHunt.closesAt && time > new Date(cafeHunt.closesAt).getTime()) {
    return false;
  }
  return true;
}
