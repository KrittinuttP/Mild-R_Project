import { Download } from "lucide-react";

import { imageDownload } from "@/lib/media-download";
import { cn } from "@/lib/utils";

type DownloadImageButtonProps = {
  src: string;
  /** Saved file name without extension, e.g. "mild-r-live-cover-abc123". */
  name: string;
  className?: string;
};

/** "ดาวน์โหลด" pill for a lightbox header (`headerAside`). */
export function DownloadImageButton({ src, name, className }: DownloadImageButtonProps) {
  const { href, download } = imageDownload(src, name);
  return (
    <a
      href={href}
      download={download}
      aria-label="ดาวน์โหลดรูปนี้"
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm text-r-text-2 ring-1 ring-r-line transition ring-inset",
        "hover:bg-white/[0.06] hover:text-r-text",
        "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-r-acc",
        className
      )}
    >
      <Download className="size-4" aria-hidden />
      <span className="hidden sm:inline">ดาวน์โหลด</span>
    </a>
  );
}
