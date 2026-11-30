"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

import { cn } from "@/lib/utils";

/** Copies the full URL of a site path (this origin + path) for pasting into posts. */
export function CopyLinkButton({ path, label }: { path: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
      setCopied(true);
    } catch {
      /* clipboard blocked: the link next to the button still works */
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={copied ? `คัดลอกลิงก์${label}แล้ว` : `คัดลอกลิงก์${label}`}
      className={cn(
        "inline-flex h-9 flex-none items-center gap-1.5 rounded-full px-3 text-xs ring-1 ring-inset transition",
        "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc",
        copied ? "text-r-acc ring-r-acc/40" : "text-r-text-2 ring-r-line hover:text-r-text"
      )}
    >
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? "คัดลอกแล้ว" : "คัดลอก"}
    </button>
  );
}
