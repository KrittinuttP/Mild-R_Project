import { Fragment, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, Check, ChevronRight, Copy, ExternalLink, Maximize2 } from "lucide-react";

import {
  BoardSection,
  CorkBoard,
  LABEL,
  SectionHead,
  SERIF,
  Stamp,
  THAI,
  TYPE,
  keepUnits,
} from "@/components/cafe/board/pieces";
import {
  BRASS_BUTTON,
  BRASS_BUTTON_LIGHT,
  BrassCorners,
  GOLD_BUTTON,
  KEYHOLE,
} from "@/components/cafe/board/brass";
import type { ImageLightboxItem } from "@/components/media/ImageLightbox";
import { ProtectedImage } from "@/components/media/ProtectedImage";
import { isCafeMission, isStandInCafeImage } from "@/lib/cafe-board";
import { cn } from "@/lib/utils";
import type {
  CafeMenuItem,
  CafeMissionFinale,
  CafeMissionStep,
  CafeOperationsItem,
  CafePage,
  CafeScheduleItem,
  CafeCaseEntry,
} from "@/types/vtuber";

type OpenPlate = (items: ImageLightboxItem[], index: number, group: string) => void;

type CafeActivitiesProps = {
  cafe: CafePage;
  showSchedule: boolean;
  showMissions: boolean;
  onOpen: OpenPlate;
};

const PANEL =
  "relative overflow-hidden border border-cafe-gold/60 bg-cafe-void/25 shadow-[inset_0_0_0_7px_rgba(0,0,0,0),inset_0_0_0_8px_rgba(201,161,74,0.32),0_14px_26px_rgba(0,0,0,0.45)]";

/** Brass clip that holds a print to the board. */
function Clip() {
  return (
    <span
      aria-hidden
      className="absolute -top-2.5 left-1/2 z-[2] h-[26px] w-3 -translate-x-1/2 rounded-md border-[2.5px] border-cafe-gold shadow-[1px_1px_2px_rgba(0,0,0,0.4)]"
    />
  );
}

/** Dark see-through box with a thin gold frame and gold corners, so the giveaways stay the brightest thing. */
const FRAME_BOX =
  "relative border border-cafe-gold/45 bg-cafe-void/55 shadow-[inset_0_0_30px_rgba(0,0,0,0.35)]";

function GoldCorners() {
  const corner = "pointer-events-none absolute size-3.5 border-cafe-gold";
  return (
    <>
      <span aria-hidden className={cn(corner, "-top-px -left-px border-t-2 border-l-2")} />
      <span aria-hidden className={cn(corner, "-top-px -right-px border-t-2 border-r-2")} />
      <span aria-hidden className={cn(corner, "-bottom-px -left-px border-b-2 border-l-2")} />
      <span aria-hidden className={cn(corner, "-right-px -bottom-px border-r-2 border-b-2")} />
    </>
  );
}

function BoxTitle({ children }: { children: ReactNode }) {
  return (
    <p className={cn(LABEL, "flex items-center gap-2 text-[10px] sm:text-[10px]")}>
      <span aria-hidden className="size-1.5 rotate-45 bg-cafe-gold" />
      {children}
    </p>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      className={cn(
        SERIF,
        "flex size-9 shrink-0 items-center justify-center rounded-full bg-cafe-gold text-lg font-bold text-cafe-ink shadow-[0_0_0_4px_rgba(201,161,74,0.22)]"
      )}
    >
      {n}
    </span>
  );
}

function StepHead({ n, step }: { n: number; step: CafeMissionStep }) {
  return (
    <div className="flex items-center gap-3">
      <StepNumber n={n} />
      <div className="min-w-0">
        <p className={cn(THAI, "text-lg leading-snug font-bold text-cafe-gold sm:text-xl")}>
          <span className="sr-only">ขั้นที่ {n} </span>
          {step.title}
        </p>
        {step.sub ? <p className="mt-0.5 text-sm text-cafe-cream/80">{step.sub}</p> : null}
      </div>
    </div>
  );
}

function CopyTags({ tags }: { tags: string[] }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tags.join(" "));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className={cn(FRAME_BOX, "px-4 pt-3.5 pb-4 sm:px-5")}>
      <GoldCorners />
      <BoxTitle>แฮชแท็กของงาน</BoxTitle>
      <p className="mt-2 text-base leading-relaxed font-bold break-all text-cafe-gold-soft sm:text-[17px]">
        {tags.map((tag) => (
          <span key={tag} className="block">
            {tag}
          </span>
        ))}
      </p>
      <button
        type="button"
        onClick={copy}
        className={cn(BRASS_BUTTON, "mt-3")}
      >
        <BrassCorners />
        {copied ? "คัดลอกแล้ว" : "คัดลอกแฮชแท็ก"}
        {copied ? <Check className="size-3.5 shrink-0" strokeWidth={2} aria-hidden /> : <Copy className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "คัดลอกแฮชแท็กแล้ว" : ""}
      </span>
    </div>
  );
}


function StepBody({ step, menu }: { step: CafeMissionStep; menu: CafeMenuItem[] }) {
  const picks = (step.menuIds ?? [])
    .map((id) => menu.find((item) => item.id === id))
    .filter((item): item is CafeMenuItem => Boolean(item));

  if (picks.length > 0) {
    return (
      <div className="mt-6 flex items-start justify-center">
        {picks.map((item, i) => (
          <Fragment key={item.id}>
            {i > 0 ? (
              <span className="relative z-[2] -mx-2 mt-11 flex size-10 shrink-0 sm:-mx-1.5 sm:size-11 items-center justify-center rounded-full bg-cafe-wax text-sm font-bold text-cafe-cream-light shadow-[0_3px_6px_rgba(0,0,0,0.45)] sm:mt-16">
                หรือ
              </span>
            ) : null}
            <figure className="w-[118px] shrink-0 text-center sm:w-[168px]">
              <div
                className={cn(
                  "relative bg-cafe-cream p-1.5 shadow-[0_6px_12px_rgba(0,0,0,0.45)]",
                  i % 2 === 0 ? "-rotate-2" : "rotate-2"
                )}
              >
                <Clip />
                {item.image ? (
                  <ProtectedImage
                    src={item.image}
                    alt={item.imageAlt ?? item.nameLocal ?? item.name}
                    // Same square photo as the menu zone, shown whole (the menu photos are 1:1).
                    wrapClassName="block aspect-square w-full overflow-hidden"
                    className="aspect-square h-full w-full object-contain"
                  />
                ) : null}
              </div>
              <figcaption className="mt-3">
                <span className="block text-sm leading-snug font-bold text-cafe-cream sm:text-[15px]">
                  {item.nameLocal ?? item.name}
                </span>
                {item.priceLabel ? (
                  <span className={cn(SERIF, "mt-0.5 block text-lg font-bold text-cafe-gold")}>
                    {item.priceLabel}
                  </span>
                ) : null}
              </figcaption>
            </figure>
          </Fragment>
        ))}
      </div>
    );
  }

  if (step.channel) {
    return (
      <div className="mt-5 flex items-center gap-4 pl-1">
        {step.image ? (
          <div className="relative shrink-0 -rotate-2 bg-cafe-cream p-1 shadow-[0_6px_12px_rgba(0,0,0,0.45)]">
            <Clip />
            <ProtectedImage
              src={step.image}
              alt={step.imageAlt ?? step.channel.name}
              wrapClassName="block size-20 sm:size-24"
              className="size-20 object-cover sm:size-24"
            />
          </div>
        ) : null}
        <div className="min-w-0">
          <p className={cn(SERIF, "text-base leading-snug font-bold whitespace-pre-line text-cafe-cream sm:text-lg")}>
            {step.channel.name}
          </p>
          <p className="mt-0.5 text-[15px] font-semibold text-cafe-gold">{step.channel.handle}</p>
          <a
            href={step.channel.href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(BRASS_BUTTON, "mt-2.5")}
          >
            <BrassCorners />
            {step.channel.label}
            <ExternalLink className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      {step.image ? (
        <div className="mt-4 flex items-center gap-4 pl-12 sm:block sm:pl-0 sm:text-center">
          <ProtectedImage
            src={step.image}
            alt={step.imageAlt ?? step.title}
            wrapClassName="inline-block shrink-0"
            className="w-[72px] [mask-image:radial-gradient(ellipse_at_center,black_62%,transparent_100%)] sm:w-[104px]"
          />
          <div className="sm:mt-2">
            {step.imageNote ? <p className="text-sm text-cafe-cream/85">{step.imageNote}</p> : null}
            {step.link ? (
              <a
                href={step.link.href}
                className={cn(BRASS_BUTTON, "mt-1")}
              >
                <BrassCorners />
                {step.link.label}
                <ArrowDown className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
              </a>
            ) : null}
            {step.imageHint ? <p className="mt-1 text-xs text-cafe-cream/55">{step.imageHint}</p> : null}
          </div>
        </div>
      ) : null}
      {step.tags?.length ? (
        <div className="mt-5 pl-1">
          <CopyTags tags={step.tags} />
        </div>
      ) : null}
      {step.link && !step.image ? (
        <Link href={step.link.href} className={cn(GOLD_BUTTON, "mt-4 inline-flex min-h-[42px] w-auto gap-2 px-5 text-sm sm:ml-12")}>
          {step.link.label}
          <ChevronRight className="size-4 shrink-0" strokeWidth={2.2} aria-hidden />
        </Link>
      ) : null}
    </>
  );
}

function Plus({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn(SERIF, "text-5xl leading-none font-bold text-cafe-gold", className)}>
      +
    </span>
  );
}

function MissionTape({ n }: { n: string }) {
  const unit = [`Mission ${n}`, "Reward", "Case No.0612"];
  return (
    <div
      aria-hidden
      className="-mx-5 mt-8 -rotate-[1.3deg] overflow-hidden bg-cafe-gold-soft py-1.5 whitespace-nowrap shadow-[0_4px_10px_rgba(0,0,0,0.45)] sm:-mx-11 sm:py-2"
    >
      <p className={cn(SERIF, "text-[11px] font-bold tracking-[0.14em] text-cafe-ink uppercase sm:text-[13px]")}>
        {Array.from({ length: 6 }, (_, k) => (
          <Fragment key={k}>
            {unit.map((t) => (
              <Fragment key={t}>
                <span className="mx-3 sm:mx-3.5">{t}</span>
                <span>◆</span>
              </Fragment>
            ))}
          </Fragment>
        ))}
      </p>
    </div>
  );
}

function RulesSheet({ rules, className }: { rules: string[]; className?: string }) {
  return (
    <div className={cn(FRAME_BOX, "px-4 pt-4 pb-3 sm:px-5", className)}>
      <GoldCorners />
      <BoxTitle>Case rules · กติกา</BoxTitle>
      <ul className="mt-2.5 text-[14.5px] leading-relaxed text-cafe-cream/90 sm:text-[15px]">
        {rules.map((rule) => (
          <li key={rule} className="mb-1.5 flex gap-2.5">
            <span aria-hidden className="mt-[0.6em] size-1.5 shrink-0 rotate-45 bg-cafe-gold" />
            <span>{rule}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Giveaways stand on a lit gold shelf; names hang under them like museum labels. */
function RewardShelf({ item }: { item: CafeOperationsItem }) {
  const rewards = item.rewards ?? [];
  const grouped = Boolean(item.rewardLabel);
  const tallest = Math.max(...rewards.map((reward) => (reward.height ?? (reward.wide ? 120 : 240))));
  const tag = (text: string) => (
    <span className="relative mx-auto mt-4 block w-max max-w-[8rem] rounded-[2px] bg-[linear-gradient(180deg,var(--color-cafe-gold-soft),var(--color-cafe-gold)_55%,#a5812f)] px-4 pt-1.5 pb-1 text-center text-[12.5px] leading-snug font-bold text-cafe-ink shadow-[0_4px_8px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,240,200,0.6)] sm:max-w-[15rem]">
      <span aria-hidden className="absolute -top-4 left-1/2 h-4 w-px bg-cafe-gold/70" />
      <span aria-hidden className="absolute top-1/2 left-1.5 size-1 -translate-y-1/2 rounded-full bg-cafe-gold-deep" />
      <span aria-hidden className="absolute top-1/2 right-1.5 size-1 -translate-y-1/2 rounded-full bg-cafe-gold-deep" />
      {text}
    </span>
  );
  return (
    <div>
      <p className="flex flex-wrap items-center gap-2.5">
        <span className={cn(LABEL, "bg-cafe-gold px-2.5 pt-1 pb-0.5 text-[10.5px] text-cafe-ink sm:text-[10.5px]")}>
          รับทันที
        </span>
        {item.rewardNote ? (
          <span className="border-[1.5px] border-cafe-gold px-2.5 py-0.5 text-[13px] font-semibold text-cafe-gold">
            {item.rewardNote}
          </span>
        ) : null}
      </p>
      <div className="relative mt-4 bg-[radial-gradient(ellipse_at_50%_55%,rgba(240,201,138,0.16),transparent_62%)] pt-4 pb-3">
        <ul
          className={cn(
            "flex flex-wrap items-start justify-center gap-x-3 gap-y-6 sm:gap-x-5",
            grouped && "gap-x-1",
            // Phones: three or more single pieces sit two to a row (2 + 2, not 2 + 1 + 1); an odd last one is centred.
            !grouped &&
              rewards.length >= 3 &&
              "max-sm:grid max-sm:grid-cols-2 max-sm:items-end max-sm:justify-items-center max-sm:[&>li:last-child:nth-child(odd)]:col-span-2"
          )}
          style={{ ["--hmax" as string]: `${tallest}px` }}
        >
          {rewards.map((reward) => {
            // Wide pieces are short; their phone slot follows that instead of the default height.
            const h = reward.height ?? (reward.wide ? 110 : 240);
            return (
              <li key={reward.image} className="text-center">
                <div
                  className="flex h-[calc(var(--h)*0.58)] items-end justify-center sm:h-[var(--hmax)]"
                  style={{ ["--h" as string]: `${h}px` }}
                >
                  <ProtectedImage
                    src={reward.image}
                    alt={reward.imageAlt ?? reward.name}
                    wrapClassName="block"
                    className={cn(
                      "block drop-shadow-[0_14px_14px_rgba(0,0,0,0.55)]",
                      reward.wide
                        ? "w-[calc(var(--w)*0.62)] max-w-full sm:w-[var(--w)]"
                        : "h-[calc(var(--h)*0.58)] w-auto sm:h-[var(--h)]",
                      reward.card && "rounded-sm ring-1 ring-cafe-gold/70",
                      reward.fade &&
                        "drop-shadow-none [mask-image:radial-gradient(ellipse_at_center,black_52%,transparent_72%)]"
                    )}
                    style={
                      reward.wide
                        ? { ["--w" as string]: `${reward.width ?? 270}px` }
                        : { ["--h" as string]: `${h}px` }
                    }
                  />
                </div>
                <span aria-hidden className="mx-auto mt-1.5 block h-px w-4/5 bg-[linear-gradient(90deg,transparent,rgba(201,161,74,0.75),transparent)]" />
                {grouped ? null : tag(keepUnits(reward.name))}
              </li>
            );
          })}
        </ul>
        {grouped && item.rewardLabel ? tag(item.rewardLabel) : null}
      </div>
    </div>
  );
}

function MissionPanel({
  item,
  index,
  total,
  menu,
  onPoster,
}: {
  item: CafeOperationsItem;
  index: number;
  total: number;
  menu: CafeMenuItem[];
  onPoster?: () => void;
}) {
  const n = String(index + 1).padStart(2, "0");
  const steps = item.steps ?? [];
  const [lead, rest] = item.titleParts ?? [item.nameLocal ?? item.name, ""];
  const stepsInRow = !item.visual && steps.length > 1;
  // Three or more giveaways, or a wide one, need the full width; otherwise the rules sit beside them.
  const shelfFull =
    (item.rewards?.length ?? 0) > 2 || (item.rewards ?? []).some((reward) => reward.wide);

  return (
    // The id lets other zones link straight to one mission (the menu links to mission-01).
    <article
      id={item.id}
      data-motion="drop"
      className={cn(PANEL, "scroll-mt-24 px-4 pt-6 pb-8 sm:px-10 sm:pt-7 sm:pb-9")}
    >
      <p className="text-center">
        <Stamp tone="wall">{`Mission ${n} / ${String(total).padStart(2, "0")}`}</Stamp>
      </p>
      <h4 className={cn(THAI, "mt-3 text-center text-[30px] leading-tight font-bold sm:text-[42px]")}>
        {/* Each tone stays whole, so a narrow screen breaks between them, not inside a Thai word. */}
        <span className="inline-block text-cafe-cream">{lead}</span>
        <span className="inline-block text-cafe-gold">{rest}</span>
      </h4>
      <div aria-hidden className="mx-auto mt-2 flex w-full max-w-[420px] items-center gap-2.5 text-xs text-cafe-gold">
        <span className="h-px flex-1 bg-cafe-gold" />✦<span className="h-px flex-1 bg-cafe-gold" />
      </div>

      {steps.length > 0 ? (
        item.visual ? (
          <div className="mt-7 flex flex-col items-center gap-8 md:flex-row md:justify-center md:gap-10">
            <ProtectedImage
              src={item.visual.image}
              alt={item.visual.alt}
              wrapClassName="block w-full max-w-[340px] shrink-0 -rotate-2"
              className="w-full drop-shadow-[0_10px_14px_rgba(0,0,0,0.5)]"
            />
            <ol className="w-full max-w-[420px] space-y-5">
              {steps.map((step, i) => (
                <li key={step.title}>
                  <StepHead n={i + 1} step={step} />
                  <StepBody step={step} menu={menu} />
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <ol
            className={cn(
              "mt-7 flex w-full flex-col gap-6 sm:mx-auto sm:max-w-[440px]",
              stepsInRow && "lg:max-w-none lg:flex-row lg:items-start lg:justify-center lg:gap-6"
            )}
          >
            {steps.map((step, i) => (
              <Fragment key={step.title}>
                {i > 0 ? (
                  <li aria-hidden className="flex justify-center lg:self-center">
                    <Plus />
                  </li>
                ) : null}
                <li className={cn("min-w-0", stepsInRow && "lg:max-w-[400px]")}>
                  <StepHead n={i + 1} step={step} />
                  <StepBody step={step} menu={menu} />
                </li>
              </Fragment>
            ))}
          </ol>
        )
      ) : item.detail ? (
        <p className="mt-6 text-center text-base leading-relaxed text-cafe-cream/85">{item.detail}</p>
      ) : null}

      <MissionTape n={n} />

      <div className={cn("mt-8 flex flex-col gap-7", !shelfFull && "lg:flex-row lg:items-start")}>
        {item.rewards?.length ? (
          <div className={cn("min-w-0", !shelfFull && "lg:flex-[1.4]")}>
            <RewardShelf item={item} />
          </div>
        ) : null}
        {item.rules?.length ? (
          <div className={cn("min-w-0", !shelfFull && "lg:flex-1 lg:pt-10")}>
            <RulesSheet rules={item.rules} />
            {onPoster ? (
              <button
                type="button"
                onClick={onPoster}
                className={cn(BRASS_BUTTON, "mt-4")}
              >
                <BrassCorners />
                ดูโปสเตอร์ภารกิจ
                <Maximize2 className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function FinalePanel({ finale }: { finale: CafeMissionFinale }) {
  return (
    <article data-motion="drop" className={cn(PANEL, "px-5 pt-6 pb-8 sm:px-10 sm:pt-7")}>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className={LABEL}>{finale.label}</p>
          <p className={cn(THAI, "mt-2 text-2xl leading-snug font-bold text-cafe-cream sm:text-[32px]")}>
            {finale.title}
            {finale.highlight ? <span className={cn(SERIF, "text-cafe-gold")}>{finale.highlight}</span> : null}
            {finale.titleEnd}
          </p>
          <div className="mt-4 flex items-center gap-4">
            {finale.seal ? (
              <span
                className={cn(
                  SERIF,
                  "flex size-[68px] shrink-0 -rotate-12 flex-col items-center justify-center rounded-full bg-cafe-wax text-cafe-cream-light shadow-[0_3px_6px_rgba(0,0,0,0.45),inset_0_0_0_3px_rgba(255,220,210,0.25)]"
                )}
              >
                <span className="text-[8px] tracking-[0.18em] uppercase">Result</span>
                <span className="text-base font-bold">{finale.seal}</span>
              </span>
            ) : null}
            {finale.detail ? <p className="text-[15px] leading-relaxed text-cafe-cream/85">{finale.detail}</p> : null}
          </div>
        </div>
        {finale.image ? (
          <figure className="shrink-0 self-center text-center">
            <ProtectedImage
              src={finale.image}
              alt={finale.imageAlt ?? finale.highlight ?? finale.title}
              wrapClassName="block"
              className="h-[220px] w-auto drop-shadow-[0_14px_14px_rgba(0,0,0,0.55)] sm:h-[260px]"
            />
            {finale.imageCaption ? (
              <figcaption className="mt-2 text-[12.5px] font-bold text-cafe-cream/80">{finale.imageCaption}</figcaption>
            ) : null}
          </figure>
        ) : null}
      </div>
      {finale.rules?.length ? <RulesSheet rules={finale.rules} className="mt-6" /> : null}
    </article>
  );
}

/** Timeline entry with a clock time: a typed memo on case paper, a rubber stamp (OPEN / CASE CLOSED / FILED). */
function TimeLogCard({ item, stampTilt }: { item: CafeScheduleItem; stampTilt: number }) {
  return (
    <div
      className={cn(
        "relative border-t-4 bg-cafe-cream bg-[repeating-linear-gradient(transparent_0_25px,rgba(52,90,140,0.09)_25px_26px)] px-4 py-4 shadow-[0_12px_22px_rgba(0,0,0,0.45)] sm:px-5",
        item.highlight ? "border-cafe-wax" : "border-cafe-gold"
      )}
    >
      {item.stamp ? (
        // The tilt lives on the wrapper: the board motion animates the stamp itself and clears its transform.
        <span className="absolute top-3 right-3 mix-blend-multiply" style={{ transform: `rotate(${stampTilt}deg)` }}>
          <span
            data-tl-seal
            className={cn(
              TYPE,
              "block rounded-[3px] border-2 border-cafe-wax px-2 pt-[3px] pb-0.5 text-[11px] tracking-[0.12em] whitespace-nowrap text-cafe-wax opacity-85 sm:text-xs"
            )}
          >
            {item.stamp}
          </span>
        </span>
      ) : null}
      {item.title ? (
        <h3 className={cn(TYPE, "text-base text-cafe-ink", item.stamp && (item.highlight ? "pr-32" : "pr-24"))}>
          {item.title}
        </h3>
      ) : null}
      {item.titleLocal ? (
        <p className={cn(THAI, "text-lg font-semibold text-cafe-forest", item.title && "mt-1")}>{item.titleLocal}</p>
      ) : null}
      {item.detail ? <p className="mt-2 text-sm leading-relaxed text-cafe-ink-soft">{item.detail}</p> : null}
      {item.link ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 border-t border-dashed border-cafe-ink/30 pt-1.5">
          {item.link.note ? (
            <span className={cn(THAI, "text-sm font-semibold text-cafe-ink")}>{item.link.note}</span>
          ) : null}
          <Link
            href={item.link.href}
            className={cn(BRASS_BUTTON_LIGHT, "my-1.5")}
          >
            <BrassCorners dark />
            {item.link.label}
            <ChevronRight className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
          </Link>
        </p>
      ) : null}
    </div>
  );
}

/** Way in to the mission file (/cafe/hunt), under the Activities heading. */
function CaseEntryPlate({ entry }: { entry: CafeCaseEntry }) {
  return (
    <div className="mt-8 flex flex-col gap-4 border border-cafe-gold/55 bg-cafe-void p-4 shadow-[0_12px_22px_rgba(0,0,0,0.45)] outline outline-1 outline-offset-4 outline-cafe-gold/20 sm:flex-row sm:items-center sm:gap-5 sm:px-6 sm:py-5">
      <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:items-center sm:gap-5">
        <span
          className="flex size-12 shrink-0 items-center justify-center rounded-full border-[1.5px] border-cafe-gold/75 bg-cafe-gold/8 sm:size-14"
          aria-hidden
        >
          <svg viewBox="0 10 64 112" className="h-auto w-[30%] fill-cafe-gold">
            <path d={KEYHOLE} />
          </svg>
        </span>
        <div className="min-w-0">
          {entry.eyebrow ? <p className={LABEL}>{entry.eyebrow}</p> : null}
          <p className={cn(THAI, "mt-1 text-lg font-bold text-cafe-cream sm:text-xl")}>{entry.title}</p>
          {entry.detail ? <p className="mt-1 text-sm leading-relaxed text-cafe-text sm:text-[15px]">{entry.detail}</p> : null}
        </div>
      </div>
      <Link href={entry.href} className={cn(GOLD_BUTTON, "min-h-12 shrink-0 px-6 text-base sm:w-auto")}>
        <svg viewBox="0 10 64 112" className="h-4 w-auto fill-cafe-ink" aria-hidden>
          <path d={KEYHOLE} />
        </svg>
        {entry.label}
        <ChevronRight className="size-4 shrink-0" strokeWidth={2.2} aria-hidden />
      </Link>
    </div>
  );
}

/** Way in to the online case file (/cafe/hunt/online): find the 5 Mild-R stickers in the cafe-day photos. */
function OnlineCasePlate() {
  return (
    <div className="mt-8 flex flex-col gap-4 border border-cafe-gold/55 bg-cafe-void p-4 shadow-[0_12px_22px_rgba(0,0,0,0.45)] outline outline-1 outline-offset-4 outline-cafe-gold/20 sm:flex-row sm:items-center sm:gap-5 sm:px-6 sm:py-5">
      <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:items-center sm:gap-5">
        <span
          className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-[1.5px] border-cafe-gold/75 bg-cafe-cream sm:size-14"
          aria-hidden
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/cafe/online/clue-sticker.webp" alt="" width={30} height={48} className="mt-1.5 h-[115%] w-auto" />
        </span>
        <div className="min-w-0">
          <p className={LABEL}>Case File · Online</p>
          <p className={cn(THAI, "mt-1 text-lg font-bold text-cafe-cream sm:text-xl")}>แฟ้มภารกิจของนักสืบ online</p>
          <p className="mt-1 text-sm leading-relaxed text-cafe-text sm:text-[15px]">
            ตามหามายด์ทั้ง 5 ตัวที่ซ่อนอยู่ในคาเฟ่
          </p>
        </div>
      </div>
      <Link href="/cafe/hunt/online" className={cn(GOLD_BUTTON, "min-h-12 shrink-0 px-6 text-base sm:w-auto")}>
        <svg viewBox="0 10 64 112" className="h-4 w-auto fill-cafe-ink" aria-hidden>
          <path d={KEYHOLE} />
        </svg>
        เข้าแฟ้มคดี
        <ChevronRight className="size-4 shrink-0" strokeWidth={2.2} aria-hidden />
      </Link>
    </div>
  );
}

/** Timeline entry for a mission: the green, gold-framed box of the mission panels; the whole box opens its mission card. */
function MissionLogCard({ item, title, number }: { item: CafeScheduleItem; title: string; number?: string }) {
  const body = (
    <>
      <h3 className={cn(THAI, "text-lg leading-snug font-bold text-cafe-cream sm:text-xl")}>{title}</h3>
      {item.detail ? <p className="mt-1.5 text-sm leading-relaxed text-cafe-text">{item.detail}</p> : null}
      {item.href ? (
        <span className="mt-3 flex justify-end border-t border-dashed border-cafe-gold/35 pt-2.5">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-cafe-gold-soft group-hover:text-cafe-cream">
            ดูภารกิจ
            <span aria-hidden className="flex size-5 items-center justify-center rounded-full border-[1.5px] border-current text-xs">
              ↓
            </span>
          </span>
        </span>
      ) : null}
    </>
  );
  const box =
    "relative block border border-cafe-gold/55 bg-cafe-void px-4 py-4 shadow-[0_12px_22px_rgba(0,0,0,0.45)] outline outline-1 outline-offset-4 outline-cafe-gold/20 sm:px-5";
  return item.href ? (
    <a
      href={item.href}
      aria-label={`ดูภารกิจ ${number ?? ""} ${title}`.replace(/\s+/g, " ").trim()}
      className={cn(
        box,
        "group transition-colors hover:border-cafe-gold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cafe-gold"
      )}
    >
      {body}
    </a>
  ) : (
    <div className={box}>{body}</div>
  );
}

export function CafeActivities({
  cafe,
  showSchedule,
  showMissions,
  onOpen,
}: CafeActivitiesProps) {
  const schedule = cafe.daySchedule;
  const missions = (cafe.operations?.groups ?? [])
    .flatMap((group) => group.items)
    .filter(isCafeMission);
  // Missions with a real photo, in board order — the lightbox pages through these.
  const plates: ImageLightboxItem[] = missions
    .filter((item) => item.image && !isStandInCafeImage(item.image, item.imageAlt))
    .map((item) => ({
      id: item.id,
      src: item.image as string,
      alt: item.imageAlt ?? item.nameLocal ?? item.name,
      caption: item.caption,
    }));
  const menu = cafe.signatureMenu?.items ?? [];
  const groups = cafe.operations?.groups ?? [];
  const finale = groups.find((group) => group.finale)?.finale;
  const groupRules = groups.flatMap((group) => group.rules ?? []);

  if (!schedule && missions.length === 0) return null;

  return (
    <BoardSection id="activities" className="mt-24" width="1080">
      {schedule && showSchedule ? (
        <SectionHead
          eyebrow={schedule.eyebrow}
          title={schedule.title}
          titleLocal={schedule.titleLocal}
          stamp={schedule.stamp ?? `${schedule.items.length} Entries`}
        />
      ) : null}
      <OnlineCasePlate />
      {showMissions && cafe.operations?.caseEntry ? <CaseEntryPlate entry={cafe.operations.caseEntry} /> : null}


      {schedule && showSchedule ? (
        <ol className="relative mt-12">
          <span
            data-motion="tl-line"
            className="absolute top-0 bottom-0 left-3 w-[2.4px] -translate-x-1/2 bg-cafe-gold shadow-[0_0_8px_rgba(201,161,74,0.8)] min-[900px]:left-1/2"
            aria-hidden
          />
          {schedule.items.map((item, index) => {
            const onLeft = index % 2 === 0;
            // Entries with no clock time are the missions ("Mission 01" → 01); they open their mission card.
            const mission = !item.time;
            const number = item.label?.match(/\d+/)?.[0] ?? item.label;
            const title = item.titleLocal ?? item.title ?? item.label ?? "";
            return (
              <li
                key={`${index}-${item.time ?? item.label}-${item.title ?? item.titleLocal}`}
                data-motion="tl-item"
                data-side={onLeft ? "left" : "right"}
                className="relative py-3 min-[900px]:py-4"
              >
                {/* 900px+: the time or the mission number across the spine, hugging it, centred on the card. */}
                <div
                  className={cn(
                    "absolute top-1/2 hidden -translate-y-1/2 flex-col min-[900px]:flex",
                    onLeft ? "left-[calc(50%+3.75rem)] items-start" : "right-[calc(50%+3.75rem)] items-end"
                  )}
                >
                  {mission ? (
                    <>
                      <span className={cn(LABEL, "text-xs tracking-[0.3em] sm:text-xs")}>Mission</span>
                      <span className={cn(SERIF, "mt-0.5 text-[56px] leading-none font-bold text-cafe-gold [text-shadow:0_0_18px_rgba(201,161,74,0.35)]")}>
                        {number}
                      </span>
                    </>
                  ) : (
                    <span
                      className={cn(
                        SERIF,
                        "text-[46px] leading-none font-bold [text-shadow:0_2px_14px_rgba(0,0,0,0.45)]",
                        item.highlight ? "text-cafe-gold-soft" : "text-cafe-cream"
                      )}
                    >
                      {item.time}
                    </span>
                  )}
                  <span aria-hidden className="mt-2.5 h-0.5 w-16 bg-cafe-gold shadow-[0_0_8px_rgba(201,161,74,0.7)]" />
                </div>
                {/* 900px+: a short gold line from the card to the node. */}
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-1/2 hidden h-px w-11 bg-cafe-gold/70 min-[900px]:block",
                    onLeft ? "right-[calc(50%+1rem)]" : "left-[calc(50%+1rem)]"
                  )}
                />
                {/* The node sits on the middle of the card (phone: below the time/number line above the card). */}
                <span
                  data-tl-node
                  aria-hidden
                  className={cn(
                    "absolute left-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_35%_35%,#f6e4a8,#c9a14a_55%,#7a5c1c)] min-[900px]:top-1/2 min-[900px]:left-1/2",
                    mission
                      ? "top-[calc(50%+1.25rem)] size-5 shadow-[0_0_0_4px_var(--color-cafe-ground),0_0_0_5.5px_rgba(201,161,74,0.8),0_0_16px_rgba(201,161,74,0.8)] min-[900px]:size-6"
                      : "top-[calc(50%+1.45rem)] size-4 shadow-[0_0_12px_rgba(201,161,74,0.8)]"
                  )}
                />
                <div
                  data-tl-note
                  className={cn(
                    "pl-10 min-[900px]:w-[calc(50%-3.75rem)] min-[900px]:pl-0",
                    onLeft ? "min-[900px]:mr-auto" : "min-[900px]:ml-auto"
                  )}
                >
                  {/* Phone: the time or MISSION + number above the card (900px+ has them across the spine). */}
                  <p className="flex items-baseline gap-2 min-[900px]:hidden">
                    {mission ? (
                      <>
                        <span className={cn(SERIF, "text-base font-bold tracking-[0.14em] text-cafe-gold uppercase")}>Mission</span>
                        <span className={cn(SERIF, "text-[28px] leading-none font-bold text-cafe-gold")}>{number}</span>
                      </>
                    ) : (
                      <span
                        className={cn(
                          SERIF,
                          "text-[34px] leading-none font-bold",
                          item.highlight ? "text-cafe-gold-soft" : "text-cafe-cream"
                        )}
                      >
                        {item.time}
                      </span>
                    )}
                  </p>
                  <div className="mt-3 min-[900px]:mt-0">
                    {mission ? (
                      <MissionLogCard item={item} title={title} number={number} />
                    ) : (
                      <TimeLogCard item={item} stampTilt={onLeft ? 8 : -9} />
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}


      {missions.length > 0 && showMissions ? (
        <CorkBoard className="mt-14 px-3 pt-6 pb-9 sm:px-7 sm:pt-7 sm:pb-11">
          <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
            <div>
              <p className={cn(LABEL, "flex items-center gap-2.5")}>
                <span className="size-1.5 rotate-45 bg-cafe-gold" aria-hidden />
                Special Missions
              </p>
              <h3
                data-motion="lens"
                className={cn(THAI, "mt-2 text-2xl leading-snug font-bold text-cafe-cream sm:text-3xl")}
              >
                ภารกิจพิเศษถึงนักสืบ
              </h3>
            </div>
            <Stamp tone="wall" className="-rotate-2" motion="stamp">
              {missions.length} Missions Open
            </Stamp>
          </div>

          <div className="mt-8 space-y-8 sm:mt-10 sm:space-y-10">
            {missions.map((item, index) => {
              const plateIndex = plates.findIndex((plate) => plate.id === item.id);
              return (
                <MissionPanel
                  key={item.id}
                  item={item}
                  index={index}
                  total={missions.length}
                  menu={menu}
                  onPoster={
                    plateIndex >= 0 ? () => onOpen(plates, plateIndex, "Missions") : undefined
                  }
                />
              );
            })}
            {finale ? <FinalePanel finale={finale} /> : null}
            {groupRules.length > 0 ? <RulesSheet rules={groupRules} /> : null}
          </div>
        </CorkBoard>
      ) : null}
    </BoardSection>
  );
}
