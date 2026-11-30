/**
 * Turns an announcement post's text into a readable "สรุป" view, using only the post's own words:
 * - "ชื่อ: 490 บาท" lines become price rows;
 * - a bare "ราคา : 300 บาท" / "ชิ้นละ 350 บาท" takes its name from the heading above it
 *   ("📍Tier 1 : Game & Badge", "① … - Voice Pack");
 * - "+ …", "- …", "1) …", "⭐ …" lines, and emoji lines under a heading ending in ":", become bullets.
 * Posts without prices or bullets have no summary (the viewer shows the full text).
 */

export type PostPriceRow = { label: string; price: string; extra?: string; notes: string[] };

export type PostBlock =
  | { type: "text"; text: string }
  | { type: "prices"; rows: PostPriceRow[] }
  | { type: "list"; title?: string; items: string[] };

const LEADING_EMOJI_RE = /^[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\s]+/u;
const STARTS_WITH_EMOJI_RE = /^\s*\p{Extended_Pictographic}/u;
const PRICE_RE = /^(.{2,60}?)\s*[:：]\s*(?:เหลือ\s*)?([\d,]+(?:\.\d+)?)\s*(?:บาท|฿|\.-)\s*(.*)$/;
/** Price line with no name of its own: the name is the heading above it. */
const BARE_PRICE_RE = /^(ราคา|บัตรราคา|ราคาบัตร|ชิ้นละ|เซตละ|ชุดละ|ใบละ|อันละ)\s*[:：]?\s*([\d,]+(?:\.\d+)?)\s*(?:บาท|฿|\.-)?\s*(.*)$/;
const BULLET_RE = /^(?:[+\-•・]|\d{1,2}[).])\s*(.+)$/;
/** Marker emoji these posts use for list items. */
const MARKER_RE = /^\s*(?:⭐|✦|▪|✅|👉|🔸|🔹|▫)/u;
/** Circled numbers start a new item ("① Mild-R Birthday 2025 - Voice Pack"). */
const CIRCLED_RE = /^[①-⑳]\s*/;
/** Lines that always open a new heading, never a list item ("📍Tier 2 : Keychain"). */
const HEADING_MARK_RE = /^\s*(?:📍|📌|[①-⑳])/u;
const HASHTAGS_ONLY_RE = /^(?:#\S+\s*)+$/;

function isListLine(raw: string) {
  const line = raw.replace(LEADING_EMOJI_RE, "").trim();
  return BULLET_RE.test(line) || MARKER_RE.test(raw);
}
/** A short line right before bullets reads as their heading ("สิ่งที่คุณจะได้รับจากห้อง Special"). */
const HEADING_MAX = 60;
/** A short plain line right after a price row is that row's detail ("ขนาด 12 cm"). */
const ROW_NOTE_MAX = 90;

function clean(line: string) {
  return line.replace(LEADING_EMOJI_RE, "").replace(CIRCLED_RE, "").trim();
}

export function parsePostText(text: string): PostBlock[] {
  const blocks: PostBlock[] = [];
  /** Set by a "." line or a heading line: the next text starts a new block instead of joining. */
  let fresh = true;
  /** Last row came from a bare price ("ชิ้นละ 350 บาท"): plain lines below it are its details. */
  let openRow: PostPriceRow | null = null;

  const lines = text.split("\n");
  for (const [index, raw] of lines.entries()) {
    const line = clean(raw);
    if (HASHTAGS_ONLY_RE.test(line)) continue;
    if (!line || /^[.\s。…]+$/.test(line)) {
      fresh = true;
      openRow = null;
      continue;
    }
    const last = blocks[blocks.length - 1];
    const emojiLed = STARTS_WITH_EMOJI_RE.test(raw) || CIRCLED_RE.test(raw.trim());
    const headingMark = HEADING_MARK_RE.test(raw);
    const nextRaw = lines.slice(index + 1).find((next) => next.trim()) ?? "";

    const bare = line.match(BARE_PRICE_RE);
    if (bare) {
      // Name from the heading block above ("Tier 1 : Game & Badge" + "สิทธิ์การซื้อ : …").
      let label = bare[1];
      const extras: string[] = [];
      if (last?.type === "text") {
        const [head, ...rest] = last.text.split("\n");
        if (head.length <= HEADING_MAX) {
          label = head;
          extras.push(...rest);
          blocks.pop();
        }
      }
      if (bare[1] !== "ราคา" && bare[1] !== "บัตรราคา" && bare[1] !== "ราคาบัตร") extras.unshift(bare[1]);
      if (bare[3].trim()) extras.push(bare[3].trim());
      const row: PostPriceRow = {
        label,
        price: bare[2],
        ...(extras.length ? { extra: extras.join(" · ") } : {}),
        notes: [],
      };
      const before = blocks[blocks.length - 1];
      if (before?.type === "prices") before.rows.push(row);
      else blocks.push({ type: "prices", rows: [row] });
      openRow = row;
      fresh = true;
      continue;
    }

    const price = line.match(PRICE_RE);
    if (price) {
      const row: PostPriceRow = {
        label: price[1].trim(),
        price: price[2],
        ...(price[3].trim() ? { extra: price[3].trim() } : {}),
        notes: [],
      };
      if (last?.type === "prices" && !openRow) last.rows.push(row);
      else blocks.push({ type: "prices", rows: [row] });
      openRow = null;
      fresh = true;
      continue;
    }

    const bullet = line.match(BULLET_RE);
    const underColonHeading = last?.type === "text" && /[:：]\s*$/.test(last.text) && emojiLed;
    const continuesList = last?.type === "list" && emojiLed && !headingMark;
    if (!headingMark && (bullet || MARKER_RE.test(raw) || underColonHeading || continuesList)) {
      openRow = null;
      const item = (bullet ? bullet[1] : line).trim();
      if (last?.type === "prices" && !openRow) {
        last.rows[last.rows.length - 1].notes.push(item);
      } else if (last?.type === "list") {
        last.items.push(item);
      } else if (last?.type === "text" && last.text.length <= HEADING_MAX && !last.text.includes("\n")) {
        blocks[blocks.length - 1] = { type: "list", title: last.text.replace(/\s*[:：]\s*$/, ""), items: [item] };
      } else {
        blocks.push({ type: "list", items: [item] });
      }
      fresh = false;
      continue;
    }

    // "มีให้เลือก 19 ลาย" under "⭐เข็มกลัด ขนาด 3.2 cm": the rest of that item.
    if (last?.type === "list" && !emojiLed && !headingMark && line.length <= 30) {
      last.items[last.items.length - 1] += ` · ${line}`;
      continue;
    }
    // A short line right before a list is that list's heading ("สิ่งที่คุณจะได้รับ").
    if (!headingMark && !line.startsWith("*") && line.length <= HEADING_MAX && isListLine(nextRaw)) {
      openRow = null;
      blocks.push({ type: "text", text: line });
      fresh = true;
      continue;
    }
    if (openRow && !emojiLed && line.length <= ROW_NOTE_MAX) {
      openRow.notes.push(line);
      continue;
    }

    openRow = null;
    if (last?.type === "text" && !fresh && !emojiLed && !headingMark) last.text += `\n${line}`;
    else blocks.push({ type: "text", text: line });
    fresh = false;
  }
  return blocks;
}

/** Summary only when the post has something to lay out (prices, or a real list). */
export function postSummary(text: string | undefined): PostBlock[] | null {
  if (!text) return null;
  const blocks = parsePostText(text);
  const useful = blocks.some(
    (block) => block.type === "prices" || (block.type === "list" && block.items.length >= 2)
  );
  return useful ? blocks : null;
}
