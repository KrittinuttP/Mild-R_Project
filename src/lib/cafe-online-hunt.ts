/**
 * Online case file (/cafe/hunt/online): find the 5 clues in one scene picture.
 * No prize and nothing sent to the server, so progress lives in this browser only.
 */
import data from "@/data/mild-r/cafe-online-hunt.json";

export type OnlineSpot = { id: string; name: string; x: number; y: number };

export const onlineHunt = data as typeof data & { spots: OnlineSpot[] };

const STORAGE_KEY = "mild-r-cafe-online-hunt";
const CHANGE_EVENT = "mild-r-cafe-online-hunt-change";

/** Kept for the rest of the visit when the browser refuses to save. */
let memory: string | null = null;

function key() {
  return `${STORAGE_KEY}-v${onlineHunt.version}`;
}

function readRaw(): string {
  try {
    return window.localStorage.getItem(key()) ?? memory ?? "";
  } catch {
    return memory ?? "";
  }
}

/** Ids of the clues found in this browser (only ids that still exist, in scene order). */
export function parseFound(raw: string): string[] {
  let list: unknown = [];
  try {
    list = raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return onlineHunt.spots.map((spot) => spot.id).filter((id) => list.includes(id));
}

export function readFoundRaw(): string {
  return readRaw();
}

export function subscribeFound(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key()) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function save(found: string[]) {
  const next = JSON.stringify(found);
  memory = next;
  try {
    window.localStorage.setItem(key(), next);
  } catch {
    // Private mode or storage blocked: the memory copy keeps this visit going.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function markFound(id: string) {
  const found = parseFound(readRaw());
  if (!found.includes(id)) save([...found, id]);
}

export function resetFound() {
  save([]);
}
