/**
 * Welcome links and cookie name, kept apart from welcome-gate.ts (next/server)
 * so client components can import them.
 */
export const WELCOME_PATH = "/welcome";
export const WELCOME_COOKIE = "mr_welcome";
/** "เข้าสู่เว็บไซต์": /welcome has already stored the cookie, so `/` opens the home page. */
export const WELCOME_ENTER_HREF = "/";
/** Used only when the browser kept no cookie: the proxy lets `/` through once. HomeEntry removes it from the address bar. */
export const WELCOME_FALLBACK_PARAM = "from";
export const WELCOME_FALLBACK_HREF = `/?${WELCOME_FALLBACK_PARAM}=welcome`;
