import type { Metadata } from "next";
import { headers } from "next/headers";

import { HuntFrame } from "@/components/cafe/hunt/HuntFrame";
import { OnlineHunt } from "@/components/cafe/online/OnlineHunt";
import { stripThaiBreaks } from "@/components/common/ThaiPhrases";
import { mildRData } from "@/data/vtuber-data";
import { siteForHost } from "@/lib/cafe-host";
import { onlineHunt } from "@/lib/cafe-online-hunt";

export const metadata: Metadata = {
  title: `${onlineHunt.title} | ${mildRData.cafe.title}`,
  description: stripThaiBreaks(onlineHunt.lead),
};

/**
 * Online case file: find the 5 clues in one scene, then go on to the main website.
 * Progress lives in the visitor's browser. On the cafe domain the last button
 * leaves for the main site; on the main domain (and localhost) it goes to `/`.
 */
export default async function CafeHuntOnlinePage() {
  const head = await headers();
  const onOwnDomain = siteForHost(head.get("x-forwarded-host") ?? head.get("host")) !== null;
  const enterHref = onOwnDomain ? onlineHunt.mainSiteUrl : "/";

  return (
    <HuntFrame width="wide">
      <OnlineHunt enterHref={enterHref} />
    </HuntFrame>
  );
}
