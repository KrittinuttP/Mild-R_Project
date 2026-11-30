import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EventMeetPage } from "@/components/events/meet/EventMeetPage";
import { isStandaloneRequest, SiteFrame } from "@/components/layout/SiteFrame";
import { MediaProtection } from "@/components/media/MediaProtection";
import { getEventById, getEventMeet, getEventMeetIds } from "@/data/vtuber-data";
import { cn } from "@/lib/utils";

type EventTicketsPageProps = {
  params: Promise<{ id: string }>;
  /** `?t=<talent slug>`: start with that talent picked (shareable link). */
  searchParams: Promise<{ t?: string | string[] }>;
};

export const revalidate = 3600;

export function generateStaticParams() {
  return getEventMeetIds().map((id) => ({ id }));
}

export async function generateMetadata({ params }: EventTicketsPageProps): Promise<Metadata> {
  const { id } = await params;
  const found = getEventById(id);
  if (!found || !getEventMeet(id)) return { title: "Events | Mild-R Fanclub" };
  return {
    title: `บัตรและรอบมีต · ${found.event.title} | Mild-R Events`,
    description: `ราคาบัตรและรอบมีตทั้งหมดของ ${found.event.title}`,
  };
}

export default async function EventTicketsPage({ params, searchParams }: EventTicketsPageProps) {
  const { id } = await params;
  const { t } = await searchParams;
  const found = getEventById(id);
  const meet = getEventMeet(id);
  if (!found || !meet) notFound();
  // christmas. domain: this page alone, no site menu, no link back to the event page.
  const standalone = await isStandaloneRequest();

  return (
    <>
      <MediaProtection />
      <SiteFrame standalone={standalone}>
        <section
          className={cn(
            "relative px-5 pb-24 text-r-text sm:px-10 lg:px-16",
            standalone ? "pt-10 sm:pt-14" : "pt-28 sm:pt-32"
          )}
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(ellipse_at_80%_0%,rgba(242,67,125,0.14),transparent_55%),radial-gradient(ellipse_at_0%_10%,rgba(34,214,191,0.08),transparent_50%)]" />
          <EventMeetPage
            event={found.event}
            meet={meet}
            standalone={standalone}
            initialPick={typeof t === "string" ? t.toLowerCase() : undefined}
          />
        </section>
      </SiteFrame>
    </>
  );
}
