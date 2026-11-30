import type { ReactNode } from "react";
import { headers } from "next/headers";

import { BackToTop } from "@/components/layout/BackToTop";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { mildRData } from "@/data/vtuber-data";
import { isStandaloneHost } from "@/lib/cafe-host";

/** True on a single-page domain (christmas. …): the page is shown without the site menu. */
export async function isStandaloneRequest() {
  const requestHeaders = await headers();
  return isStandaloneHost(requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"));
}

/**
 * Header + main + footer of the main site. On a single-page domain (`standalone`)
 * the header menu is left out and the footer keeps only the name, socials and
 * disclaimer, so there are no links that would only bounce back to `/`.
 */
export function SiteFrame({ standalone, children }: { standalone: boolean; children: ReactNode }) {
  return (
    <>
      {standalone ? null : <Header data={mildRData} />}
      <main className="flex-1 bg-r-bg">{children}</main>
      <Footer data={mildRData} minimal={standalone} />
      <BackToTop />
    </>
  );
}
