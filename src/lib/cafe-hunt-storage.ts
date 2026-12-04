import { isLuckyDrawChannel, type LuckyDrawContact } from "@/lib/lucky-draw";

/**
 * Case file progress (evidence stamps + staff missions), kept in this browser only (localStorage).
 * Browser-only module: call these from event handlers, effects or
 * `useHuntState` — never while rendering on the server.
 */

export const CAFE_HUNT_STORAGE_KEY = "mild-r-cafe-hunt-v1";

const CHANGE_EVENT = "mild-r-cafe-hunt-change";

export type HuntStamp = {
  /** Code from the QR link; sent back to the server as proof when entering. */
  token: string;
  at: string;
};

export type HuntEntry = LuckyDrawContact & { at: string };

export type HuntState = {
  v: 1;
  /** The full preload is shown once per browser, not once per scan. */
  splashSeenAt: string | null;
  noticeAcceptedAt: string | null;
  /** Keyed by evidence id (`ev-1` …). */
  stamps: Record<string, HuntStamp>;
  /** Staff missions proven by a staff QR, keyed by mission id (`mission-01` …). */
  missions: Record<string, HuntStamp>;
  /** Set after the lucky-wheel form was accepted by the server. */
  entry: HuntEntry | null;
  /** When the confirmation ticket was last downloaded as an image. */
  ticketSavedAt: string | null;
};

export const EMPTY_HUNT_STATE: HuntState = {
  v: 1,
  splashSeenAt: null,
  noticeAcceptedAt: null,
  stamps: {},
  missions: {},
  entry: null,
  ticketSavedAt: null,
};

/** Copy used for the rest of the visit when the browser refuses to save. */
let memory: string | null = null;
let broken = false;

export function readHuntRaw(): string {
  if (broken) return memory ?? "";
  try {
    return window.localStorage.getItem(CAFE_HUNT_STORAGE_KEY) ?? "";
  } catch {
    broken = true;
    return memory ?? "";
  }
}

/** True once a read or write failed: stamps will be lost when the tab closes. */
export function isHuntStorageBroken(): boolean {
  return broken;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function parseStamps(value: unknown): Record<string, HuntStamp> {
  const stamps: Record<string, HuntStamp> = {};
  if (!value || typeof value !== "object") return stamps;
  for (const [id, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const stamp = entry as Record<string, unknown>;
    const token = text(stamp.token);
    const at = text(stamp.at);
    if (token && at) stamps[id] = { token, at };
  }
  return stamps;
}

/** Stored data can be edited by hand, so every field is checked again. */
export function parseHuntState(raw: string): HuntState {
  if (!raw) return EMPTY_HUNT_STATE;

  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return EMPTY_HUNT_STATE;
    data = parsed as Record<string, unknown>;
  } catch {
    return EMPTY_HUNT_STATE;
  }

  const stamps = parseStamps(data.stamps);
  // Absent in data saved before the missions existed: read as none done.
  const missions = parseStamps(data.missions);

  let entry: HuntEntry | null = null;
  if (data.entry && typeof data.entry === "object") {
    const value = data.entry as Record<string, unknown>;
    const contactName = text(value.contactName);
    const contactHandle = text(value.contactHandle);
    const at = text(value.at);
    if (
      contactName &&
      contactHandle &&
      at &&
      isLuckyDrawChannel(value.contactChannel)
    ) {
      entry = {
        contactName,
        contactChannel: value.contactChannel,
        contactHandle,
        at,
      };
    }
  }

  return {
    v: 1,
    splashSeenAt: text(data.splashSeenAt),
    noticeAcceptedAt: text(data.noticeAcceptedAt),
    stamps,
    missions,
    entry,
    ticketSavedAt: entry ? text(data.ticketSavedAt) : null,
  };
}

/**
 * Apply a change and save it. Returns false when the browser could not save
 * (private mode, storage blocked or full) — the change then lives in memory
 * until the tab closes, and the page must tell the visitor.
 */
export function updateHuntState(
  change: (state: HuntState) => HuntState
): boolean {
  const next = JSON.stringify(change(parseHuntState(readHuntRaw())));
  memory = next;
  if (!broken) {
    try {
      window.localStorage.setItem(CAFE_HUNT_STORAGE_KEY, next);
    } catch {
      broken = true;
    }
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return !broken;
}

/**
 * Stamp one piece of evidence. `already` when this browser holds it from
 * before (scanning the same point twice never counts twice).
 */
export function addHuntStamp(itemId: string, token: string): "new" | "already" {
  if (parseHuntState(readHuntRaw()).stamps[itemId]) return "already";
  updateHuntState((state) => ({
    ...state,
    stamps: {
      ...state.stamps,
      [itemId]: { token, at: new Date().toISOString() },
    },
  }));
  return "new";
}

/**
 * Mark one staff mission as done. `already` when this browser holds it from
 * before (the same staff QR never counts twice).
 */
export function addHuntMissionStamp(
  missionId: string,
  token: string
): "new" | "already" {
  if (parseHuntState(readHuntRaw()).missions[missionId]) return "already";
  updateHuntState((state) => ({
    ...state,
    missions: {
      ...state.missions,
      [missionId]: { token, at: new Date().toISOString() },
    },
  }));
  return "new";
}

/** The ticket image was downloaded (the reset warning then stops pushing it). */
export function markHuntTicketSaved(): void {
  updateHuntState((state) => ({
    ...state,
    ticketSavedAt: new Date().toISOString(),
  }));
}

/**
 * Play again on this browser: drops the stamps, the missions, the entry and the ticket.
 * The entry already sent stays on the server. The preload and the storage
 * notice were seen, so they are not shown again.
 */
export function resetHuntPlay(): boolean {
  return updateHuntState((state) => ({
    ...state,
    stamps: {},
    missions: {},
    entry: null,
    ticketSavedAt: null,
  }));
}

/** For `useSyncExternalStore`: also fires when another tab stamps. */
export function subscribeHuntState(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
