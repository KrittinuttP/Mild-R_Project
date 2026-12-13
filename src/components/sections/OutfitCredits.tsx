"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { AplusCredits, type CreditEntry, type CreditZone } from "@/components/sections/DesignCredits";
import { ImageLightbox } from "@/components/media/ImageLightbox";
import { R_CHIP_PRI_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";
import type { CharacterOutfit } from "@/types/vtuber";

const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc";

/** "Sun 13 Dec 2026" for a `YYYY-MM-DD` date (dates stay in English). */
function formatDay(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
    .format(new Date(Date.UTC(y, m - 1, d, 12)))
    .replace(",", "");
}

const ART_ROLES = /papa|mama|rig|illust/i;

/**
 * A new outfit under the debut team (About · ทีมผู้สร้าง). Same columns as the debut row:
 * Art = the outfit picture (profile-sized, opens full size) + Mama / Papa, Credits = the rest.
 */
export function OutfitCredits({ outfit }: { outfit: CharacterOutfit }) {
  const [open, setOpen] = useState(false);
  const day = formatDay(outfit.releasedAt);

  const picture: CreditEntry = {
    id: `${outfit.id}-picture`,
    role: "Outfit",
    person: { name: outfit.name, image: outfit.thumb },
    zone: "art",
    square: true,
    onOpen: () => setOpen(true),
    openLabel: `ขยายรูป ${outfit.imageAlt}`,
  };
  const art: CreditEntry[] = [picture];
  const audio: CreditEntry[] = [];
  for (const credit of outfit.credits) {
    const isArt = ART_ROLES.test(`${credit.id} ${credit.role}`);
    const entry: CreditEntry = {
      id: credit.id,
      role: isArt ? credit.role : (credit.roleLocal ?? credit.role),
      person: credit,
      zone: isArt ? "art" : "audio",
      note: isArt && credit.roleLocal && credit.roleLocal !== credit.role ? credit.roleLocal.replace(`${credit.role} · `, "") : undefined,
    };
    (isArt ? art : audio).push(entry);
  }
  const zones: CreditZone[] = audio.length ? ["art", "audio"] : ["art"];

  return (
    <div className="mt-6 border-t border-r-text-2/15 pt-6">
      <p className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-r-text-3">
        <span className={R_CHIP_PRI_CLASS}>{outfit.label}</span>
        <span className="tabular-nums">เปิดตัว {day}</span>
        {outfit.liveUrl ? (
          <>
            <span aria-hidden className="hidden sm:inline">
              ·
            </span>
            <Link
              href={outfit.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("inline-flex items-center gap-1 rounded text-r-pri hover:underline", FOCUS)}
            >
              ไลฟ์เปิดชุดใหม่
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          </>
        ) : null}
      </p>

      <AplusCredits grouped={{ art, audio, loading: [] }} zones={zones} spacerZones={["loading"]} />

      <ImageLightbox
        items={[
          {
            id: outfit.id,
            src: outfit.image,
            alt: outfit.imageAlt,
            caption: `${outfit.label} · ${outfit.name}`,
            description: `เปิดตัว ${day}`,
          },
        ]}
        activeIndex={open ? 0 : null}
        onActiveIndexChange={(index) => setOpen(index !== null)}
        useProtectedImage
      />
    </div>
  );
}
