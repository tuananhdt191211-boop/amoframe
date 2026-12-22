"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/dal";
import { sendTestPushTo, setPushTypeFor } from "@/lib/push-settings";
import { isPushType } from "@/lib/push-types";
import { getSiteLang } from "@/lib/site-lang-server";
import { stateIn } from "@/lib/site-messages";

/** Bật / tắt một loại thông báo cho mọi thiết bị của tài khoản */
export async function setPushType(type: string, on: boolean) {
  const user = await requireUser();
  if (!isPushType(type)) return { ok: false };
  await setPushTypeFor(user.id, type, on);
  return { ok: true };
}

/** Gửi thử một thông báo tới mọi thiết bị của mình */
export async function sendTestPush(): Promise<{ ok: boolean; error?: string }> {
  const lang = await getSiteLang();
  const user = await requireUser();
  return stateIn(lang, await sendTestPushTo(user.id, lang, "/dashboard/account#thong-bao"));
}

/** Gỡ một thiết bị khỏi danh sách nhận thông báo */
export async function removePushDevice(id: string) {
  const user = await requireUser();
  await db.pushSubscription.deleteMany({ where: { id, userId: user.id } });
  refresh();
  return { ok: true };
}
