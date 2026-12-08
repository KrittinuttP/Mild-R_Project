import type { Metadata } from "next";
import { BackLink } from "@/components/layout/BackLink";

import { BackToTop } from "@/components/layout/BackToTop";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MediaProtection } from "@/components/media/MediaProtection";
import {
  PROJECTS_DESCRIPTION,
  PROJECTS_TITLE,
  ProjectsComingSoonPage,
  ProjectsHeading,
} from "@/components/projects/ProjectsComingSoon";
import { groupProjectsByYear, ProjectCardR } from "@/components/sections/Projects";
import { mildRData } from "@/data/vtuber-data";
import { PROJECTS_COMING_SOON } from "@/lib/site-flags";
import { cn } from "@/lib/utils";

export const metadata: Metadata = PROJECTS_COMING_SOON
  ? {
      title: `${PROJECTS_TITLE} | Mild-R Fanclub`,
      description: PROJECTS_DESCRIPTION,
    }
  : {
      title: `${PROJECTS_TITLE} | Mild-R Fanclub`,
      description: "โปรเจกต์ที่ฮันนี่จัดทำเพื่อ Mild-R เช่น Cafe และ Fansong",
    };

export default function ProjectsPage() {
  // 8 Dec · design B: one group per year, newest first (no timeline — decisions 3 Nov).
  const groups = groupProjectsByYear(mildRData.projects);

  return (
    <>
      <MediaProtection />
      <Header data={mildRData} />
      <main className="flex-1 bg-r-bg">
        {PROJECTS_COMING_SOON ? (
          <ProjectsComingSoonPage />
        ) : (
          <section className="relative px-5 pb-24 pt-28 text-r-text sm:px-10 sm:pt-32 lg:px-16">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(ellipse_at_80%_0%,rgba(242,67,125,0.14),transparent_55%),radial-gradient(ellipse_at_0%_10%,rgba(34,214,191,0.08),transparent_50%)]" />

            <div className="relative mx-auto max-w-6xl">
              <BackLink href="/#projects" className="mb-8">
                กลับหน้าแรก
              </BackLink>
              <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
                <div className="min-w-0">
                  <ProjectsHeading as="h1" />
                </div>
                {groups.length > 1 ? (
                  <nav aria-label="ไปที่ปี" className="flex flex-wrap gap-2 pb-1">
                    {groups.map((group) => (
                      <a
                        key={group.year}
                        href={`#year-${group.year}`}
                        className="inline-flex h-9 items-center rounded-full px-4 text-sm text-r-text-2 tabular-nums ring-1 ring-r-text-2/20 transition-colors ring-inset hover:bg-r-pri/10 hover:text-r-text hover:ring-r-pri/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-r-acc"
                      >
                        {group.year || "อื่น ๆ"}
                      </a>
                    ))}
                  </nav>
                ) : null}
              </div>
              {groups.length === 0 ? (
                <p className="mt-10 text-sm text-r-text-3">ยังไม่มีโปรเจกต์</p>
              ) : (
                groups.map((group, index) => (
                  <section
                    key={group.year}
                    id={`year-${group.year}`}
                    aria-labelledby={`year-${group.year}-title`}
                    className={cn("scroll-mt-24", index === 0 ? "mt-10 sm:mt-12" : "mt-12 sm:mt-14")}
                  >
                    <div className="flex items-center gap-3.5 sm:gap-4">
                      <h2
                        id={`year-${group.year}-title`}
                        className="font-[family-name:var(--font-display)] text-[2.125rem] leading-none text-r-text tabular-nums sm:text-[3.25rem]"
                      >
                        {group.year || "อื่น ๆ"}
                      </h2>
                      <span className="text-sm text-r-text-3">{group.projects.length} โปรเจกต์</span>
                      <span aria-hidden className="r-hairline h-px flex-1" />
                    </div>
                    <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:mt-6 md:grid-cols-3 md:gap-5">
                      {group.projects.map((project) => (
                        <li key={project.id} className="h-full min-w-0">
                          <ProjectCardR project={project} data={mildRData} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>
          </section>
        )}
      </main>
      <Footer data={mildRData} />
      <BackToTop />
    </>
  );
}
