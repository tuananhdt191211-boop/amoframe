"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/dal";
import { getSiteLang } from "@/lib/site-lang-server";
import { stateIn } from "@/lib/site-messages";
import { isCreatorRole } from "@/lib/studio-tags";
import { isWmPosition, wmSettings } from "@/lib/studio-watermark";
import type { StudioActionState } from "./studio";

/** Lưu vị trí / cỡ / độ đậm logo của Studio. Áp dụng cho ảnh tải lên từ giờ (ảnh cũ đã đóng logo sẵn). */
export async function saveWatermarkSettings(_prev: StudioActionState, formData: FormData): Promise<StudioActionState> {
  return stateIn(await getSiteLang(), await saveIn(formData));
}

async function saveIn(formData: FormData): Promise<StudioActionState> {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true } });
  if (!profile || !isCreatorRole(profile.role)) return { error: "Không tìm thấy Studio" };
  const position = String(formData.get("position") ?? "");
  if (!isWmPosition(position)) return { error: "Vị trí logo không hợp lệ" };
  const s = wmSettings({ watermarkPosition: position, watermarkScale: Number(formData.get("scale")), watermarkOpacity: Number(formData.get("opacity")) });
  await db.creatorProfile.update({ where: { id: profile.id }, data: { watermarkPosition: s.position, watermarkScale: s.scale, watermarkOpacity: s.opacity } });
  refresh();
  return { ok: true };
}
