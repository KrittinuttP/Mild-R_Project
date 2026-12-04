import { NextResponse } from "next/server";

import { cafeHunt } from "@/lib/cafe-hunt";
import { cafeHuntTokens, resolveCafeHuntToken } from "@/lib/cafe-hunt-tokens";

export const runtime = "nodejs";

/**
 * What a scanned code stamps: a piece of evidence or a staff mission. Lets
 * the in-page scanner stamp without leaving the camera. Only answers for one
 * code at a time; the lists never leave the server. Codes are 16+ random
 * characters, so trying codes one by one here is not a practical way to find
 * them.
 */
export async function POST(request: Request) {
  if (!cafeHuntTokens()) {
    return NextResponse.json(
      { error: "กิจกรรมยังไม่พร้อม" },
      { status: 503 }
    );
  }

  let token: unknown;
  try {
    ({ token } = (await request.json()) as { token?: unknown });
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const target =
    typeof token === "string" && token.length <= 200
      ? resolveCafeHuntToken(token)
      : null;

  if (target?.kind === "mission") {
    return NextResponse.json({
      ok: true,
      kind: "mission",
      missionId: target.missionId,
    });
  }

  const item =
    target?.kind === "evidence" ? cafeHunt.items[target.index] : undefined;
  if (!target || target.kind !== "evidence" || !item) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    kind: "evidence",
    index: target.index,
    itemId: item.id,
  });
}
