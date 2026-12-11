import type { Metadata } from "next";

import { BackToTop } from "@/components/layout/BackToTop";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MediaProtection } from "@/components/media/MediaProtection";
import { WelcomeTour } from "@/components/welcome/WelcomeTour";
import { mildRData } from "@/data/vtuber-data";

export const metadata: Metadata = {
  title: "Welcome | Mild-R Fanclub",
  description: "มีอะไรในเว็บ Mild-R บ้าง · ไลฟ์ คลิป รูป อีเวนต์ คาเฟ่ การ์ดอวยพร และโปรเจกต์จากฮันนี่",
};

/** First stop for new visitors (src/lib/welcome-gate.ts sends `/` here once). */
export default function WelcomePage() {
  return (
    <>
      <MediaProtection />
      <Header data={mildRData} />
      <main className="flex-1 bg-r-bg text-r-text">
        <WelcomeTour data={mildRData} />
      </main>
      <Footer data={mildRData} />
      <BackToTop />
    </>
  );
}
