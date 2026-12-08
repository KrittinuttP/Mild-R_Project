"use client";

import { useState } from "react";
import { Play, Volume2 } from "lucide-react";

import { ProtectedImage } from "@/components/media/ProtectedImage";
import { getYoutubeEmbedUrl, getYoutubePosterUrl, getYoutubeThumbnailUrl } from "@/lib/youtube";
import { cn } from "@/lib/utils";

export type ProjectPlaylistTrack = { label: string; videoId: string };

/**
 * Song projects' "ดูแบบเต็ม" card (8 Dec): a YouTube-style playlist — player on the left, the
 * tracks on the right (below on phones). The player shows a poster until a track is picked, so
 * YouTube only loads on the first click; then it plays at once.
 */
export function ProjectPlaylist({ title, tracks }: { title: string; tracks: ProjectPlaylistTrack[] }) {
  const [active, setActive] = useState(0);
  const [started, setStarted] = useState(false);
  const [posterFallback, setPosterFallback] = useState<Record<string, boolean>>({});
  const current = tracks[active] ?? tracks[0];
  if (!current) return null;

  const play = (index: number) => {
    setActive(index);
    setStarted(true);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-black/40 ring-1 ring-r-line">
        {started ? (
          <iframe
            key={current.videoId}
            title={`${title} · ${current.label}`}
            src={getYoutubeEmbedUrl(current.videoId, true)}
            className="absolute inset-0 h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            onClick={() => play(active)}
            aria-label={`เล่น ${current.label}`}
            className="group absolute inset-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-r-acc"
          >
            <ProtectedImage
              src={getYoutubePosterUrl(current.videoId, posterFallback[current.videoId] ? "hq" : "max")}
              onError={() => setPosterFallback((seen) => ({ ...seen, [current.videoId]: true }))}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
            <span className="absolute inset-0 grid place-items-center bg-black/20 transition-colors group-hover:bg-black/10">
              <span className="grid size-16 place-items-center rounded-full bg-r-pri text-r-on-pri shadow-[0_10px_30px_rgba(0,0,0,0.35)] transition-transform group-hover:scale-105">
                <Play aria-hidden className="ml-1 size-7 fill-current" />
              </span>
            </span>
          </button>
        )}
      </div>

      <div className="rounded-2xl bg-r-bg/45 p-2.5 ring-1 ring-r-line ring-inset">
        <p className="px-2 pt-1 pb-2 text-[0.8125rem] text-r-text-2">
          เพลงในโปรเจกต์ <span className="text-r-text-3">· {tracks.length}</span>
        </p>
        <ul className="flex flex-col gap-1.5">
          {tracks.map((track, index) => {
            const playing = started && index === active;
            const selected = index === active;
            return (
              <li key={track.videoId}>
                <button
                  type="button"
                  onClick={() => play(index)}
                  aria-current={playing ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl p-2 text-left ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-r-acc",
                    selected ? "bg-r-pri/14 ring-[1.5px] ring-r-pri/70" : "ring-1 ring-transparent hover:bg-white/[0.05] hover:ring-r-line"
                  )}
                >
                  <span className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-(--r-panel)">
                    <ProtectedImage src={getYoutubeThumbnailUrl(track.videoId)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                    <span className="absolute inset-0 grid place-items-center bg-black/25">
                      {playing ? (
                        <Volume2 aria-hidden className="size-5 text-white" />
                      ) : (
                        <Play aria-hidden className="ml-0.5 size-4 fill-white text-white" />
                      )}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[0.9375rem]", selected ? "font-medium text-[#ff6b9a]" : "text-r-text")}>{track.label}</span>
                    <span className="mt-0.5 block text-xs text-r-text-3">{playing ? "กำลังเล่น" : "กดเพื่อฟัง"}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
