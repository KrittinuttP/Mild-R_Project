const BANGKOK = "Asia/Bangkok";

/** "Mon 30 Nov" in Bangkok time (site rule: dates in English). */
export function bangkokDay(date: Date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: BANGKOK }).format(date);
}

/** "30 Nov · 14:05" in Bangkok time. */
export function bangkokStamp(iso: string) {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: BANGKOK }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: BANGKOK }).format(date);
  return `${day} · ${time}`;
}

/** Short Thai "how long ago" for queue and sync times. Older than a week falls back to the date. */
export function timeAgo(iso: string, now: number = Date.now()) {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "เมื่อสักครู่";
  if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ชั่วโมงที่แล้ว`;
  const days = Math.round(hours / 24);
  if (days <= 7) return `${days} วันที่แล้ว`;
  return bangkokStamp(iso);
}
