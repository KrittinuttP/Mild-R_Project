/** Where an admin page sends people without a team session: the hub's password form. */
export function adminLoginUrl(next: string) {
  return `/admin?next=${encodeURIComponent(next)}`;
}

export const ADMIN_FANART_LOGIN = adminLoginUrl("/admin/fanart");
export const ADMIN_X_GALLERY_LOGIN = adminLoginUrl("/admin/x-gallery");
export const ADMIN_MOMENTS_LOGIN = adminLoginUrl("/admin/moments");
export const ADMIN_LUCKY_DRAW_LOGIN = adminLoginUrl("/admin/lucky-draw");

/** Admin pages (plus /live/ops and its trends page), with an optional `?focus=<id>` from Discord links. */
const ADMIN_NEXT_RE = /^\/(?:admin\/[a-z0-9/-]+|live\/ops(?:\/trends)?)(?:\?focus=[A-Za-z0-9_-]{1,64})?$/;

/**
 * The `next` page to open after unlocking, or null. Only admin pages on this
 * site are accepted, so the link cannot send anyone elsewhere.
 */
export function safeAdminNext(raw: string | null): string | null {
  return raw && ADMIN_NEXT_RE.test(raw) ? raw : null;
}
