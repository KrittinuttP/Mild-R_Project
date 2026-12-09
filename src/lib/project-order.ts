import type { ProjectItem, ProjectStatus } from "@/types/vtuber";

/**
 * One order for projects everywhere (9 Dec): /projects, the home section and the
 * header menu (desktop + mobile) all list them the same way.
 */
const STATUS_ORDER: Record<ProjectStatus, number> = { upcoming: 0, active: 1, ended: 2 };

/** Coming soon first, then running, then finished; newer years first within each. */
export function sortProjects(projects: ProjectItem[]): ProjectItem[] {
  return [...projects].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (b.year ?? 0) - (a.year ?? 0)
  );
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

/** The order of the /projects page as one list (year groups one after another). */
export function orderedProjects(projects: ProjectItem[]): ProjectItem[] {
  return groupProjectsByYear(projects).flatMap((group) => group.projects);
}
