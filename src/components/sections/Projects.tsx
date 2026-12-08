import Link from "next/link";
import { ArrowRight, BookOpen, Cake, Coffee, Gamepad2, Music2, type LucideIcon } from "lucide-react";

import { ScrollReveal } from "@/components/animations/ScrollReveal";
import { Section } from "@/components/common/Section";
import { SectionHeader } from "@/components/common/SectionHeader";
import { stripThaiBreaks } from "@/components/common/ThaiPhrases";
import { ProtectedImage } from "@/components/media/ProtectedImage";
import { ProjectsComingSoonBox, ProjectsHeading } from "@/components/projects/ProjectsComingSoon";
import { PROJECTS_COMING_SOON } from "@/lib/site-flags";
import { R_CTA_OUTLINE_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";
import { getYoutubeVideoId } from "@/lib/youtube";
import type { ProjectItem, ProjectStatus, VtuberProfile } from "@/types/vtuber";

type ProjectsProps = {
  data: VtuberProfile;
};

const STATUS_ORDER: Record<ProjectStatus, number> = { upcoming: 0, active: 1, ended: 2 };

const CATEGORY: Record<string, { label: string; icon: LucideIcon }> = {
  hbd: { label: "วันเกิด", icon: Cake },
  cafe: { label: "คาเฟ่", icon: Coffee },
  fansong: { label: "Fansong", icon: Music2 },
  mv: { label: "Fansong", icon: Music2 },
  game: { label: "เกม", icon: Gamepad2 },
  webtoon: { label: "การ์ตูน", icon: BookOpen },
};
export const categoryOf = (project: ProjectItem) =>
  CATEGORY[project.category.toLowerCase()] ?? { label: project.category, icon: Music2 };

/** "6 Dec" / "19 May 2024" (dates stay in English). */
function enDate(iso: string | undefined, withYear: boolean) {
  const ymd = iso?.slice(0, 10);
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** One date line per project, from the data it belongs to (cafe: opening day only — no pre-order dates). */
export function whenLine(project: ProjectItem, data: VtuberProfile): string | null {
  const year = project.year ? String(project.year) : null;
  switch (project.category.toLowerCase()) {
    case "cafe": {
      const open = enDate(data.cafe.dispatch?.schedule?.startsAt, false);
      return open ? `เปิด ${open}` : year;
    }
    case "hbd":
      return data.basic.birthdayLabel ?? year;
    case "fansong":
    case "mv": {
      const song = data.basic.originalSong;
      const same = song?.url && project.youtubeUrl && getYoutubeVideoId(song.url) === getYoutubeVideoId(project.youtubeUrl);
      const date = same ? enDate(song.releasedAt, true) : null;
      // Other fansongs (e.g. My's Mild 2024): the year, like the rest.
      return date ? `MV · ${date}` : year;
    }
    default:
      return year;
  }
}

/**
 * Card cover, 16:9 everywhere (8 Dec · design B+A). No cover yet: the category icon on the
 * pink wash, plus the project name on the big card, so it never reads as a broken image.
 */
export function ProjectCover({
  project,
  size,
  className,
}: {
  project: ProjectItem;
  /** lg = tablet/desktop card · sm = phone row thumb */
  size: "lg" | "sm";
  className?: string;
}) {
  const { icon: Icon } = categoryOf(project);
  const soon = project.status === "upcoming";
  return (
    <div
      className={cn(
        "relative aspect-video overflow-hidden bg-[radial-gradient(120%_95%_at_50%_40%,color-mix(in_srgb,var(--r-pri)_26%,transparent),color-mix(in_srgb,var(--r-pri)_6%,transparent)_55%,rgb(255_255_255/0.02)_80%)] ring-1 ring-r-text-2/15 ring-inset",
        className
      )}
    >
      {project.cover ? (
        <ProtectedImage
          src={project.cover}
          alt=""
          loading="lazy"
          className={cn(
            "absolute inset-0 size-full object-top",
            project.cover.endsWith(".svg") || project.cover.includes("/kv/") ? "object-contain" : "object-cover"
          )}
        />
      ) : size === "lg" ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-4 text-center text-r-text-2/85">
          <Icon aria-hidden className="size-8" strokeWidth={1.6} />
          <span className="font-[family-name:var(--font-display)] text-xl text-r-text">{project.title}</span>
          {soon ? (
            <span className="rounded-full bg-r-acc/14 px-2.5 py-0.5 text-xs text-r-acc ring-1 ring-r-acc/35 ring-inset">เร็ว ๆ นี้</span>
          ) : null}
        </span>
      ) : (
        <Icon aria-hidden className="absolute top-1/2 left-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-r-text-2/80" strokeWidth={1.7} />
      )}
    </div>
  );
}

/** Project card (home · /projects · "โปรเจกต์อื่น"): the whole card opens the project page. */
export function ProjectCardR({ project, data }: { project: ProjectItem; data: VtuberProfile }) {
  const category = categoryOf(project);
  const Icon = category.icon;
  const when = whenLine(project, data);
  const href = `/projects/${project.slug}`;
  // "Not out yet": coming soon with nothing to open (no CTA) — muted action, "เร็ว ๆ นี้" instead of a bare year.
  const soon = project.status === "upcoming" && !project.cta;
  const whenText = soon && (!when || when === String(project.year)) ? "เร็ว ๆ นี้" : when;
  const action = project.cardAction ?? "ดูรายละเอียด";
  const blurb = [project.titleLocal, project.summary && stripThaiBreaks(project.summary)].filter(Boolean).join(" · ");

  return (
    <article className="relative r-card h-full rounded-2xl p-3 md:flex md:flex-col md:rounded-3xl md:px-2.5 md:pt-2.5 md:pb-5">
      {/* phones: thumb left · text right */}
      <div className="flex gap-3.5 md:hidden">
        <ProjectCover project={project} size="sm" className="w-[124px] shrink-0 self-start rounded-xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="text-base leading-[1.35] text-r-text">
            <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
              {project.title}
            </Link>
          </h3>
          <p className="text-[0.78125rem] text-r-text-2">
            {[category.label, whenText].filter(Boolean).join(" · ")}
          </p>
          <p className={cn("mt-1 inline-flex items-center gap-1 text-[0.84375rem] font-medium", soon ? "text-r-text-3" : "text-r-pri-hover")}>
            {action}
            <ArrowRight aria-hidden className="size-3.5" />
          </p>
        </div>
      </div>

      {/* tablet + desktop: cover on top */}
      <div className="hidden md:flex md:flex-1 md:flex-col">
        <ProjectCover project={project} size="lg" className="rounded-2xl" />
        <div className="flex flex-1 flex-col px-2 pt-4">
          <p className="flex items-center gap-[7px] text-[0.8125rem] text-r-text-2">
            <Icon aria-hidden className="size-3.5" />
            {category.label}
            {when ? <span className="text-r-text-3">· {when}</span> : null}
          </p>
          <h3 className="mt-2 font-[family-name:var(--font-display)] text-lg leading-[1.4] text-r-text">
            <Link href={href} className="after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none">
              {project.title}
            </Link>
          </h3>
          {blurb ? <p className="mt-1 line-clamp-2 text-[0.8125rem] leading-[1.6] text-r-text-3">{blurb}</p> : null}
          <p className={cn("mt-auto inline-flex items-center gap-1.5 pt-3 text-sm font-medium", soon ? "text-r-text-3" : "text-r-pri-hover")}>
            {action}
            <ArrowRight aria-hidden className="size-3.5" />
          </p>
        </div>
      </div>
    </article>
  );
}

/** Coming soon first, then running, then finished; newer years first within each. */
export function sortProjects(projects: ProjectItem[]): ProjectItem[] {
  return [...projects].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (b.year ?? 0) - (a.year ?? 0)
  );
}

/** Theme families for "โปรเจกต์อื่น": songs, stories you play or read, and birthday events. */
const THEME: Record<string, string> = { fansong: "music", mv: "music", game: "story", webtoon: "story", cafe: "event", hbd: "event" };
const themeOf = (project: ProjectItem) => THEME[project.category.toLowerCase()] ?? project.category.toLowerCase();

/**
 * "โปรเจกต์อื่น" (8 Dec): same year or same theme first (both = top), then the rest by how close
 * the year is; ties keep the `sortProjects` order.
 */
export function relatedProjects(project: ProjectItem, projects: ProjectItem[], count = 3): ProjectItem[] {
  const score = (item: ProjectItem) =>
    (item.year != null && item.year === project.year ? 2 : 0) + (themeOf(item) === themeOf(project) ? 2 : 0);
  const yearGap = (item: ProjectItem) => Math.abs((item.year ?? 0) - (project.year ?? 0));
  return sortProjects(projects.filter((item) => item.id !== project.id))
    .map((item, order) => ({ item, order }))
    .sort((a, b) => score(b.item) - score(a.item) || yearGap(a.item) - yearGap(b.item) || a.order - b.order)
    .slice(0, count)
    .map(({ item }) => item);
}

export type ProjectYearGroup = { year: number; projects: ProjectItem[] };

/** Newest year first; inside a year, the `sortProjects` order. Projects with no year go last (year 0). */
export function groupProjectsByYear(projects: ProjectItem[]): ProjectYearGroup[] {
  const groups = new Map<number, ProjectItem[]>();
  for (const project of sortProjects(projects)) {
    const year = project.year ?? 0;
    groups.set(year, [...(groups.get(year) ?? []), project]);
  }
  return [...groups.entries()].sort(([a], [b]) => b - a).map(([year, list]) => ({ year, projects: list }));
}

function AllProjectsLink({ className }: { className?: string }) {
  return (
    <Link href="/projects" className={cn(R_CTA_OUTLINE_CLASS, className)}>
      ดูโปรเจกต์ทั้งหมด
      <ArrowRight aria-hidden className="size-3.5" />
    </Link>
  );
}

/** Home · โปรเจกต์แฟนคลับ (8 Dec · design B): the newest year's cards, then small links to earlier years. */
export function Projects({ data }: ProjectsProps) {
  if (PROJECTS_COMING_SOON) {
    return (
      <Section id="projects">
        <ScrollReveal>
          <ProjectsHeading />
        </ScrollReveal>
        <ScrollReveal>
          <ProjectsComingSoonBox className="mt-8 sm:mt-10" />
        </ScrollReveal>
      </Section>
    );
  }
  if (data.projects.length === 0) return null;

  const [latest, ...earlier] = groupProjectsByYear(data.projects);
  const earlierProjects = earlier.flatMap((group) => group.projects);

  return (
    <Section id="projects">
      <ScrollReveal>
        <SectionHeader
          eyebrow="Fan Projects"
          title="โปรเจกต์แฟนคลับ"
          description={<span className="text-r-text-3">โปรเจกต์ที่{data.fan.fanName}ทำให้ {data.basic.name}</span>}
          action={<AllProjectsLink className="hidden md:inline-flex" />}
        />
      </ScrollReveal>

      <ScrollReveal className="mt-6 md:mt-8">
        {latest.year ? (
          <div className="flex items-center gap-3.5">
            <h3 className="font-[family-name:var(--font-display)] text-2xl leading-none text-r-text tabular-nums md:text-[1.875rem]">
              {latest.year}
            </h3>
            <span aria-hidden className="r-hairline h-px flex-1" />
          </div>
        ) : null}
        <ul className="mt-4 grid grid-cols-1 gap-2.5 md:mt-5 md:grid-cols-3 md:gap-5">
          {latest.projects.map((project) => (
            <li key={project.id} className="h-full min-w-0">
              <ProjectCardR project={project} data={data} />
            </li>
          ))}
        </ul>
      </ScrollReveal>

      {earlierProjects.length > 0 ? (
        <ScrollReveal className="mt-6 flex flex-wrap items-center gap-2.5 md:mt-7">
          <span className="mr-1 text-sm text-r-text-3">ปีก่อน ๆ</span>
          {earlierProjects.map((project) => (
            <Link
              key={project.id}
              href={`/projects/${project.slug}`}
              className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm text-r-text ring-1 ring-r-text-2/20 transition-colors ring-inset hover:bg-r-pri/10 hover:ring-r-pri/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-r-acc"
            >
              {project.title}
              {project.year ? <span className="text-r-text-3 tabular-nums">{project.year}</span> : null}
            </Link>
          ))}
        </ScrollReveal>
      ) : null}

      <AllProjectsLink className="mt-6 md:hidden" />
    </Section>
  );
}
