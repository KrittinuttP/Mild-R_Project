"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type SceneMarker = {
  key: string;
  /** % of the picture. */
  x: number;
  y: number;
  node: ReactNode;
  /** Which side of the mark sits on the point: wide labels near an edge use start / end so they stay in the picture. */
  align?: "center" | "start" | "end";
};

type SceneViewerProps = {
  /** Changing it resets the view (new scene). */
  sceneKey: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  /** Where the view starts, % of the picture. */
  focus: { x: number; y: number };
  markers: SceneMarker[];
  /** Drawn over the picture, top left (scene name). */
  badge?: ReactNode;
  /** Dims the picture while the scene changes. */
  fading?: boolean;
  /** Drawn over the frame, not moving with the picture (arrows to other scenes). */
  overlay?: ReactNode;
  className?: string;
};

/** 1 = the picture just covers the frame. */
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const STEP = 0.4;
/** A press that moves less than this is a tap (opens a clue), not a drag. */
const DRAG_PX = 6;

type View = { z: number; tx: number; ty: number };
/** `key` = the scene this view was placed for. */
type KeyedView = View & { key: string };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * One scene picture you can drag (mouse or finger), zoom (+ / − buttons, the
 * bar, pinch, Ctrl/⌘ + wheel or a trackpad pinch) and move with the arrow keys.
 * Markers stay the same size and follow the picture.
 */
export function SceneViewer({
  sceneKey,
  src,
  width,
  height,
  alt,
  focus,
  markers,
  badge,
  fading = false,
  overlay,
  className,
}: SceneViewerProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const [view, setKeyedView] = useState<KeyedView>({ key: "", z: 1, tx: 0, ty: 0 });
  const [smooth, setSmooth] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [moved, setMoved] = useState(false);
  // The photo and its marks (Mild-R stickers, buttons) fade in together, only once the photo has loaded.
  const [loadedSrc, setLoadedSrc] = useState("");
  const ready = loadedSrc === src;

  /** Same as setState, keeping the scene key. */
  const setView = useCallback(
    (next: View | ((current: View) => View)) =>
      setKeyedView((current) => ({ key: current.key, ...(typeof next === "function" ? next(current) : next) })),
    []
  );
  const viewRef = useRef<View>(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const base = frame.w ? Math.max(frame.w / width, frame.h / height) : 0;
  const scale = base * view.z;

  /** Keeps the picture covering the frame. */
  const fit = useCallback(
    (next: View, w = frame.w, h = frame.h): View => {
      const s = Math.max(w / width, h / height) * next.z;
      return {
        z: next.z,
        tx: clamp(next.tx, w - width * s, 0),
        ty: clamp(next.ty, h - height * s, 0),
      };
    },
    [frame.w, frame.h, width, height]
  );

  /** Zoom to `z`, keeping the frame point (px, py) still. */
  const zoomAt = useCallback(
    (z: number, px: number, py: number, animate: boolean) => {
      setSmooth(animate);
      setView((current) => {
        const nextZ = clamp(z, MIN_ZOOM, MAX_ZOOM);
        const ratio = nextZ / current.z;
        return fit({ z: nextZ, tx: px - (px - current.tx) * ratio, ty: py - (py - current.ty) * ratio });
      });
    },
    [fit, setView]
  );

  // Frame size.
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      setFrame({ w, h });
      setView((current) => fit(current, w, h));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit, setView]);

  // New scene (or first size): start zoomed out, centred on the scene's focus.
  // Set while rendering (not in an effect), so the old view never shows on the new picture.
  if (frame.w && view.key !== sceneKey) {
    const s = Math.max(frame.w / width, frame.h / height);
    const start = fit({
      z: 1,
      tx: frame.w / 2 - (focus.x / 100) * width * s,
      ty: frame.h / 2 - (focus.y / 100) * height * s,
    });
    setKeyedView({ key: sceneKey, ...start });
    setSmooth(false);
  }

  // Ctrl/⌘ + wheel and trackpad pinch zoom; a plain wheel still scrolls the page.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      setView((current) => {
        const nextZ = clamp(current.z * Math.exp(-event.deltaY * 0.01), MIN_ZOOM, MAX_ZOOM);
        const px = event.clientX - rect.left;
        const py = event.clientY - rect.top;
        const ratio = nextZ / current.z;
        return fit({ z: nextZ, tx: px - (px - current.tx) * ratio, ty: py - (py - current.ty) * ratio });
      });
      setSmooth(false);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [fit, setView]);

  // Drag and pinch.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; view: View; dist: number; moved: boolean } | null>(null);
  const dragged = useRef(false);

  const startGesture = (current: View) => {
    const points = [...pointers.current.values()];
    const mid = points.reduce((acc, p) => ({ x: acc.x + p.x / points.length, y: acc.y + p.y / points.length }), { x: 0, y: 0 });
    const dist = points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;
    gesture.current = { x: mid.x, y: mid.y, view: current, dist, moved: gesture.current?.moved ?? false };
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    startGesture(view);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;
    const points = [...pointers.current.values()];
    const mid = points.reduce((acc, p) => ({ x: acc.x + p.x / points.length, y: acc.y + p.y / points.length }), { x: 0, y: 0 });
    if (!g.moved && Math.hypot(mid.x - g.x, mid.y - g.y) < DRAG_PX && points.length < 2) return;
    if (!g.moved) {
      g.moved = true;
      setMoved(true);
      setDragging(true);
      setSmooth(false);
      // Only now: capturing on press would steal the click from the clue buttons.
      frameRef.current?.setPointerCapture(event.pointerId);
    }
    const rect = frameRef.current!.getBoundingClientRect();
    if (points.length > 1 && g.dist) {
      const dist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const z = clamp(g.view.z * (dist / g.dist), MIN_ZOOM, MAX_ZOOM);
      const ratio = z / g.view.z;
      const px = g.x - rect.left;
      const py = g.y - rect.top;
      setView(
        fit({
          z,
          tx: px - (px - g.view.tx) * ratio + (mid.x - g.x),
          ty: py - (py - g.view.ty) * ratio + (mid.y - g.y),
        })
      );
    } else {
      setView(fit({ z: g.view.z, tx: g.view.tx + mid.x - g.x, ty: g.view.ty + mid.y - g.y }));
    }
  };

  const onPointerEnd = (event: React.PointerEvent) => {
    if (!pointers.current.delete(event.pointerId)) return;
    if (gesture.current?.moved) dragged.current = true;
    if (pointers.current.size) {
      // One finger left after a pinch: carry on dragging from here.
      startGesture(viewRef.current);
    } else {
      gesture.current = null;
      setDragging(false);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = 60;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (moves[event.key]) {
      event.preventDefault();
      setSmooth(true);
      setView((current) => fit({ z: current.z, tx: current.tx + moves[event.key][0], ty: current.ty + moves[event.key][1] }));
    } else if (event.key === "+" || event.key === "=") {
      zoomAt(view.z + STEP, frame.w / 2, frame.h / 2, true);
    } else if (event.key === "-") {
      zoomAt(view.z - STEP, frame.w / 2, frame.h / 2, true);
    }
  };

  const motion = smooth && !dragging ? "transition-transform duration-200 ease-out motion-reduce:transition-none" : "";
  const shown = scale > 0;

  return (
    // Container for `cqw` sizes: marks and arrows scale with the frame width.
    <div className={cn("relative [container-type:inline-size]", className)}>
      <div
        ref={frameRef}
        tabIndex={0}
        role="group"
        aria-roledescription="ภาพที่เลื่อนและซูมได้"
        aria-label={`${alt} · ลากหรือใช้ปุ่มลูกศรเพื่อดูรอบ ๆ ปุ่ม + / − เพื่อซูม`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        // A press that turned into a drag must not also open a clue or a door.
        onClickCapture={(event) => {
          if (!dragged.current) return;
          dragged.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        className={cn(
          "relative size-full touch-none overflow-hidden bg-cafe-void select-none focus-visible:outline-[3px] focus-visible:-outline-offset-[3px] focus-visible:outline-cafe-gold",
          dragging ? "cursor-grabbing" : "cursor-grab"
        )}
      >
        <div className={cn("absolute inset-0 transition-opacity duration-300", fading || !shown || !ready ? "opacity-0" : "opacity-100")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={(img) => {
              // Already in the cache (or loaded before hydration): onLoad will not fire.
              if (img?.complete && img.naturalWidth) setLoadedSrc(img.getAttribute("src") ?? "");
            }}
            onLoad={(event) => setLoadedSrc(event.currentTarget.getAttribute("src") ?? "")}
            src={src}
            alt={alt}
            width={width}
            height={height}
            draggable={false}
            className={cn("absolute top-0 left-0 max-w-none origin-top-left", motion)}
            style={{ width, height, transform: `translate(${view.tx}px, ${view.ty}px) scale(${scale})` }}
          />
          {markers.map((marker) => (
            <div
              key={marker.key}
              className={cn("absolute top-0 left-0", motion)}
              style={{
                transform: `translate(${view.tx + (marker.x / 100) * width * scale}px, ${view.ty + (marker.y / 100) * height * scale}px)`,
              }}
            >
              <div
                className={cn(
                  "-translate-y-1/2",
                  marker.align === "start" ? "" : marker.align === "end" ? "-translate-x-full" : "-translate-x-1/2"
                )}
              >
                {marker.node}
              </div>
            </div>
          ))}
        </div>

        {badge ? <div className="pointer-events-none absolute top-3 left-3">{badge}</div> : null}
        {overlay}

        {!moved ? (
          <p className="pointer-events-none absolute top-3 right-3 hidden bg-cafe-deep/85 px-3 py-1.5 text-[13px] text-cafe-cream ring-1 ring-cafe-gold/40 sm:block">
            ลากเพื่อมองรอบ ๆ · ซูมได้ที่แถบด้านล่าง
          </p>
        ) : null}

        {/* Where the frame is in the whole picture. */}
        {shown ? (
          <div className="pointer-events-none absolute bottom-3 left-3 hidden w-20 ring-1 ring-cafe-gold/50 sm:block" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="block w-full opacity-70" style={{ aspectRatio: `${width} / ${height}` }} />
            <span
              className="absolute shadow-[0_0_0_1.5px_var(--color-cafe-gold-soft)]"
              style={{
                left: `${(-view.tx / (width * scale)) * 100}%`,
                top: `${(-view.ty / (height * scale)) * 100}%`,
                width: `${(frame.w / (width * scale)) * 100}%`,
                height: `${(frame.h / (height * scale)) * 100}%`,
              }}
            />
          </div>
        ) : null}
      </div>

      {/* Zoom: − / bar / + / back to the whole view. */}
      <div className="absolute right-3 bottom-3 flex items-center gap-0.5 bg-cafe-deep/85 p-0.5 ring-1 ring-cafe-gold/40">
        <button
          type="button"
          onClick={() => zoomAt(view.z - STEP, frame.w / 2, frame.h / 2, true)}
          disabled={view.z <= MIN_ZOOM}
          aria-label="ซูมออก"
          className="flex size-11 items-center justify-center text-cafe-gold-soft sm:size-8 transition hover:text-cafe-cream disabled:opacity-35 focus-visible:outline-[3px] focus-visible:outline-cafe-gold"
        >
          <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-[2.2] [stroke-linecap:round] sm:size-4" aria-hidden>
            <path d="M5 12h14" />
          </svg>
        </button>
        <input
          type="range"
          min={MIN_ZOOM * 100}
          max={MAX_ZOOM * 100}
          step={1}
          value={Math.round(view.z * 100)}
          onChange={(event) => zoomAt(Number(event.target.value) / 100, frame.w / 2, frame.h / 2, false)}
          aria-label="ระดับการซูม"
          aria-valuetext={`ซูม ${view.z.toFixed(1)} เท่า`}
          className="h-11 w-24 cursor-pointer accent-cafe-gold sm:h-8 sm:w-28"
        />
        <button
          type="button"
          onClick={() => zoomAt(view.z + STEP, frame.w / 2, frame.h / 2, true)}
          disabled={view.z >= MAX_ZOOM}
          aria-label="ซูมเข้า"
          className="flex size-11 items-center justify-center text-cafe-gold-soft sm:size-8 transition hover:text-cafe-cream disabled:opacity-35 focus-visible:outline-[3px] focus-visible:outline-cafe-gold"
        >
          <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-[2.2] [stroke-linecap:round] sm:size-4" aria-hidden>
            <path d="M5 12h14M12 5v14" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => zoomAt(MIN_ZOOM, frame.w / 2, frame.h / 2, true)}
          disabled={view.z <= MIN_ZOOM}
          aria-label="ซูมออกสุด"
          className="flex size-11 items-center justify-center text-cafe-gold-soft sm:size-8 transition hover:text-cafe-cream disabled:opacity-35 focus-visible:outline-[3px] focus-visible:outline-cafe-gold"
        >
          <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round] sm:size-4" aria-hidden>
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
      </div>
    </div>
  );
}
