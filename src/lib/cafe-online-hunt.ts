/**
 * Online case file (/cafe/hunt/online): find the 5 clues in one scene picture.
 * No prize and nothing sent to the server, so progress lives in this browser only.
 */
import data from "@/data/mild-r/cafe-online-hunt.json";

export type OnlineLinkIcon = "up" | "down" | "left" | "right" | "door" | "back" | "look";
export type OnlineEdge = "left" | "right" | "up" | "down";
/**
 * Way to another scene: a mark on the picture (`x` / `y`, e.g. the stairs) or,
 * with `edge`, an arrow at that side of the frame ("walk right").
 */
export type OnlineLink = {
  to: string;
  label: string;
  icon?: OnlineLinkIcon;
  x?: number;
  y?: number;
  edge?: OnlineEdge;
};
export type OnlineScene = {
  id: string;
  name: string;
  place: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  /** Where the view starts (% of the picture). */
  focus: { x: number; y: number };
  links: OnlineLink[];
};
/**
 * `stand`: x / y is where the sticker's feet go (standing on a table), not its middle.
 * `cover`: a cut-out of the photo drawn over the sticker (x / y = its top-left, w = its width, all % of
 * the picture), so Mild-R hides behind a real thing in the scene.
 */
export type OnlineSpot = {
  id: string;
  scene: string;
  name: string;
  x: number;
  y: number;
  stand?: boolean;
  cover?: { src: string; x: number; y: number; w: number };
};

export const onlineHunt = data as Omit<typeof data, "scenes" | "spots"> & {
  scenes: OnlineScene[];
  spots: OnlineSpot[];
};

export function sceneById(id: string): OnlineScene {
  return onlineHunt.scenes.find((scene) => scene.id === id) ?? onlineHunt.scenes[0];
}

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

/** Ids of the clues found in this browser, in the order they were found (only ids that still exist). */
export function parseFound(raw: string): string[] {
  let list: unknown = [];
  try {
    list = raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const known = new Set(onlineHunt.spots.map((spot) => spot.id));
  const found: string[] = [];
  for (const id of list) {
    if (typeof id === "string" && known.has(id) && !found.includes(id)) found.push(id);
  }
  return found;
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

/* How-to-play card: shown on the first visit, reopened from "วิธีเล่น". */
const INTRO_KEY = "mild-r-cafe-online-hunt-intro";
const INTRO_EVENT = "mild-r-cafe-online-hunt-intro-change";
let introMemory = "";

export function readIntroSeen(): boolean {
  try {
    return (window.localStorage.getItem(INTRO_KEY) ?? introMemory) === "1";
  } catch {
    return introMemory === "1";
  }
}

export function subscribeIntro(onChange: () => void) {
  window.addEventListener(INTRO_EVENT, onChange);
  return () => window.removeEventListener(INTRO_EVENT, onChange);
}

export function setIntroSeen(seen: boolean) {
  introMemory = seen ? "1" : "";
  try {
    if (seen) window.localStorage.setItem(INTRO_KEY, "1");
    else window.localStorage.removeItem(INTRO_KEY);
  } catch {
    // Storage blocked: the memory copy keeps this visit going.
  }
  window.dispatchEvent(new Event(INTRO_EVENT));
}
