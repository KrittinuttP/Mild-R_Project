import { BookOpen, Cake, Coffee, Gamepad2, Music2, type LucideIcon } from "lucide-react";

import { ProtectedImage } from "@/components/media/ProtectedImage";
import { cn } from "@/lib/utils";
import type { ProjectItem } from "@/types/vtuber";

/** Category tags in English everywhere (9 Dec): cards, header menu, project pages. */
const CATEGORY: Record<string, { label: string; icon: LucideIcon }> = {
  hbd: { label: "Birthday", icon: Cake },
  cafe: { label: "Cafe", icon: Coffee },
  fansong: { label: "Fansong", icon: Music2 },
  mv: { label: "Fansong", icon: Music2 },
  game: { label: "Game", icon: Gamepad2 },
  webtoon: { label: "Comic", icon: BookOpen },
};
export const categoryOf = (project: ProjectItem) =>
  CATEGORY[project.category.toLowerCase()] ?? { label: project.category, icon: Music2 };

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

