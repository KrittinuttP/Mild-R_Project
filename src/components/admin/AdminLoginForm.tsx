"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Unlock } from "lucide-react";

import { BackLink } from "@/components/layout/BackLink";
import { R_CTA_PRIMARY_CLASS, R_EYEBROW_CLASS, R_META_CLASS } from "@/lib/site-ui";
import { cn } from "@/lib/utils";

type AdminLoginFormProps = {
  /** Checked admin page to open after unlocking (from `?next=`). */
  next: string | null;
};

/** Team password form for /admin. The page itself shows the dashboard once the session cookie is set. */
export function AdminLoginForm({ next }: AdminLoginFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "ปลดล็อกไม่สำเร็จ");
        return;
      }
      setPassword("");
      if (next) router.replace(next);
      else router.refresh();
    } catch {
      setError("ต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md pt-8">
      <form onSubmit={unlock} className="relative overflow-hidden rounded-3xl r-card p-7 ring-1 ring-r-line sm:p-9">
        <div className="flex items-center gap-3.5">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-r-pri/15 text-r-pri ring-1 ring-r-pri/40">
            <Lock className="size-6" aria-hidden />
          </div>
          <div>
            <p className={R_META_CLASS}>Mild-R admin</p>
            <h1 className="text-2xl font-semibold text-r-text">เข้าหลังบ้าน</h1>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-r-text-2">
          ใส่รหัสทีมเพื่อตรวจงานที่ส่งมา จัดการ Moments และดูสถานะระบบ
          {next ? " ปลดล็อกแล้วจะพากลับไปหน้าที่เปิดไว้" : ""}
        </p>

        <label className="mt-6 block">
          <span className={R_EYEBROW_CLASS}>รหัสทีม</span>
          <div className="relative mt-2 flex items-center">
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              placeholder="ใส่รหัสทีม…"
              className="w-full rounded-2xl bg-white/[0.03] px-4 py-3 pr-11 text-sm text-r-text ring-1 ring-r-line outline-none ring-inset placeholder:text-r-text-3/60 focus:ring-2 focus:ring-r-pri/40"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-3 p-1.5 text-r-text-3 transition hover:text-r-text"
              aria-label={showPassword ? "ซ่อนรหัส" : "แสดงรหัส"}
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          </div>
        </label>

        {error ? (
          <p role="alert" className="mt-3.5 flex items-center gap-2 rounded-xl bg-red-500/10 px-3.5 py-2 text-xs text-red-200 ring-1 ring-red-500/30">
            <span aria-hidden className="size-1.5 rounded-full bg-red-400" />
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy || password.length === 0}
          className={cn(R_CTA_PRIMARY_CLASS, "mt-6 flex w-full items-center justify-center gap-2 font-semibold disabled:opacity-60")}
        >
          <Unlock className="size-4" aria-hidden />
          {busy ? "กำลังตรวจรหัส…" : "ปลดล็อก"}
        </button>

        <div className="mt-5 border-t border-r-line pt-4 text-center">
          <BackLink href="/">กลับหน้าหลัก</BackLink>
        </div>
      </form>
    </div>
  );
}
