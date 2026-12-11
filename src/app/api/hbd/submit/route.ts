import { revalidatePath } from "next/cache";
import { after, NextResponse } from "next/server";

import {
  HBD_AVATAR_LIMITS,
  HBD_CARD_TEMPLATE,
  HBD_TEXT_LIMITS,
  textLength,
  type HbdContactChannel,
} from "@/lib/hbd-upload";
import { processHbdAvatar, processHbdCard } from "@/lib/hbd-image";
import { HBD_SENT_PATHS } from "@/lib/hbd-sent";
import {
  createHbdSubmission,
  HBD_STORAGE_BUCKET,
} from "@/lib/hbd-submissions-store";
import { notifyHbdNewCard } from "@/lib/pending-alerts";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

const ALLOWED_IMAGE = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Paths are random UUIDs, so stored files never change. */
const STORAGE_CACHE_SECONDS = "31536000";

function isContactChannel(value: string): value is HbdContactChannel {
  return value === "x" || value === "discord";
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json(
      { error: "ระบบอัปโหลดยังไม่พร้อม (Supabase)" },
      { status: 503 }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const displayName = String(form.get("displayName") ?? "").trim();
  const message = String(form.get("message") ?? "").trim();
  const contactChannelRaw = String(form.get("contactChannel") ?? "").trim();
  const contactHandle = String(form.get("contactHandle") ?? "").trim();
  const card = form.get("card");
  const avatar = form.get("avatar");

  if (!displayName) {
    return NextResponse.json({ error: "กรุณากรอกชื่อที่แสดง" }, { status: 400 });
  }
  // Checked before any file work or database write.
  if (textLength(displayName) > HBD_TEXT_LIMITS.nameMax) {
    return NextResponse.json(
      { error: `ชื่อที่แสดงยาวเกินไป (ไม่เกิน ${HBD_TEXT_LIMITS.nameMax} ตัวอักษร)` },
      { status: 400 }
    );
  }
  if (textLength(message) > HBD_TEXT_LIMITS.messageMax) {
    return NextResponse.json(
      { error: `ข้อความถึงมายด์ยาวเกินไป (ไม่เกิน ${HBD_TEXT_LIMITS.messageMax.toLocaleString("en-US")} ตัวอักษร)` },
      { status: 400 }
    );
  }
  if (!isContactChannel(contactChannelRaw)) {
    return NextResponse.json({ error: "ช่องทางติดต่อไม่ถูกต้อง" }, { status: 400 });
  }
  // "@" alone (the form adds it for X) counts as empty.
  if (!contactHandle.replace(/^@+/, "").trim()) {
    return NextResponse.json(
      { error: "กรุณากรอกชื่อช่องทางติดต่อ" },
      { status: 400 }
    );
  }
  if (!(card instanceof File) || card.size === 0) {
    return NextResponse.json({ error: "กรุณาอัปโหลดรูปการ์ด" }, { status: 400 });
  }
  if (!ALLOWED_IMAGE.has(card.type)) {
    return NextResponse.json(
      { error: "รูปการ์ดต้องเป็น JPEG · PNG · WebP" },
      { status: 400 }
    );
  }
  if (card.size > HBD_CARD_TEMPLATE.maxBytes) {
    return NextResponse.json(
      { error: `ไฟล์การ์ดใหญ่เกินไป (ไม่เกิน ${HBD_CARD_TEMPLATE.maxBytes / 1024 / 1024} MB)` },
      { status: 400 }
    );
  }

  if (avatar instanceof File && avatar.size > 0) {
    if (!ALLOWED_IMAGE.has(avatar.type)) {
      return NextResponse.json(
        { error: "รูปโปรไฟล์ต้องเป็น JPEG · PNG · WebP" },
        { status: 400 }
      );
    }
    if (avatar.size > HBD_AVATAR_LIMITS.maxBytes) {
      return NextResponse.json(
        { error: `ไฟล์รูปโปรไฟล์ใหญ่เกินไป (ไม่เกิน ${HBD_AVATAR_LIMITS.maxBytes / 1024 / 1024} MB)` },
        { status: 400 }
      );
    }
  }

  let cardImage: Awaited<ReturnType<typeof processHbdCard>>;
  let avatarImage: Awaited<ReturnType<typeof processHbdAvatar>> | null = null;
  try {
    cardImage = await processHbdCard(Buffer.from(await card.arrayBuffer()));
    if (avatar instanceof File && avatar.size > 0) {
      avatarImage = await processHbdAvatar(Buffer.from(await avatar.arrayBuffer()));
    }
  } catch {
    return NextResponse.json(
      { error: "อ่านไฟล์รูปไม่ได้ — ลองบันทึกเป็น JPEG หรือ PNG แล้วอัปใหม่" },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const id = crypto.randomUUID();
  const cardPath = `cards/${id}.${cardImage.extension}`;

  const { error: cardUploadError } = await supabase.storage
    .from(HBD_STORAGE_BUCKET)
    .upload(cardPath, cardImage.buffer, {
      contentType: cardImage.contentType,
      cacheControl: STORAGE_CACHE_SECONDS,
      upsert: false,
    });

  if (cardUploadError) {
    return NextResponse.json(
      { error: `อัปโหลดการ์ดไม่สำเร็จ: ${cardUploadError.message}` },
      { status: 500 }
    );
  }

  const { data: cardPublic } = supabase.storage
    .from(HBD_STORAGE_BUCKET)
    .getPublicUrl(cardPath);

  let avatarPath: string | null = null;
  let avatarUrl: string | null = null;

  if (avatarImage) {
    avatarPath = `avatars/${id}.${avatarImage.extension}`;
    const { error: avatarUploadError } = await supabase.storage
      .from(HBD_STORAGE_BUCKET)
      .upload(avatarPath, avatarImage.buffer, {
        contentType: avatarImage.contentType,
        cacheControl: STORAGE_CACHE_SECONDS,
        upsert: false,
      });

    if (avatarUploadError) {
      await supabase.storage.from(HBD_STORAGE_BUCKET).remove([cardPath]);
      return NextResponse.json(
        { error: `อัปโหลดรูปโปรไฟล์ไม่สำเร็จ: ${avatarUploadError.message}` },
        { status: 500 }
      );
    }

    const { data: avatarPublic } = supabase.storage
      .from(HBD_STORAGE_BUCKET)
      .getPublicUrl(avatarPath);
    avatarUrl = avatarPublic.publicUrl;
  }

  try {
    const row = await createHbdSubmission({
      displayName,
      message,
      contactChannel: contactChannelRaw,
      contactHandle,
      cardPath,
      cardUrl: cardPublic.publicUrl,
      avatarPath,
      avatarUrl,
    });

    // The sender's name shows on the sent lists (and the count) straight away.
    for (const path of HBD_SENT_PATHS) revalidatePath(path, "page");

    // Alert channel (11 Dec): every card — who sent it, how many wait, a link to review.
    // Runs after the reply, so the visitor never waits on Discord. The 09:00 / 21:00 digest still counts HBD too.
    after(() => notifyHbdNewCard({ id: row.id, displayName }));

    return NextResponse.json({
      ok: true,
      id: row.id,
      status: row.status,
    });
  } catch (error) {
    const paths = [cardPath, avatarPath].filter(Boolean) as string[];
    if (paths.length) {
      await supabase.storage.from(HBD_STORAGE_BUCKET).remove(paths);
    }
    const messageText =
      error instanceof Error ? error.message : "บันทึกไม่สำเร็จ";
    return NextResponse.json({ error: messageText }, { status: 500 });
  }
}
