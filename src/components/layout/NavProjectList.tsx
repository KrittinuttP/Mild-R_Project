"use client";

import type { MouseEvent } from "react";
import Link from "next/link";

import { categoryOf, ProjectCover } from "@/components/projects/ProjectCover";
import { orderedProjects } from "@/lib/project-order";
import { cn } from "@/lib/utils";
import type { ProjectItem, VtuberProfile } from "@/types/vtuber";

type NavProject = {
  project: ProjectItem;
  title: string;
  href: string;
  /** Line under the title: what is happening now, or what the project is. */
  meta: string;
  /** Pink = open now (with glow) · soft pink = coming soon · none = released / ended. */
  dot: "open" | "soon" | null;
};

/** "6 Dec" in Bangkok time (dates stay in English). */
export function shortDate(iso: string | undefined) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short" }).format(date);
}

/**
 * Active project taking submissions (a same-site "upload" CTA), e.g. HBD cards.
 * The menu only says so in the status line — no send button (4 Nov).
 */
function isOpenForSubmissions(project: ProjectItem) {
  if (project.status !== "active") return false;
  return [project.cta, ...(project.ctas ?? [])].some((c) => c?.url.startsWith("/") && c.url.includes("upload"));
}

function navProject(project: ProjectItem, data: VtuberProfile): NavProject {
  const category = project.category.toLowerCase();
  const open = isOpenForSubmissions(project);
  // Projects go by their own name (e.g. "Mild-R: Sherlock Sweetie"), never the Thai one on its own.
  const title = category === "hbd" && project.year ? `HBD ${project.year}` : project.title;
  const kind = [categoryOf(project).label, project.year].filter(Boolean).join(" · ");

  let meta = kind;
  let dot: NavProject["dot"] = null;
  if (open) {
    meta = category === "hbd" ? "เปิดรับการ์ดอวยพร" : "เปิดรับแล้ว";
    dot = "open";
  } else if (project.status === "upcoming") {
    const date = category === "cafe" ? shortDate(data.cafe.dispatch?.schedule?.startsAt) : null;
    meta = date ? `เร็ว ๆ นี้ · ${date}` : "เร็ว ๆ นี้";
    dot = "soon";
  }

  return { project, title, href: `/projects/${project.slug}`, meta, dot };
}

/** Same order as /projects and the home section (9 Dec): newest year first, then coming soon → running → ended. */
/** How many projects the header menus show (desktop dropdown and mobile menu). */
export const NAV_PROJECT_LIMIT = 4;

export function navProjects(data: VtuberProfile): NavProject[] {
  return orderedProjects(data.projects).map((project) => navProject(project, data));
}

/** Same picture as the project card (9 Dec): `ProjectCover`, 16:9, at menu size. */
function Thumb({ project, height }: { project: ProjectItem; height: number }) {
  return (
    <span className="shrink-0" style={{ width: Math.round((height * 16) / 9) }} aria-hidden>
      <ProjectCover project={project} size="sm" className="w-full rounded-[7px]" />
    </span>
  );
}

type NavProjectListProps = {
  data: VtuberProfile;
  /** md = mobile menu (48px covers) · sm = desktop dropdown (44px). */
  size: "sm" | "md";
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
  className?: string;
};

/**
 * Projects in the header menu (desktop dropdown + mobile menu): cover · name · one line of
 * real status. No row arrows and no buttons — the whole row opens the project
 * (no "ส่ง Card" in the menu, 4 Nov).
 */
export function NavProjectList({ data, size, onNavigate, className }: NavProjectListProps) {
  // 11 Dec: the newest 4 only (same order as /projects); "ดูโปรเจกต์ทั้งหมด" opens the rest.
  const rows = navProjects(data).slice(0, NAV_PROJECT_LIMIT);
  const md = size === "md";
  return (
    <ul className={cn("flex flex-col gap-0.5", className)}>
      {rows.map((row) => (
        <li
          key={row.project.id}
          className={cn(
            "relative flex items-center gap-3 rounded-xl py-2 transition-colors hover:bg-r-text-2/8 has-[a:active]:bg-r-text-2/12",
            md ? "-mx-2.5 px-2.5" : "px-2.5"
          )}
        >
          <Thumb project={row.project} height={md ? 48 : 44} />
          <div className="min-w-0 flex-1">
            <Link
              href={row.href}
              onClick={(event) => onNavigate(event, row.href)}
              className={cn(
                "block truncate font-medium text-r-text outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-r-acc focus-visible:after:outline-solid",
                md ? "text-[15px]" : "text-sm"
              )}
            >
              {row.title}
            </Link>
            <span className={cn("mt-0.5 flex items-center gap-1.5 text-xs", row.dot ? "text-r-text-2/85" : "text-r-text-2/70")}>
              {row.dot ? (
                <span
                  className={cn(
                    "size-[7px] shrink-0 rounded-full",
                    row.dot === "open"
                      ? "bg-r-pri shadow-[0_0_0_3px_color-mix(in_srgb,var(--r-pri)_22%,transparent)]"
                      : "bg-r-text-2"
                  )}
                  aria-hidden
                />
              ) : null}
              <span className="truncate">{row.meta}</span>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
