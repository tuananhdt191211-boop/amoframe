"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/dal";
import { notify } from "@/lib/push";
import { PUSH_TYPES, isPushType } from "@/lib/push-types";
import { hit } from "@/lib/rate-limit";
import type { SiteLang } from "@/lib/site-lang";
import { getSiteLang } from "@/lib/site-lang-server";
import { stateIn } from "@/lib/site-messages";

/** Bật / tắt một loại thông báo cho mọi thiết bị của tài khoản */
export async function setPushType(type: string, on: boolean) {
  const user = await requireUser();
  if (!isPushType(type)) return { ok: false };
  const me = await db.user.findUnique({ where: { id: user.id }, select: { pushOff: true } });
  const off = new Set(me?.pushOff ?? []);
  if (on) off.delete(type);
  else off.add(type);
  await db.user.update({ where: { id: user.id }, data: { pushOff: PUSH_TYPES.map((t) => t.key).filter((k) => off.has(k)) } });
  return { ok: true };
}

/** Gửi thử một thông báo tới mọi thiết bị của mình */
export async function sendTestPush() {
  const lang = await getSiteLang();
  const r = await sendTestPushIn(lang);
  return stateIn(lang, r);
}

async function sendTestPushIn(lang: SiteLang) {
  const user = await requireUser();
  if (!hit(`push-test:${user.id}`, 5, 10 * 60_000)) return { ok: false, error: "Bạn gửi thử nhiều quá, chờ vài phút nhé" };
  const count = await db.pushSubscription.count({ where: { userId: user.id } });
  if (!count) return { ok: false, error: "Chưa có thiết bị nào bật thông báo" };
  // notify() bỏ qua loại đã tắt, nên gửi thử dưới một loại đang bật
  const me = await db.user.findUnique({ where: { id: user.id }, select: { pushOff: true } });
  const type = PUSH_TYPES.find((t) => !me?.pushOff.includes(t.key))?.key;
  if (!type) return { ok: false, error: "Bạn đang tắt mọi loại thông báo" };
  await notify([user.id], type, {
    title: lang === "en" ? "🔔 Notifications are working" : "🔔 Thông báo đã hoạt động",
    body: lang === "en" ? "You will get alerts like this even when the app is closed." : "Bạn sẽ nhận tin như thế này kể cả khi đã đóng app.",
    url: "/dashboard/account#thong-bao",
    tag: "test",
  });
  return { ok: true };
}

/** Gỡ một thiết bị khỏi danh sách nhận thông báo */
export async function removePushDevice(id: string) {
  const user = await requireUser();
  await db.pushSubscription.deleteMany({ where: { id, userId: user.id } });
  refresh();
  return { ok: true };
}
