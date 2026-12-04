"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Marks the history entry pushed while the camera is open (Back closes it). */
const SCAN_QUERY = "scan";

function scannerInUrl() {
  return new URLSearchParams(window.location.search).has(SCAN_QUERY);
}

/**
 * Where to go once the camera has closed.
 * `form`: every mission is done, show the prize draw form.
 * `case`: back to the case file.
 */
export type HuntScannerNext = "form" | "case";

/**
 * Open / close state of the in-page camera. The camera gets its own history
 * entry, so the phone's Back gesture closes it instead of leaving the page.
 * `onClosed` runs after the camera is gone and the address is the page's own
 * again — the safe moment to scroll or move to another page.
 */
export function useHuntScanner(onClosed?: (next?: HuntScannerNext) => void) {
  const [open, setOpen] = useState(false);
  /** Same as `open`, readable inside the history listener. */
  const openRef = useRef(false);
  const nextRef = useRef<HuntScannerNext | undefined>(undefined);
  const onClosedRef = useRef(onClosed);
  useEffect(() => {
    onClosedRef.current = onClosed;
  });

  const finish = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    setOpen(false);
    const next = nextRef.current;
    nextRef.current = undefined;
    window.setTimeout(() => onClosedRef.current?.(next), 0);
  }, []);

  const openScanner = useCallback(() => {
    if (!scannerInUrl()) window.history.pushState(null, "", `?${SCAN_QUERY}`);
    openRef.current = true;
    setOpen(true);
  }, []);

  const closeScanner = useCallback(
    (next?: HuntScannerNext) => {
      nextRef.current = next;
      if (scannerInUrl()) {
        window.history.back();
      } else {
        finish();
      }
    },
    [finish]
  );

  useEffect(() => {
    const onPop = () => {
      if (!scannerInUrl()) finish();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [finish]);

  return { scannerOpen: open, openScanner, closeScanner };
}
