"use client";

import { useSyncExternalStore } from "react";

import { GOLD_BUTTON, WALL_NOTE } from "@/components/cafe/hunt/HuntFrame";
import { cn } from "@/lib/utils";

/** Browsers inside chat / social apps keep their own storage, apart from Safari or Chrome. */
const IN_APP_BROWSER = /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|TikTok|Twitter/i;

const noSubscription = () => () => {};
const isInAppBrowser = () => IN_APP_BROWSER.test(window.navigator.userAgent);

/** True when the page is open inside an app's own browser (false on the server). */
export function useInAppBrowser() {
  return useSyncExternalStore(noSubscription, isInAppBrowser, () => false);
}

/** Warnings about where the stamps are kept: storage refused, or an in-app browser. */
export function HuntStorageAlerts({ broken, inApp }: { broken: boolean; inApp: boolean }) {
  return (
    <>
      {broken ? (
        <p role="alert" className={cn(WALL_NOTE, "mt-5")}>
          เครื่องนี้บันทึกตราประทับไม่ได้ ตราจะหายเมื่อปิดหน้านี้
          ลองปิดโหมดไม่ระบุตัวตน หรือเปิดด้วยเบราว์เซอร์หลักของเครื่องแล้วสแกนใหม่
        </p>
      ) : null}
      {inApp ? (
        <p className={cn(WALL_NOTE, "mt-5")}>
          ตอนนี้เปิดอยู่ในเบราว์เซอร์ของแอป ตราที่เก็บในนี้จะไม่รวมกับตราใน Safari หรือ Chrome
          แนะนำให้เปิดลิงก์นี้ใน Safari หรือ Chrome แล้วใช้ตัวเดียวจนครบ
        </p>
      ) : null}
    </>
  );
}

/** "Stamps live on this phone only" + a link to the full notice. */
export function HuntStorageWarning({ onReadAll }: { onReadAll: () => void }) {
  return (
    <section
      aria-label="คำเตือนเรื่องเก็บข้อมูล"
      className={cn(WALL_NOTE, "mt-[22px] flex gap-3")}
    >
      <svg
        viewBox="0 0 24 24"
        className="mt-0.5 size-5 shrink-0 fill-none stroke-cafe-gold-soft stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
        aria-hidden
      >
        <path d="M12 3 L22 20 H2 Z" />
        <path d="M12 10 v5 M12 17.5 v0.5" />
      </svg>
      <div className="min-w-0">
        <p>
          ตราเก็บไว้ในมือถือเครื่องนี้เท่านั้น
          อย่าล้างประวัติหรือเปลี่ยนเบราว์เซอร์จนกว่าจะส่งชื่อ
        </p>
        <button
          type="button"
          onClick={onReadAll}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-cafe-gold-soft underline underline-offset-4 transition hover:text-cafe-cream focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-cafe-gold"
        >
          อ่านคำเตือนทั้งหมด
        </button>
      </div>
    </section>
  );
}

/** Bar that sticks to the bottom of the screen while the page scrolls. */
export const HUNT_STICKY_BAR =
  "sticky bottom-0 z-30 -mx-5 mt-6 bg-[linear-gradient(rgba(15,42,36,0),var(--color-cafe-ground)_40%)] px-5 pt-10 pb-[max(22px,env(safe-area-inset-bottom))] sm:-mx-8 sm:px-8";

/** The gold "open the camera" button. */
export function HuntScanButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(GOLD_BUTTON, "relative min-h-[58px] overflow-hidden text-lg font-bold")}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-6 shrink-0 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
        aria-hidden
      >
        <path d="M4 8 V5 a1 1 0 0 1 1 -1 h3 M16 4 h3 a1 1 0 0 1 1 1 v3 M20 16 v3 a1 1 0 0 1 -1 1 h-3 M8 20 H5 a1 1 0 0 1 -1 -1 v-3" />
        <path d="M8 8 h3 v3 H8 z M13 13 h3 v3 h-3 z M13 8 h3 M8 13 v3 h3" />
      </svg>
      {label}
      {/* A short glint every few seconds; CSS only, off with reduced motion. */}
      <span
        className="animate-cafe-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-[linear-gradient(100deg,transparent,rgba(255,250,225,.7),transparent)] motion-reduce:hidden"
        aria-hidden
      />
    </button>
  );
}
