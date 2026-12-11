"use client";

import type { MouseEvent, ReactNode } from "react";

import { WELCOME_COOKIE, WELCOME_ENTER_HREF, WELCOME_FALLBACK_HREF } from "@/lib/welcome-links";

function hasWelcomeCookie() {
  return document.cookie.split(";").some((part) => part.trim().startsWith(`${WELCOME_COOKIE}=`));
}

/**
 * "เข้าสู่เว็บไซต์" → `/` as a full page load (a plain <a>, not next/link): if the visitor reached
 * /welcome through a client-side redirect, the router remembers `/` as /welcome and a client
 * navigation would stay there. A browser that blocked the cookie would be sent back to /welcome,
 * so it goes to `/?from=welcome` instead (the proxy lets that through once).
 */
export function WelcomeEnterLink({ className, children }: { className?: string; children: ReactNode }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (hasWelcomeCookie()) return;
    event.preventDefault();
    window.location.assign(WELCOME_FALLBACK_HREF);
  };
  return (
    <a href={WELCOME_ENTER_HREF} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
