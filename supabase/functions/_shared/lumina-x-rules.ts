/**
 * How Lumina Project (@LuminaVProject) posts are sorted. Checked on real posts, Nov–Dec 2026.
 *
 * Live schedule: one post per group, usually Saturday (not always), shaped like
 *   "<short line>\n------------------------------\n#Lumina #LuminaProject #LuminaWorldEnd"
 * with one "STREAM SCHEDULE" image. The text never says "schedule", so the group tag after
 * "#Lumina #LuminaProject" is what marks it. Any group name is accepted, so a new gen works
 * on its first post; GROUPS below only adds a display name and a colour.
 */

export type LuminaGroupInfo = {
  /** Shown in Discord titles */
  name: string;
  /** Discord embed colour (decimal) */
  color: number;
};

/** Known groups, keyed by the tag after "#Lumina" (see src/data/lumina-channels.ts). */
export const LUMINA_GROUPS: Record<string, LuminaGroupInfo> = {
  WorldEnd: { name: "World End", color: 0x7c3aed },
  FirstMyth: { name: "First Myth", color: 0xf59e0b },
  Muse: { name: "Muse", color: 0xec4899 },
  Mutelu: { name: "Mutelu", color: 0x10b981 },
  DungeonInc: { name: "Dungeon Inc.", color: 0x64748b },
};

export const WORLD_END_GROUP = "WorldEnd";
export const LUMINA_DEFAULT_COLOR = 0x5865f2;

/**
 * Mild-R / World End words, compared without spaces, dashes, dots or underscores.
 * World End members (lumina-channels.ts): Mild-R, Xonebu X'thulhu, Kumoku Tsururu,
 * T-Reina Ashyra, Beta AMI, Debirun. Every member handle ends in "WorldEnd".
 */
const RELATED_COMPACT = [
  "mildr",
  "worldend",
  "xonebu",
  "tsururu",
  "ashyra",
  "betaami",
  "debirun",
];
const RELATED_THAI = ["มายด์"];

/** Whole words; digits or a year may follow (Expo13, Expo2026). Only used as a label. */
const EVENT_RE =
  /\b(?:fan\s*meet(?:ing)?|offline\s*meet(?:ing)?|christmas\s*light\d*|expo\d*|events?\d*)\b|แฟนมีต|อีเวนต์|บัตร/i;

const DIVIDER_RE = /[-–—─]{5,}/;
const GROUP_TAG_RE = /#Lumina\s+#LuminaProject\s+#Lumina([A-Za-z][A-Za-z0-9]*)/i;
const TCO_RE = /https?:\/\/t\.co\/\S+/g;

export type LuminaClassification = {
  isLiveSchedule: boolean;
  /** Tag after "#Lumina" as written in the post, e.g. "WorldEnd" (schedule posts only) */
  group: string | null;
  isRelated: boolean;
  isEvent: boolean;
  isLuminaNews: boolean;
};

/** Canonical group key: the known spelling when the tag matches one, case-insensitively. */
function canonicalGroup(tag: string): string {
  const known = Object.keys(LUMINA_GROUPS).find(
    (k) => k.toLowerCase() === tag.toLowerCase()
  );
  return known ?? tag;
}

/**
 * @param folded post text with stylized letters already folded to plain Latin
 * @param mediaCount photos / videos attached to the post itself
 */
export function classifyLuminaPost(
  folded: string,
  mediaCount: number
): LuminaClassification {
  const text = folded.replace(TCO_RE, " ");
  const lower = text.toLowerCase();
  const compact = lower.replace(/[\s\-_.'’]+/g, "");

  const tag = text.match(GROUP_TAG_RE)?.[1] ?? null;
  const groupKey = tag && tag.toLowerCase() !== "project" ? canonicalGroup(tag) : null;
  const isLiveSchedule = Boolean(groupKey) && DIVIDER_RE.test(text) && mediaCount > 0;

  const isRelated =
    RELATED_COMPACT.some((w) => compact.includes(w)) ||
    RELATED_THAI.some((w) => text.includes(w));

  return {
    isLiveSchedule,
    group: isLiveSchedule ? groupKey : null,
    isRelated,
    isEvent: EVENT_RE.test(lower),
    isLuminaNews: compact.includes("luminanews"),
  };
}

/** "WorldEnd" → "WORLD_END", "DungeonInc" → "DUNGEON_INC", "NewGen2" → "NEW_GEN2". */
export function groupSecretSuffix(group: string): string {
  return group
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9_]/g, "")
    .toUpperCase();
}

/** "WorldEnd" → "world-end" (Discord room name suggestion). */
export function groupRoomSlug(group: string): string {
  return groupSecretSuffix(group).toLowerCase().replace(/_/g, "-");
}

export function groupInfo(group: string | null): LuminaGroupInfo {
  if (group && LUMINA_GROUPS[group]) return LUMINA_GROUPS[group];
  const spaced = (group ?? "Lumina").replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  return { name: spaced, color: LUMINA_DEFAULT_COLOR };
}

export function isKnownGroup(group: string): boolean {
  return Boolean(LUMINA_GROUPS[group]);
}
