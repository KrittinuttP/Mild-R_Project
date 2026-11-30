"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/** Talent picture; falls back to initials when the file is missing or fails to load. */
export function MeetAvatar({
  name,
  src,
  size = 40,
  focus = false,
  className,
}: {
  name: string;
  src?: string;
  size?: number;
  focus?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = imgRef.current;
    // A 404 before hydration never reaches onError: check the finished image once.
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  const initials = name
    .split(/\s+/)
    .filter((part) => /[A-Za-z0-9]/.test(part))
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={cn(
        "relative inline-flex flex-none items-center justify-center overflow-hidden rounded-full bg-white/[0.06] text-[11px] font-semibold text-r-text-2 ring-1 ring-inset",
        focus ? "ring-2 ring-r-pri" : "ring-r-line",
        className
      )}
    >
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={src}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
}
