/**
 * Lucky-wheel entries — shared rules for every draw campaign.
 * Safe to import from Client Components (no secrets, no database access).
 */

/** Every campaign value lives here. Never type one of these strings elsewhere. */
export const LUCKY_DRAW_CAMPAIGNS = {
  cafeHunt: "cafe-hunt-2026",
  hbd: "hbd-2026",
} as const;

export type LuckyDrawCampaign =
  (typeof LUCKY_DRAW_CAMPAIGNS)[keyof typeof LUCKY_DRAW_CAMPAIGNS];

export type LuckyDrawChannel = "x" | "discord";

export const LUCKY_DRAW_LIMITS = {
  nameMax: 40,
  handleMin: 2,
  handleMax: 40,
} as const;

export type LuckyDrawContact = {
  contactName: string;
  contactChannel: LuckyDrawChannel;
  contactHandle: string;
};

export function isLuckyDrawChannel(value: unknown): value is LuckyDrawChannel {
  return value === "x" || value === "discord";
}

/**
 * "@Honey Bee " and "honeybee" must count as one account, so drop leading @
 * and every space. Letter case is kept for display; the database compares
 * handles in lower case.
 */
export function normalizeContactHandle(raw: string): string {
  return raw.replace(/\s+/g, "").replace(/^@+/, "");
}

/**
 * What the handle field shows while typing: an X handle always starts with
 * one "@" (added for the visitor), a Discord name never does. An empty field
 * stays empty so it can be cleared.
 */
export function formatHandleInput(
  raw: string,
  channel: LuckyDrawChannel
): string {
  const bare = raw.replace(/^\s*@+/, "");
  if (channel === "discord") return bare;
  return raw.trim() === "" ? "" : `@${bare}`;
}

/** Field value when switching channel, or focusing an empty X field. */
export function handleForChannel(
  current: string,
  channel: LuckyDrawChannel
): string {
  if (channel === "x" && current.trim() === "") return "@";
  return formatHandleInput(current, channel);
}

export type LuckyDrawContactResult =
  | { ok: true; value: LuckyDrawContact }
  | { ok: false; error: string };

/** Used by the form (before sending) and by the API (never trust the form). */
export function validateLuckyDrawContact(input: {
  contactName?: unknown;
  contactChannel?: unknown;
  contactHandle?: unknown;
}): LuckyDrawContactResult {
  const contactName =
    typeof input.contactName === "string" ? input.contactName.trim() : "";
  if (!contactName) return { ok: false, error: "กรุณากรอกชื่อผู้ติดต่อ" };
  if (contactName.length > LUCKY_DRAW_LIMITS.nameMax) {
    return {
      ok: false,
      error: `ชื่อผู้ติดต่อยาวได้ไม่เกิน ${LUCKY_DRAW_LIMITS.nameMax} ตัวอักษร`,
    };
  }

  if (!isLuckyDrawChannel(input.contactChannel)) {
    return { ok: false, error: "กรุณาเลือกช่องทางติดต่อ" };
  }

  const contactHandle =
    typeof input.contactHandle === "string"
      ? normalizeContactHandle(input.contactHandle)
      : "";
  if (contactHandle.length < LUCKY_DRAW_LIMITS.handleMin) {
    return { ok: false, error: "กรุณากรอกชื่อบัญชี" };
  }
  if (contactHandle.length > LUCKY_DRAW_LIMITS.handleMax) {
    return {
      ok: false,
      error: `ชื่อบัญชียาวได้ไม่เกิน ${LUCKY_DRAW_LIMITS.handleMax} ตัวอักษร`,
    };
  }

  return {
    ok: true,
    value: { contactName, contactChannel: input.contactChannel, contactHandle },
  };
}

/* ---------- Admin draw page: Bangkok date-time helpers (client-safe) ---------- */

const BANGKOK_INPUT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** A `<input type="datetime-local">` value ("2026-12-06T15:30"), read as Bangkok time. */
export function isBangkokInput(value: unknown): value is string {
  return typeof value === "string" && BANGKOK_INPUT_RE.test(value) && !Number.isNaN(Date.parse(`${value}:00+07:00`));
}

/**
 * "2026-12-06T15:30" (Bangkok) → ISO instant, or null when empty / invalid.
 * `endOfMinute` makes an upper bound include the whole minute (15:30:59.999),
 * so "to 15:30" keeps an entry sent at 15:30:20.
 */
export function bangkokInputToIso(value: string | null | undefined, endOfMinute = false): string | null {
  if (!isBangkokInput(value)) return null;
  return new Date(Date.parse(`${value}:00+07:00`) + (endOfMinute ? 59_999 : 0)).toISOString();
}

/** ISO instant → "2026-12-06T15:30" in Bangkok time. */
export function isoToBangkokInput(iso: string): string {
  return new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 16);
}

const BANGKOK_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** ISO instant → "Sun 6 Dec 15:30" (Bangkok). */
export function formatBangkokTime(iso: string): string {
  const parts = Object.fromEntries(BANGKOK_FORMAT.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.weekday} ${parts.day} ${parts.month} ${parts.hour}:${parts.minute}`;
}

/**
 * Who gets a wheel number: every row that may be drawn, plus past winners who
 * were voided later (they keep their number, so the wheel and the list still
 * match after a redraw). Plain voids drop out before the list is locked.
 */
export function hasDrawNumber(entry: { status: string; drawnAt: string | null }): boolean {
  return entry.status !== "void" || entry.drawnAt !== null;
}
