"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

export type SceneMarker = {
  key: string;
  /** % of the picture. */
  x: number;
  y: number;
  node: ReactNode;
  /** Which side of the mark sits on the point: wide labels near an edge use start / end so they stay in the picture. */
  align?: "center" | "start" | "end";
  /** Part of the UI (a door, a "look" button): hidden with the eye button. Clues stay. */
  ui?: boolean;
  /** "bottom" = the point is where the mark stands (feet on a table); "top" = its top edge; default: its middle. */
  anchor?: "center" | "bottom" | "top";
  /** Only a picture (a cut-out over a sticker): taps go through it to whatever is underneath. */
  passThrough?: boolean;
  /** Name shown on a pointer at the frame edge while this mark is out of view (phones crop the picture). */
  seek?: string;
  /** What the pointer does when pressed. Default: slide the picture to the mark. A way to another scene just walks there. */
  seekGo?: () => void;
};

export type SeekSide = "left" | "right" | "up" | "down";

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
  /** Drawn over the frame, not moving with the picture (arrows to other scenes); hidden with the eye button. */
  controls?: ReactNode;
  /** Drawn over the frame and always shown (the how-to-play card). */
  overlay?: ReactNode;
  /** Draws the pointer for a `seek` mark that is out of view; `onGo` slides the picture to it. */
  seekButton?: (pointer: {
    label: string;
    side: SeekSide;
    direct: boolean;
    /** Zoomed in: draw just a small arrow (no words) that says "slide this way". */
    compact: boolean;
    onGo: () => void;
  }) => ReactNode;
  /** Left and right ends of the tool bar under the picture (the zoom tools sit in its middle). */
  barStart?: ReactNode;
  barEnd?: ReactNode;
  /** Size and look of the picture frame (the tool bar under it sizes itself). */
  className?: string;
};

/** 1 = the picture just covers the frame. */
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const STEP = 0.4;
/** A press that moves less than this is a tap (opens a clue), not a drag. Fingers wobble more than a mouse. */
const DRAG_PX = 6;
const DRAG_PX_TOUCH = 12;
/**
 * A `seek` mark counts as out of view only when its button could not be pressed: its point is past a
 * side edge (the button itself always opens into the picture), or within half a button of the top or bottom.
 * Otherwise the pointer would repeat a button that is already on screen.
 */
const SEEK_PAD_X = 2;
const SEEK_PAD_Y = 20;
/** Pointers sit off the middle of each side, clear of the arrows to other scenes; several on one side stack downwards. */
const SEEK_STEP_PX = 52;
/** Zoomed in: one small arrow per side, at the edge, level with the mark it points to. */
const SEEK_ARROW_PLACE: Record<SeekSide, string> = {
  left: "left-2 -translate-y-1/2",
  right: "right-2 -translate-y-1/2",
  up: "top-14 -translate-x-1/2",
  down: "bottom-2 -translate-x-1/2",
};
const SEEK_PLACE: Record<SeekSide, string> = {
  left: "left-2 top-[22%] -translate-y-1/2 sm:left-3",
  right: "right-2 top-[22%] -translate-y-1/2 sm:right-3",
  up: "top-[104px] left-1/2 -translate-x-1/2 sm:top-14",
  down: "bottom-16 left-1/2 -translate-x-1/2",
};

type View = { z: number; tx: number; ty: number };
/** `key` = the scene this view was placed for. */
type KeyedView = View & { key: string };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const noop = () => () => {};
/** iPhone Safari has no full screen for page elements, so the button only shows where it works. */
const canFullscreen = () => document.fullscreenEnabled;
function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

const TOOL_BUTTON =
  "flex size-11 items-center justify-center text-cafe-gold-soft transition hover:text-cafe-cream disabled:opacity-35 focus-visible:outline-[3px] focus-visible:outline-cafe-gold sm:size-8";
const TOOL_ICON =
  "size-5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round] sm:size-4";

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
  controls,
  overlay,
  seekButton,
  barStart,
  barEnd,
  className,
}: SceneViewerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [uiHidden, setUiHidden] = useState(false);
  const fullscreenOk = useSyncExternalStore(noop, canFullscreen, () => false);
  const fullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => !!rootRef.current && document.fullscreenElement === rootRef.current,
    () => false
  );
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen().catch(() => {});
  };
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
  const slop = useRef(DRAG_PX);
  const dragged = useRef(false);

  const startGesture = (current: View) => {
    const points = [...pointers.current.values()];
    const mid = points.reduce((acc, p) => ({ x: acc.x + p.x / points.length, y: acc.y + p.y / points.length }), { x: 0, y: 0 });
    const dist = points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;
    gesture.current = { x: mid.x, y: mid.y, view: current, dist, moved: gesture.current?.moved ?? false };
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // A new press starts clean: after a finger drag the browser sends no click, so the old
    // "that was a drag" flag would otherwise swallow the next real tap.
    if (!pointers.current.size) dragged.current = false;
    slop.current = event.pointerType === "mouse" ? DRAG_PX : DRAG_PX_TOUCH;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    startGesture(view);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;
    const points = [...pointers.current.values()];
    const mid = points.reduce((acc, p) => ({ x: acc.x + p.x / points.length, y: acc.y + p.y / points.length }), { x: 0, y: 0 });
    if (!g.moved && Math.hypot(mid.x - g.x, mid.y - g.y) < slop.current && points.length < 2) return;
    if (!g.moved) {
      g.moved = true;
      setMoved(true);
      setDragging(true);
      setSmooth(false);
      // Only now: capturing on press would steal the click from the clue buttons.
      try {
        frameRef.current?.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is already gone (lifted mid-move): the drag just ends with it.
      }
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

  /** Slides the picture so a mark sits in the middle of the frame. */
  const panTo = (marker: SceneMarker) => {
    setSmooth(true);
    setMoved(true);
    setView((current) => {
      const s = base * current.z;
      return fit({
        z: current.z,
        tx: frame.w / 2 - (marker.x / 100) * width * s,
        ty: frame.h / 2 - (marker.y / 100) * height * s,
      });
    });
  };

  const motion = smooth && !dragging ? "transition-transform duration-200 ease-out motion-reduce:transition-none" : "";
  const shown = scale > 0;

  // Buttons stay while zoomed, at the same size: a mark the zoom pushes out of view gets a pointer at
  // the frame edge instead, so there is always a way on. Only the eye button hides them.
  const hideUi = uiHidden;
  const zoomed = view.z > 1.02;

  // Marks to point at: named ones (doors, things to look at) that the cropped view leaves out.
  const seeks =
    shown && ready && !hideUi && seekButton
      ? markers.flatMap((marker) => {
          if (!marker.seek) return [];
          const mx = view.tx + (marker.x / 100) * width * scale;
          const my = view.ty + (marker.y / 100) * height * scale;
          const side: SeekSide | null =
            mx < SEEK_PAD_X
              ? "left"
              : mx > frame.w - SEEK_PAD_X
                ? "right"
                : my < SEEK_PAD_Y
                  ? "up"
                  : my > frame.h - SEEK_PAD_Y
                    ? "down"
                    : null;
          return side ? [{ marker, side, mx, my }] : [];
        })
      : [];

  return (
    // The picture frame with its tool bar underneath. Full screen: both fill the screen, the bar stays at the bottom.
    <div ref={rootRef} className={cn("flex flex-col", fullscreen && "h-full w-full bg-cafe-void")}>
      {/* Container for `cqw` sizes: marks and arrows scale with the frame width. */}
      <div className={cn("relative [container-type:inline-size]", fullscreen ? "min-h-0 flex-1" : className)}>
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
        <div
          className={cn("absolute inset-0 transition-opacity duration-300", fading || !shown || !ready ? "opacity-0" : "opacity-100")}
          // Width of the picture as drawn now: marks that belong in the photo (Mild-R stickers) size from it,
          // so they keep their size against the room in full screen and when zooming.
          style={{ "--pic-w": `${width * scale}px` } as CSSProperties}
        >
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
              // A mark whose point is out of view has a pointer at the edge instead; its clipped stub would only sit under it.
              hidden={(hideUi && marker.ui) || seeks.some((seek) => seek.marker.key === marker.key)}
              className={cn("absolute top-0 left-0", motion, marker.passThrough && "pointer-events-none")}
              style={{
                transform: `translate(${view.tx + (marker.x / 100) * width * scale}px, ${view.ty + (marker.y / 100) * height * scale}px)`,
              }}
            >
              <div
                className={cn(
                  marker.anchor === "bottom" ? "-translate-y-full" : marker.anchor === "top" ? "" : "-translate-y-1/2",
                  marker.align === "start" ? "" : marker.align === "end" ? "-translate-x-full" : "-translate-x-1/2"
                )}
              >
                {marker.node}
              </div>
            </div>
          ))}
        </div>

        {badge && !uiHidden ? <div className="pointer-events-none absolute top-3 left-3">{badge}</div> : null}
        {hideUi ? null : controls}
        {zoomed
          ? // Zoomed in: only a small arrow per side (no words), level with the nearest mark out that way; it slides the picture there.
            (["left", "right", "up", "down"] as const).map((side) => {
              const out = seeks.filter((seek) => seek.side === side);
              if (!out.length) return null;
              const past = (seek: (typeof out)[number]) =>
                side === "left" ? -seek.mx : side === "right" ? seek.mx - frame.w : side === "up" ? -seek.my : seek.my - frame.h;
              const near = out.reduce((best, seek) => (past(seek) < past(best) ? seek : best));
              const along =
                side === "left" || side === "right"
                  ? // Left side: stay above the little map in the bottom corner.
                    { top: clamp(near.my, 70, frame.h - (side === "left" ? 96 : 40)) }
                  : { left: clamp(near.mx, 120, frame.w - 60) };
              return (
                <div key={`seek-${side}`} className={cn("absolute", SEEK_ARROW_PLACE[side])} style={along}>
                  {seekButton?.({
                    label: near.marker.seek ?? "",
                    side,
                    direct: false,
                    compact: true,
                    onGo: () => panTo(near.marker),
                  })}
                </div>
              );
            })
          : seeks.map(({ marker, side }, index) => {
              const before = seeks.slice(0, index).filter((other) => other.side === side).length;
              const step = before * SEEK_STEP_PX;
              return (
                <div
                  key={`seek-${marker.key}`}
                  className={cn("absolute", SEEK_PLACE[side])}
                  style={side === "down" ? { marginBottom: step } : { marginTop: step }}
                >
                  {seekButton?.({
                    label: marker.seek ?? "",
                    side,
                    direct: !!marker.seekGo,
                    compact: false,
                    onGo: marker.seekGo ?? (() => panTo(marker)),
                  })}
                </div>
              );
            })}
        {overlay}

        {!moved && !uiHidden ? (
          <p className="pointer-events-none absolute top-3 right-3 hidden bg-cafe-deep/85 px-3 py-1.5 text-[13px] text-cafe-cream ring-1 ring-cafe-gold/40 sm:block">
            ลากเพื่อมองรอบ ๆ · ซูมได้ที่แถบด้านล่าง
          </p>
        ) : null}

        {/* Where the frame is in the whole picture. */}
        {shown && !uiHidden ? (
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
      </div>

      {/* Tool bar under the picture: how to play · zoom (− / bar / + / whole view) · hide buttons · full screen · start again. */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 border border-t-0 border-cafe-gold/35 bg-cafe-deep/85 px-3 py-0.5 sm:grid sm:grid-cols-[1fr_auto_1fr]",
          !fullscreen && "-mx-5 border-x-0 sm:mx-0 sm:border-x"
        )}
      >
        <div className="flex min-h-11 items-center justify-self-start sm:min-h-8">{barStart}</div>
        <div className="order-first flex w-full items-center justify-center gap-0.5 sm:order-none sm:w-auto">
        <button
          type="button"
          onClick={() => zoomAt(view.z - STEP, frame.w / 2, frame.h / 2, true)}
          disabled={view.z <= MIN_ZOOM}
          aria-label="ซูมออก"
          className={TOOL_BUTTON}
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
          className={TOOL_BUTTON}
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
          className={TOOL_BUTTON}
        >
          <svg viewBox="0 0 24 24" className={TOOL_ICON} aria-hidden>
            <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" />
          </svg>
        </button>
        <span className="mx-0.5 h-5 w-px bg-cafe-gold/40" aria-hidden />
        <button
          type="button"
          onClick={() => setUiHidden((hidden) => !hidden)}
          aria-pressed={uiHidden}
          aria-label={uiHidden ? "แสดงปุ่มบนรูป" : "ซ่อนปุ่มบนรูป"}
          title={uiHidden ? "แสดงปุ่มบนรูป" : "ซ่อนปุ่มบนรูป"}
          className={TOOL_BUTTON}
        >
          <svg viewBox="0 0 24 24" className={TOOL_ICON} aria-hidden>
            {uiHidden ? (
              <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-2.6 3.6M6.6 6.6C4.4 8 2.8 10.2 2 12c1 2.5 5 7 10 7a9.6 9.6 0 0 0 5.4-1.6" />
            ) : (
              <path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z" />
            )}
          </svg>
        </button>
        {fullscreenOk ? (
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-pressed={fullscreen}
            aria-label={fullscreen ? "ออกจากเต็มจอ" : "เต็มจอ"}
            title={fullscreen ? "ออกจากเต็มจอ" : "เต็มจอ"}
            className={TOOL_BUTTON}
          >
            <svg viewBox="0 0 24 24" className={TOOL_ICON} aria-hidden>
              <path d={fullscreen ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} />
            </svg>
          </button>
        ) : null}
        </div>
        <div className="flex min-h-11 items-center justify-self-end sm:min-h-8">{barEnd}</div>
      </div>
    </div>
  );
}
