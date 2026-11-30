import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EventMeetPage } from "@/components/events/meet/EventMeetPage";
import { BackToTop } from "@/components/layout/BackToTop";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MediaProtection } from "@/components/media/MediaProtection";
import { getEventById, getEventMeet, getEventMeetIds, mildRData } from "@/data/vtuber-data";

type EventTicketsPageProps = {
  params: Promise<{ id: string }>;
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

export default async function EventTicketsPage({ params }: EventTicketsPageProps) {
  const { id } = await params;
  const found = getEventById(id);
  const meet = getEventMeet(id);
  if (!found || !meet) notFound();

  return (
    <>
      <MediaProtection />
      <Header data={mildRData} />
      <main className="flex-1 bg-r-bg">
        <section className="relative px-5 pb-24 pt-28 text-r-text sm:px-10 sm:pt-32 lg:px-16">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(ellipse_at_80%_0%,rgba(242,67,125,0.14),transparent_55%),radial-gradient(ellipse_at_0%_10%,rgba(34,214,191,0.08),transparent_50%)]" />
          <EventMeetPage event={found.event} meet={meet} />
        </section>
      </main>
      <Footer data={mildRData} />
      <BackToTop />
    </>
  );
}
