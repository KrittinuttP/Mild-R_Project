import { NextResponse } from "next/server";

import { DOWNLOAD_HOSTS, safeDownloadName } from "@/lib/media-download";

export const runtime = "nodejs";

const MAX_BYTES = 20 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/** Only images from known hosts: never an open proxy. */
function isAllowed(url: URL): boolean {
  if (url.protocol !== "https:" || url.username || url.password) return false;
  if ((DOWNLOAD_HOSTS as readonly string[]).includes(url.hostname)) return true;
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!supabase) return false;
  try {
    return url.host === new URL(supabase).host && url.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

function fail(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

/** GET /api/media/download?url=<image>&name=<file name> → the image as an attachment. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  let target: URL;
  try {
    target = new URL(searchParams.get("url") ?? "");
  } catch {
    return fail(400, "ลิงก์รูปไม่ถูกต้อง");
  }
  if (!isAllowed(target)) return fail(400, "ดาวน์โหลดรูปจากที่นี่ไม่ได้");

  let upstream: Response;
  try {
    upstream = await fetch(target, { redirect: "error", cache: "no-store" });
  } catch {
    return fail(502, "ดาวน์โหลดไม่สำเร็จ");
  }
  if (!upstream.ok) return fail(upstream.status === 404 ? 404 : 502, "ดาวน์โหลดไม่สำเร็จ");

  const type = (upstream.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const extension = EXTENSIONS[type];
  if (!extension) return fail(415, "ไฟล์นี้ไม่ใช่รูป");
  if (Number(upstream.headers.get("content-length") ?? 0) > MAX_BYTES) return fail(413, "ไฟล์ใหญ่เกินไป");

  const body = new Uint8Array(await upstream.arrayBuffer());
  if (body.byteLength > MAX_BYTES) return fail(413, "ไฟล์ใหญ่เกินไป");

  const filename = `${safeDownloadName(searchParams.get("name"))}.${extension}`;
  const asciiName = filename.replace(/[^\x20-\x7e]/g, "").replace(/^[-.]+/, "") || `mild-r-image.${extension}`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(body.byteLength),
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
