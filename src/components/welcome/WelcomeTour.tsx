import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import { THAI_BREAK, ThaiPhrases } from "@/components/common/ThaiPhrases";
import welcome from "@/data/mild-r/welcome.json";
import { R_CTA_OUTLINE_CLASS, R_CTA_PRIMARY_CLASS, R_EYEBROW_CLASS, R_H2_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";
import { WELCOME_ENTER_HREF } from "@/lib/welcome-gate";
import type { VtuberProfile } from "@/types/vtuber";

type Page = (typeof welcome.pages)[number] | (typeof welcome.highlights)[number];

/** Copy with `|` markers wraps only at those (see `ThaiPhrases`). */
const phrased = (text: string) => (text.includes(THAI_BREAK) ? <ThaiPhrases text={text} /> : text);

/** Screenshots of the site itself (canvas page F, 11 Dec): 800×480 desktop, 390×844 mobile. */
const shot = (key: string, size: "desktop" | "mobile") => `/assets/welcome/${key}-${size}.webp`;

/** Window bar of the desktop browser frame. */
function BrowserBar({ path }: { path: string }) {
  return (
    <span aria-hidden className="flex h-7 items-center gap-1.5 bg-r-text/[0.06] px-3">
      <span className="size-2 rounded-full bg-r-pri/80" />
      <span className="size-2 rounded-full bg-r-acc/70" />
      <span className="size-2 rounded-full bg-r-text-2/40" />
      <span className="ml-3 rounded-full bg-r-text/[0.08] px-2.5 py-0.5 text-[11px] leading-none text-r-text-2">{path}</span>
    </span>
  );
}

function BrowserFrame({ path, children, className }: { path: string; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "block overflow-hidden rounded-xl bg-(--r-raised) shadow-[0_24px_60px_rgba(0,0,0,0.5)] ring-1 ring-r-text/12 ring-inset",
        className
      )}
    >
      <BrowserBar path={path} />
      {children}
    </span>
  );
}

function PhoneFrame({ src, className, priority }: { src: string; className?: string; priority?: boolean }) {
  return (
    <span className={cn("block rounded-[1.75rem] bg-(--r-raised) p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.55)] ring-1 ring-r-text/12 ring-inset", className)}>
      <span className="block overflow-hidden rounded-[1.375rem] bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" loading={priority ? "eager" : "lazy"} decoding="async" draggable={false} className="block aspect-[390/844] w-full object-cover object-top" />
      </span>
    </span>
  );
}

/** Six Moments for the Gallery card on wide screens (the archive page itself fades in, so no screenshot). */
function GalleryCollage({ data }: { data: VtuberProfile }) {
  const photos = data.gallery.slice(0, 6);
  return (
    <span className="grid aspect-[5/3] grid-cols-3 grid-rows-2 gap-1 bg-(--r-surface) p-1">
      {photos.map((photo) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={photo.id} src={photo.thumb ?? photo.src} alt="" loading="lazy" decoding="async" draggable={false} className="size-full rounded-md object-cover" />
      ))}
    </span>
  );
}

/**
 * Screenshot of a page: phone-sized crop below `md`, browser frame from `md` up.
 * One <picture>, so each screen downloads one file.
 */
function PageShot({ page, data, mobileHeight }: { page: Page; data: VtuberProfile; mobileHeight: string }) {
  const image = (
    <picture>
      {page.key === "gallery" ? null : <source media="(min-width: 768px)" srcSet={shot(page.key, "desktop")} />}
      <img
        src={shot(page.key, "mobile")}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className={cn("block w-full object-cover md:aspect-[5/3] md:h-auto md:object-top", page.key === "cafe" ? "object-top" : "object-[center_30%]", mobileHeight)}
      />
    </picture>
  );
  return (
    <>
      <span className="block overflow-hidden rounded-xl ring-1 ring-r-text/10 ring-inset md:hidden">{image}</span>
      <BrowserFrame path={page.path} className="hidden md:block">
        {page.key === "gallery" ? <GalleryCollage data={data} /> : image}
      </BrowserFrame>
    </>
  );
}

function HeroShots() {
  return (
    <>
      {/* Phones (below md): home in front, About and Socials behind */}
      <div className="relative mx-auto mt-8 h-[25rem] w-full max-w-sm md:hidden" aria-hidden>
        <PhoneFrame src={shot("about", "mobile")} className="absolute top-9 left-[3%] w-[37%] -rotate-[7deg] opacity-85" />
        <PhoneFrame src={shot("socials", "mobile")} className="absolute top-9 right-[3%] w-[37%] rotate-[7deg] opacity-85" />
        <PhoneFrame src={shot("home", "mobile")} priority className="absolute top-0 left-1/2 z-10 w-[49%] -translate-x-1/2" />
      </div>
      {/* Browser frames (md and up): home in front */}
      <div className="relative mx-auto hidden aspect-[64/47] w-full max-w-2xl md:block" aria-hidden>
        <BrowserFrame path="/#lore" className="absolute top-0 left-0 w-[64%] -rotate-3 opacity-90">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot("about", "desktop")} alt="" decoding="async" draggable={false} className="block aspect-[5/3] w-full object-cover object-top" />
        </BrowserFrame>
        <BrowserFrame path="/#socials" className="absolute top-[2%] right-0 w-[64%] rotate-3 opacity-90">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot("socials", "desktop")} alt="" decoding="async" draggable={false} className="block aspect-[5/3] w-full object-cover object-top" />
        </BrowserFrame>
        <BrowserFrame path="/" className="absolute top-[24%] left-[11%] z-10 w-[86%]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot("home", "desktop")} alt="" decoding="async" fetchPriority="high" draggable={false} className="block aspect-[5/3] w-full object-cover object-top" />
        </BrowserFrame>
      </div>
    </>
  );
}

function HighlightCard({ page, data }: { page: (typeof welcome.highlights)[number]; data: VtuberProfile }) {
  const cafe = page.key === "cafe";
  return (
    <article
      className={cn(
        "flex flex-col gap-4 rounded-3xl p-3.5 ring-1 ring-inset md:gap-6 md:p-7",
        cafe
          ? "bg-[linear-gradient(170deg,var(--color-cafe-felt),var(--color-cafe-void))] ring-cafe-gold/50"
          : "bg-[linear-gradient(170deg,color-mix(in_srgb,var(--r-pri)_24%,transparent),color-mix(in_srgb,var(--r-bg)_50%,transparent))] ring-r-pri/50"
      )}
    >
      <PageShot page={page} data={data} mobileHeight="h-60" />
      <div className="flex flex-col gap-4 px-1.5 pb-1.5 md:flex-row md:items-end md:justify-between md:gap-6 md:px-0 md:pb-0">
        <div className="min-w-0">
          <p className={cn(R_EYEBROW_CLASS, cafe && "text-cafe-gold")}>{page.eyebrow}</p>
          <h3 className="mt-2 font-[family-name:var(--font-display)] text-2xl leading-snug text-r-text md:text-[2rem]">{page.title}</h3>
          <p className={cn("mt-1.5 text-sm leading-relaxed md:text-base", cafe ? "text-cafe-gold-pale/90" : "text-r-text-2")}>{phrased(page.text)}</p>
        </div>
        <Link
          href={page.href}
          className={cn(
            cafe
              ? "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-cafe-gold px-6 text-[0.9375rem] font-semibold text-cafe-deep transition-colors hover:bg-cafe-gold-soft focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cafe-gold"
              : cn(R_CTA_PRIMARY_CLASS, "font-semibold"),
            "w-full shrink-0 whitespace-nowrap md:w-auto"
          )}
        >
          {page.cta}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </article>
  );
}

function PageCard({ page, data }: { page: (typeof welcome.pages)[number]; data: VtuberProfile }) {
  return (
    <Link
      href={page.href}
      className="group flex flex-col gap-2.5 rounded-2xl bg-r-text/[0.035] p-2 ring-1 ring-r-text-2/12 transition-colors ring-inset hover:ring-r-pri/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-r-acc md:gap-4 md:rounded-3xl md:p-5"
    >
      <PageShot page={page} data={data} mobileHeight="h-36" />
      <span className="flex flex-col gap-1 px-1 pb-1.5 md:gap-2 md:px-0.5">
        <span className={cn(R_EYEBROW_CLASS, "text-[0.625rem] md:text-xs")}>{page.eyebrow}</span>
        <span className="text-base text-r-text md:text-[1.375rem]">{page.title}</span>
        <span className="text-[0.8125rem] leading-relaxed text-r-text-2 md:text-sm">{phrased(page.text)}</span>
        <span className="mt-0.5 inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-r-pri md:text-sm">
          {page.cta}
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </span>
    </Link>
  );
}

/** /welcome — the site tour (design A, canvas page F · 11 Dec). */
export function WelcomeTour({ data }: { data: VtuberProfile }) {
  const { hero } = welcome;
  return (
    <>
      <section className="relative px-5 pt-24 pb-4 sm:px-10 sm:pt-28 lg:px-16">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[32rem] bg-[radial-gradient(ellipse_at_80%_0%,color-mix(in_srgb,var(--r-pri)_16%,transparent),transparent_55%),radial-gradient(ellipse_at_0%_10%,color-mix(in_srgb,var(--r-acc)_8%,transparent),transparent_50%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-12">
          <div>
            <p className={R_EYEBROW_CLASS}>{hero.eyebrow}</p>
            <h1 className="mt-4 font-[family-name:var(--font-display)] text-[2.5rem] leading-[1.15] text-r-text sm:text-5xl lg:text-[3.75rem]">
              {hero.title}
              <br />
              <span className="text-r-pri">{hero.accent}</span> {hero.titleEnd}
            </h1>
            <p className="mt-5 max-w-md text-[0.9375rem] leading-relaxed text-r-text-2 sm:text-lg">{phrased(hero.text)}</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                href={WELCOME_ENTER_HREF}
                className={cn(
                  R_CTA_PRIMARY_CLASS,
                  "h-14 text-base font-semibold shadow-[0_10px_30px_color-mix(in_srgb,var(--r-pri)_45%,transparent)] sm:w-56"
                )}
              >
                {hero.enter}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <a href="#tour" className={cn(R_CTA_OUTLINE_CLASS, "h-14 text-base font-semibold sm:w-56")}>
                {hero.explore}
                <ArrowDown className="size-4" aria-hidden />
              </a>
            </div>
          </div>
          <HeroShots />
        </div>
      </section>

      <section id="tour" aria-labelledby="welcome-highlight" className="scroll-mt-20 px-4 pt-12 sm:px-10 md:pt-20 lg:px-16">
        <div className="mx-auto max-w-6xl">
          <p className={cn(R_EYEBROW_CLASS, "px-1")}>{welcome.highlightEyebrow}</p>
          <h2 id="welcome-highlight" className={cn(R_H2_CLASS, "mt-2 px-1")}>
            {welcome.highlightTitle}
          </h2>
          <div className="mt-5 grid gap-4 md:mt-7 md:grid-cols-2 md:gap-6">
            {welcome.highlights.map((page) => (
              <HighlightCard key={page.key} page={page} data={data} />
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="welcome-explore" className="px-4 pt-14 pb-24 sm:px-10 md:pt-20 lg:px-16">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-1">
            <div>
              <p className={R_EYEBROW_CLASS}>{welcome.exploreEyebrow}</p>
              <h2 id="welcome-explore" className={cn(R_H2_CLASS, "mt-2")}>
                {welcome.exploreTitle}{" "}
                {/* kept on one line so "บ้าง" (or "R") never wraps alone */}
                <span className="whitespace-nowrap">{welcome.exploreTitleEnd}</span>
              </h2>
            </div>
            <p className="text-sm text-r-text-2">{welcome.exploreNote}</p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5 md:mt-7 md:grid-cols-4 md:gap-5">
            {welcome.pages.map((page) => (
              <PageCard key={page.key} page={page} data={data} />
            ))}
            <div className="flex flex-col justify-center gap-4 rounded-2xl bg-[linear-gradient(160deg,color-mix(in_srgb,var(--r-pri)_28%,transparent),color-mix(in_srgb,var(--r-acc)_14%,transparent))] p-4 ring-1 ring-r-pri/45 ring-inset md:rounded-3xl md:p-8">
              <p className="font-[family-name:var(--font-display)] text-xl leading-snug text-r-text md:text-2xl">
                {welcome.outro.split("|").map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </p>
              <Link href={WELCOME_ENTER_HREF} className={cn(R_CTA_PRIMARY_CLASS, "h-11 px-4 text-sm font-semibold md:h-12 md:text-[0.9375rem]")}>
                {hero.enter}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
