"use client";

import { useEffect, useState } from "react";

import { SectionScrollRestore } from "@/components/layout/SectionScrollRestore";
import { SiteSplash } from "@/components/layout/SiteSplash";
import { WELCOME_FALLBACK_PARAM } from "@/lib/welcome-links";

type HomeEntryProps = {
  name: string;
  oshiMark: string;
};

/** Splash + section scroll restore for the home page only. */
export function HomeEntry({ name, oshiMark }: HomeEntryProps) {
  const [ready, setReady] = useState(false);

  // `/?from=welcome` (browsers without the welcome cookie) → show a clean `/`.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(WELCOME_FALLBACK_PARAM)) return;
    url.searchParams.delete(WELCOME_FALLBACK_PARAM);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return (
    <>
      <SiteSplash
        name={name}
        oshiMark={oshiMark}
        // scroll to `/#section` while the splash still covers the page, so the fade reveals it in place
        onCovered={() => setReady(true)}
        onFinished={() => setReady(true)}
      />
      <SectionScrollRestore ready={ready} />
    </>
  );
}
