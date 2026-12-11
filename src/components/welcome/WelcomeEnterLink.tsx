"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

import { WELCOME_COOKIE, WELCOME_ENTER_HREF, WELCOME_FALLBACK_HREF } from "@/lib/welcome-links";

function hasWelcomeCookie() {
  return document.cookie.split(";").some((part) => part.trim().startsWith(`${WELCOME_COOKIE}=`));
}

/**
 * "เข้าสู่เว็บไซต์" → `/`. A browser that blocked the cookie would be sent back
 * to /welcome, so it goes to `/?from=welcome` instead (the proxy lets that through).
 */
export function WelcomeEnterLink({ className, children }: { className?: string; children: ReactNode }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (hasWelcomeCookie()) return;
    event.preventDefault();
    window.location.assign(WELCOME_FALLBACK_HREF);
  };
  return (
    <Link href={WELCOME_ENTER_HREF} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
