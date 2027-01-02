"use server";

import { Prisma } from "@/generated/prisma/client";
import { getMyWedding } from "@/lib/dal";
import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { PLANS } from "@/lib/plans";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";
import { readMusicPlan } from "@/lib/wedding-songs";
import { SONG_IDS } from "@/lib/wedding-songs-data";

/**
 * Lưu danh sách nhạc ngày cưới (trang /dashboard/[id]/music tự lưu sau mỗi thay đổi).
 * Không updateTag thiệp: danh sách này riêng tư, getPublicWedding bỏ cột musicPlan.
 */
export async function saveMusicPlan(weddingId: string, raw: unknown): Promise<{ ok: boolean; message?: string }> {
  const wedding = await getMyWedding(weddingId);
  const fail = async (vi: string) => ({ ok: false, message: msgIn(await getSiteLang(), vi) });
  if (!PLANS[wedding.plan].musicIdeas) return fail("Gợi ý nhạc ngày cưới dành cho gói Premium trở lên");
  const plan = readMusicPlan(raw, SONG_IDS);
  if (!plan) return fail("Yêu cầu không hợp lệ");
  await db.wedding.update({ where: { id: wedding.id }, data: { musicPlan: plan as unknown as Prisma.InputJsonValue } });
  refresh();
  return { ok: true };
}
