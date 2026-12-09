import Link from "next/link";
import { ArrowRight, ArrowUpRight, Info, UserRound } from "lucide-react";
import type { ReactNode } from "react";

import { THAI_BREAK, ThaiPhrases } from "@/components/common/ThaiPhrases";
import { BackLink } from "@/components/layout/BackLink";
import { ProtectedImage } from "@/components/media/ProtectedImage";
import { ProjectPlaylist, type ProjectPlaylistTrack } from "@/components/projects/ProjectPlaylist";
import { categoryOf, ProjectCover, relatedProjects, whenLine } from "@/components/sections/Projects";
import {
  R_BODY_CLASS,
  R_CTA_OUTLINE_CLASS,
  R_CTA_PRIMARY_CLASS,
  R_EYEBROW_CLASS,
  R_H1_CLASS,
  R_H2_CLASS,
} from "@/lib/site-ui";
import { getYoutubeVideoId } from "@/lib/youtube";
import { cn } from "@/lib/utils";
import type { ProjectCta, ProjectFull, ProjectItem, VtuberProfile } from "@/types/vtuber";

/** Copy with `|` markers wraps only at those (see `ThaiPhrases`); plain copy renders as is. */
function phrased(text: string) {
  return text.includes(THAI_BREAK) ? <ThaiPhrases text={text} /> : text;
}

const isExternal = (url: string) => url.startsWith("http");
const linkProps = (url: string) =>
  isExternal(url) ? { target: "_blank", rel: "noopener noreferrer" } : {};

/**
 * Long text inside a teaser box (story, lyrics, credits) scrolls in a 320px box instead of being cut
 * (8 Dec: นายท่านเลือก "สกอได้"). The bottom fade sits over empty padding, so the last line is clear
 * once scrolled to the end; Tab focuses the box for keyboard scrolling.
 */
function ScrollText({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className={cn(
        "max-h-80 overflow-y-auto pr-2 pb-10 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)] [scrollbar-color:color-mix(in_srgb,var(--r-pri)_45%,transparent)_transparent] [scrollbar-width:thin] focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-r-acc",
        className
      )}
    >
      {children}
    </div>
  );
}

function TeaserBox({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl bg-(--r-surface) p-5 ring-1 ring-r-line ring-inset sm:rounded-3xl sm:p-6", className)}>
      <h2 className="text-[0.8125rem] font-medium text-r-text-2">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function ActionButton({ action, primary }: { action: ProjectCta; primary: boolean }) {
  return (
    <Link href={action.url} {...linkProps(action.url)} className={primary ? R_CTA_PRIMARY_CLASS : R_CTA_OUTLINE_CLASS}>
      {action.label}
      {isExternal(action.url) ? <ArrowUpRight aria-hidden className="size-4 opacity-80" /> : <ArrowRight aria-hidden className="size-4 opacity-80" />}
    </Link>
  );
}

type ProjectDetailProps = {
  project: ProjectItem;
  /** Whole site data — for the "โปรเจกต์อื่น" rows. */
  data: VtuberProfile;
};

/**
 * Project page (8 Dec · design C — same shell for every type): back → hero (16:9 media + info,
 * blurred-cover backdrop) → facts strip → teaser boxes → "ดูแบบเต็ม" card → other projects.
 * Every page is a teaser for the full thing (YouTube / game files / webtoon site / cafe page);
 * each block shows only when its data exists.
 */
export function ProjectDetail({ project, data }: ProjectDetailProps) {
  const categoryKey = project.category.toLowerCase();
  // Same English tag as the cards and the header menu (ProjectCover · 9 Dec).
  const { label: categoryLabel, icon: CategoryIcon } = categoryOf(project);

  const mainVideoId = getYoutubeVideoId(project.youtubeUrl);
  const moreVideos = project.moreVideos ?? [];
  // Playlist in the "ดูแบบเต็ม" card: the main clip is named after the category ("Fansong"), then the other versions.
  const tracks: ProjectPlaylistTrack[] = mainVideoId
    ? [
        { label: categoryLabel, videoId: mainVideoId },
        ...moreVideos.flatMap((video) => {
          const videoId = getYoutubeVideoId(video.url);
          return videoId ? [{ label: video.label, videoId }] : [];
        }),
      ]
    : [];

  const facts = project.facts ?? [];
  const cast = project.cast ?? [];
  const teaserCards = project.teaserCards ?? [];
  const credits = project.credits ?? [];
  const verses = (project.lyrics ?? "").split(/\n\s*\n/).map((verse) => verse.trim()).filter(Boolean);
  const hasStory = project.body.length > 0 || Boolean(project.notice);
  // Song projects (every fansong / mv) share one template: the "ดูแบบเต็ม" card is a Playlist built from
  // `youtubeUrl` + `moreVideos`, and the hero button jumps to it. A project's own `cta` / `full` still win.
  const isSong = categoryKey === "fansong" || categoryKey === "mv";
  const full: ProjectFull | undefined =
    project.full ??
    (isSong
      ? {
          eyebrow: "Playlist",
          title: "ฟังเพลง",
          sub: tracks.length > 0 ? tracks.map((track) => track.label).join(" · ") : undefined,
          actions: project.youtubeUrl ? [{ label: "เปิด YouTube", url: project.youtubeUrl }] : [],
        }
      : undefined);
  const fullActions = full?.actions ?? [];
  // Button rule: the hero button is what a fan can do now (or a jump to the "full" card that holds it);
  // the "full" card never repeats the hero's destination, it is the other path (e.g. cafe → follow on X).
  const heroCta: ProjectCta | undefined =
    project.cta ?? (isSong && tracks.length > 0 ? { label: "ฟังเพลง", url: "#full" } : undefined);
  const others = relatedProjects(project, data.projects);

  const boxes: ReactNode[] = [];
  if (hasStory) {
    boxes.push(
      <TeaserBox key="story" title={project.bodyTitle ?? "เกี่ยวกับโปรเจกต์"}>
        {project.body.length > 0 ? (
          <ScrollText label={project.bodyTitle ?? "เกี่ยวกับโปรเจกต์"} className="space-y-3">
            {project.body.map((paragraph) => (
              <p key={paragraph.slice(0, 24)} className="text-[0.9375rem] leading-[1.85] text-r-text-2">
                {phrased(paragraph)}
              </p>
            ))}
          </ScrollText>
        ) : null}
        {project.notice ? (
          <p className="mt-3 inline-flex items-start gap-2.5 rounded-xl bg-r-acc/8 px-3.5 py-2 text-sm leading-relaxed text-r-text ring-1 ring-r-acc/30 ring-inset">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-r-acc" />
            {project.notice}
          </p>
        ) : null}
      </TeaserBox>
    );
  }
  if (cast.length > 0) {
    boxes.push(
      <TeaserBox key="cast" title="ตัวละคร">
        {/* Round head-and-shoulders portraits, one row of 4 on every screen (8 Dec · canvas C) */}
        <ul className="grid grid-cols-4 gap-2 sm:gap-3">
          {cast.map((member) => (
            <li key={member.name} className="min-w-0 text-center">
              <span className="relative mx-auto block aspect-square w-full max-w-24 overflow-hidden rounded-full bg-[radial-gradient(90%_80%_at_50%_30%,color-mix(in_srgb,var(--r-pri)_28%,transparent),color-mix(in_srgb,var(--r-acc)_8%,transparent)_75%)] ring-1 ring-r-pri/25 ring-inset">
                {member.image ? (
                  <ProtectedImage src={member.image} alt={member.name} loading="lazy" className="absolute inset-0 size-full scale-110 object-cover" />
                ) : (
                  // The player character has no art — an icon, not a stand-in face.
                  <UserRound aria-hidden className="absolute top-1/2 left-1/2 size-[40%] -translate-x-1/2 -translate-y-1/2 text-r-text-2/60" strokeWidth={1.4} />
                )}
              </span>
              <span className="mt-2 block truncate text-sm text-r-text sm:text-[0.9375rem]">{member.name}</span>
              {member.role ? <span className="mt-0.5 block text-[0.6875rem] leading-snug text-r-text-3 sm:text-xs">{member.role}</span> : null}
            </li>
          ))}
        </ul>
      </TeaserBox>
    );
  }
  if (verses.length > 0) {
    boxes.push(
      <TeaserBox key="lyrics" title="เนื้อเพลง">
        <ScrollText label="เนื้อเพลงทั้งหมด" className="space-y-5">
          {verses.map((verse, index) => (
            // index key: choruses repeat word for word, and the list never reorders
            <p key={index} className="whitespace-pre-line text-[0.9375rem] leading-[1.9] text-r-text-2">
              {verse}
            </p>
          ))}
        </ScrollText>
      </TeaserBox>
    );
  }
  if (credits.length > 0) {
    boxes.push(
      <TeaserBox key="credits" title="เครดิต">
        <ScrollText label="เครดิตทั้งหมด">
          <dl className="flex flex-col">
            {credits.map((credit) => (
              <div key={credit.role} className="py-2.5 shadow-[inset_0_-1px_0_var(--r-line)] first:pt-0 last:shadow-none">
                <dt className="text-[0.8125rem] text-r-text-3">{credit.role}</dt>
                <dd className="mt-0.5 text-[0.9375rem] leading-relaxed text-r-text">{credit.names}</dd>
              </div>
            ))}
          </dl>
        </ScrollText>
      </TeaserBox>
    );
  }

  return (
    <article className="relative isolate">
      {/* Blurred cover behind the hero */}
      {project.cover ? (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] overflow-hidden [mask-image:linear-gradient(to_bottom,black,transparent)]">
          <ProtectedImage src={project.cover} alt="" className="size-full scale-110 object-cover opacity-25 blur-3xl" />
        </div>
      ) : null}

      <div className="mx-auto max-w-6xl px-5 pb-24 pt-28 sm:px-10 sm:pt-32 lg:px-16">
        <BackLink href="/projects">โปรเจกต์ทั้งหมด</BackLink>

        {/* Hero: the cover (songs too — the clips play in the "ดูแบบเต็ม" playlist), left of the info from lg up */}
        <div className="mt-8 grid gap-7 lg:mt-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-[radial-gradient(110%_90%_at_50%_40%,color-mix(in_srgb,var(--r-pri)_30%,transparent),color-mix(in_srgb,var(--r-pri)_6%,transparent)_55%,rgb(255_255_255/0.02)_80%)] ring-1 ring-r-line shadow-[0_24px_60px_rgba(0,0,0,0.35)] sm:rounded-3xl">
            {project.cover ? (
              <ProtectedImage src={project.cover} alt={project.title} className="h-full w-full object-cover object-top" />
            ) : (
              // No cover yet: icon + name on the pink wash, no project image.
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center text-r-text-2/80">
                <CategoryIcon aria-hidden className="size-12" strokeWidth={1.4} />
                <span className="font-[family-name:var(--font-display)] text-2xl text-r-text sm:text-3xl">{project.title}</span>
              </div>
            )}
          </div>

          <div>
            <p className={R_EYEBROW_CLASS}>{[categoryLabel, project.year].filter(Boolean).join(" · ")}</p>
            <h1 className={cn("mt-4", R_H1_CLASS)}>{project.title}</h1>
            {project.titleLocal ? <p className="mt-2 text-lg text-r-text-2 sm:text-xl">{project.titleLocal}</p> : null}
            <p className={cn("mt-4 max-w-xl", R_BODY_CLASS, "sm:text-base")}>{phrased(project.summary)}</p>
            {heroCta ? (
              <div className="mt-7">
                <ActionButton action={heroCta} primary />
              </div>
            ) : null}
          </div>
        </div>

        {facts.length > 0 ? (
          <dl
            className={cn(
              "mt-10 grid grid-cols-2 overflow-hidden rounded-2xl bg-(--r-surface) ring-1 ring-r-line ring-inset sm:mt-12 sm:rounded-3xl",
              facts.length >= 3 && "md:grid-cols-3"
            )}
          >
            {facts.map((fact, index) => (
              <div
                key={fact.label}
                className={cn(
                  "px-4 py-4 sm:px-7 sm:py-5",
                  index > 0 && "shadow-[inset_1px_0_0_var(--r-line)]",
                  // phones: 2 per row — the 3rd starts a new row and spans it, with a top line instead
                  facts.length === 3 && index === 2 && "col-span-2 shadow-[inset_0_1px_0_var(--r-line)] md:col-span-1 md:shadow-[inset_1px_0_0_var(--r-line)]"
                )}
              >
                <dt className="text-[0.8125rem] text-r-text-3">{fact.label}</dt>
                <dd className="mt-1 text-[0.9375rem] text-r-text sm:text-base">{phrased(fact.value)}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {boxes.length > 0 ? (
          // 40px under the fact strip, the same step as the other sections of the page
          <div className={cn("mt-10 grid gap-4 sm:gap-5", boxes.length > 1 && "md:grid-cols-2")}>{boxes}</div>
        ) : null}

        {teaserCards.length > 0 ? (
          <section className="mt-10 sm:mt-12" aria-labelledby="project-teaser-cards">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="project-teaser-cards" className={cn(R_H2_CLASS, "text-2xl md:text-[1.75rem]")}>
                {project.teaserCardsTitle ?? "ไฮไลต์"}
              </h2>
              {project.teaserCardsNote ? <p className="text-sm text-r-text-3">{project.teaserCardsNote}</p> : null}
            </div>
            <ul
              className={cn(
                "mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4",
                // 4 cards (cafe) → 4 across; 3 → 3; 2 (HBD) → 2 across, so the row is never half empty.
                teaserCards.length >= 4 ? "lg:grid-cols-4" : teaserCards.length === 3 && "lg:grid-cols-3"
              )}
            >
              {teaserCards.map((card) => (
                <li key={card.title} className="r-card flex flex-col rounded-2xl p-5">
                  <h3 className="text-base font-medium text-r-text">{card.title}</h3>
                  <p className="mt-2 flex-1 text-[0.875rem] leading-relaxed text-r-text-2">{phrased(card.text)}</p>
                  {card.tag ? (
                    <span className="mt-4 inline-flex h-6 self-start items-center rounded-full bg-r-acc/12 px-2.5 text-xs text-r-acc ring-1 ring-r-acc/30 ring-inset">
                      {card.tag}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {full ? (
          <section
            id="full"
            aria-labelledby="project-full"
            className="mt-10 scroll-mt-28 overflow-hidden rounded-3xl bg-[linear-gradient(120deg,color-mix(in_srgb,var(--r-pri)_22%,transparent),color-mix(in_srgb,var(--r-acc)_12%,transparent))] p-6 ring-1 ring-r-pri/30 ring-inset sm:mt-12 sm:p-8"
          >
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-r-bg/50 text-r-pri-hover ring-1 ring-r-pri/30 ring-inset">
                  <CategoryIcon aria-hidden className="size-6" strokeWidth={1.6} />
                </span>
                <div>
                  <p className={cn(R_EYEBROW_CLASS, "tracking-[0.06em]")}>{full.eyebrow ?? "ดูแบบเต็ม"}</p>
                  <h2 id="project-full" className="mt-2 font-[family-name:var(--font-display)] text-2xl leading-snug text-r-text sm:text-[1.75rem]">
                    {full.title}
                  </h2>
                  {full.sub ? <p className="mt-1.5 text-sm text-r-text-2">{full.sub}</p> : null}
                </div>
              </div>
              {fullActions.length > 0 ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center lg:shrink-0 lg:justify-end">
                  {fullActions.slice(0, 2).map((action, index) => (
                    // With a playlist below, its pink play button is the main action — the links stay outline.
                    <ActionButton key={action.url + action.label} action={action} primary={index === 0 && tracks.length === 0} />
                  ))}
                  {fullActions.slice(2).map((action) => (
                    <Link
                      key={action.url + action.label}
                      href={action.url}
                      {...linkProps(action.url)}
                      className="inline-flex items-center justify-center gap-1.5 px-2 text-sm text-r-pri-hover hover:text-r-text"
                    >
                      {action.label}
                      <ArrowUpRight aria-hidden className="size-3.5" />
                    </Link>
                  ))}
                </div>
              ) : (
                <button type="button" disabled className={cn(R_CTA_PRIMARY_CLASS, "lg:shrink-0")}>
                  เร็ว ๆ นี้
                </button>
              )}
            </div>
            {tracks.length > 0 ? (
              <div className="mt-6">
                <ProjectPlaylist title={project.title} tracks={tracks} />
              </div>
            ) : null}
          </section>
        ) : null}

        {others.length > 0 ? (
          <section className="mt-16 sm:mt-20" aria-labelledby="project-others">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="project-others" className={cn(R_H2_CLASS, "text-2xl md:text-[1.75rem]")}>
                โปรเจกต์อื่น
              </h2>
              <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-r-pri-hover hover:text-r-text">
                ดูทั้งหมด
                <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            </div>
            <ul className="mt-5 grid gap-2.5 md:grid-cols-3 md:gap-4">
              {others.map((item) => {
                const meta = [categoryOf(item).label, whenLine(item, data)].filter(Boolean).join(" · ");
                return (
                  <li key={item.id} className="min-w-0">
                    <Link
                      href={`/projects/${item.slug}`}
                      className="flex items-center gap-3.5 rounded-2xl p-2.5 pr-4 ring-1 ring-r-line ring-inset transition-colors hover:bg-r-pri/8 hover:ring-r-pri/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-r-acc"
                    >
                      <ProjectCover project={item} size="sm" className="w-24 shrink-0 rounded-xl" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.9375rem] text-r-text">{item.title}</span>
                        <span className="mt-0.5 block truncate text-[0.8125rem] text-r-text-3">{meta}</span>
                      </span>
                      <ArrowRight aria-hidden className="size-4 shrink-0 text-r-pri-hover" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>
    </article>
  );
}
