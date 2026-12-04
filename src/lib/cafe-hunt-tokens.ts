import { CAFE_HUNT_ITEM_COUNT, cafeStaffMissions } from "@/lib/cafe-hunt";

/**
 * Server-only: the secret codes printed inside the QR links.
 * CAFE_HUNT_TOKENS = evidence points (comma-separated, in evidence order 1..n).
 * CAFE_MISSION_TOKENS = the QR a staff member shows for each staff mission
 * (comma-separated, in mission order).
 * Never import this from a Client Component and never send a list to the
 * browser — knowing all codes means skipping the missions.
 */

const MIN_TOKEN_LENGTH = 16;
/** Lower-case letters, digits, "-" and "_" only (e.g. hex). */
const LOWERCASE_TOKEN = /^[a-z0-9_-]+$/;

function readTokens(value: string | undefined, count: number): string[] | null {
  const tokens = (value ?? "")
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean);

  if (count === 0 || tokens.length !== count) return null;
  if (new Set(tokens).size !== tokens.length) return null;
  if (tokens.some((token) => token.length < MIN_TOKEN_LENGTH)) return null;
  return tokens;
}

/** null when the env value is missing or wrong, so the hunt stays closed. */
export function cafeHuntTokens(): string[] | null {
  return readTokens(process.env.CAFE_HUNT_TOKENS, CAFE_HUNT_ITEM_COUNT);
}

/**
 * null when the env value is missing or wrong, has a capital letter, or when
 * a code is also an evidence code — entries stay closed until this is set.
 */
export function cafeMissionTokens(): string[] | null {
  const tokens = readTokens(
    process.env.CAFE_MISSION_TOKENS,
    cafeStaffMissions.length
  );
  if (!tokens) return null;
  // proxy.ts redirects every page address to lower case, so a code with a
  // capital letter would never match when a camera app opens its link.
  if (tokens.some((token) => !LOWERCASE_TOKEN.test(token))) return null;
  const evidence = cafeHuntTokens();
  if (evidence && tokens.some((token) => evidence.includes(token))) return null;
  return tokens;
}

export type CafeHuntTokenTarget =
  | { kind: "evidence"; index: number }
  | { kind: "mission"; missionId: string };

/** What a scanned code stamps: a piece of evidence, a staff mission, or nothing. */
export function resolveCafeHuntToken(token: string): CafeHuntTokenTarget | null {
  const index = cafeHuntItemIndexForToken(token);
  if (index >= 0) return { kind: "evidence", index };
  const mission = cafeStaffMissions[cafeMissionTokens()?.indexOf(token) ?? -1];
  return mission ? { kind: "mission", missionId: mission.id } : null;
}

function holdsAll(candidate: unknown, tokens: string[] | null): boolean {
  if (!tokens) return false;
  if (!Array.isArray(candidate) || candidate.length !== tokens.length) {
    return false;
  }
  if (!candidate.every((value) => typeof value === "string")) return false;

  const held = new Set(candidate as string[]);
  return held.size === tokens.length && tokens.every((token) => held.has(token));
}

/** 0-based position of the evidence this code belongs to, or -1. */
export function cafeHuntItemIndexForToken(token: string): number {
  const tokens = cafeHuntTokens();
  if (!tokens) return -1;
  return tokens.indexOf(token);
}

/** True only when the visitor holds every evidence code exactly once. */
export function verifyCafeHuntProof(candidate: unknown): boolean {
  return holdsAll(candidate, cafeHuntTokens());
}

/** True only when the visitor holds every staff-mission code exactly once. */
export function verifyCafeMissionProof(candidate: unknown): boolean {
  return holdsAll(candidate, cafeMissionTokens());
}
