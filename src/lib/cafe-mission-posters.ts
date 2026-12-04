import { mildRData } from "@/data/vtuber-data";
import { cafeHunt, cafeStaffMissions } from "@/lib/cafe-hunt";
import { cafeMissionTokens } from "@/lib/cafe-hunt-tokens";

/**
 * Server-only: what each staff poster (/cafe/hunt/mission) shows. The QR links
 * carry the secret mission codes, so this must never reach a public page.
 */

export type MissionPosterData = {
  id: string;
  /** "01" … */
  no: string;
  /** "04" */
  totalNo: string;
  name: string;
  by: "staff" | "evidence";
  /** Link inside the QR. null for the evidence mission, or while the codes / site address are not set. */
  qrUrl: string | null;
  /** Short tags of what staff hand over, e.g. "Chibi Standee 8 cm". */
  rewards: string[];
};

/** Site address the QR links start with; trailing slash removed. */
export function missionSiteUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  return value || null;
}

/** "Acrylic Chibi Standee 8 cm" → "Chibi Standee 8 cm": the poster shows short tags only. */
function shortRewardName(name: string): string {
  return name
    .replace(/^(Acrylic|Mild-R)\s+/, "")
    .replace(/\s*\(.*\)$/, "")
    .replace("เคลือบ", "")
    .trim();
}

/** The few fields read from a mission in cafe.json (kept loose so this file does not depend on the cafe page's types). */
type RewardSource = {
  id?: string;
  rewardLabel?: string;
  rewards?: { name?: string }[];
};

function rewardsFor(missionId: string): string[] {
  const operations = (
    mildRData.cafe as unknown as {
      operations?: { groups?: { items?: RewardSource[] }[] };
    }
  ).operations;
  const item = (operations?.groups ?? [])
    .flatMap((group) => group.items ?? [])
    .find((entry) => entry.id === missionId);
  // A set given under one name ("Sticker 3 ลาย") is one tag.
  if (item?.rewardLabel) return [item.rewardLabel];
  return (item?.rewards ?? []).flatMap((reward) =>
    reward.name ? [shortRewardName(reward.name)] : []
  );
}

export function missionPosters(): MissionPosterData[] {
  const base = missionSiteUrl();
  const tokens = cafeMissionTokens();
  const totalNo = String(cafeHunt.missions.length).padStart(2, "0");

  return cafeHunt.missions.map((mission, index) => {
    const staffIndex = cafeStaffMissions.indexOf(mission);
    const token = staffIndex >= 0 ? tokens?.[staffIndex] : undefined;
    return {
      id: mission.id,
      no: String(index + 1).padStart(2, "0"),
      totalNo,
      name: mission.name,
      by: mission.by,
      qrUrl: base && token ? `${base}/cafe/hunt/${encodeURIComponent(token)}` : null,
      rewards: rewardsFor(mission.id),
    };
  });
}
