import "server-only";
import { db } from "./db";
import { notify } from "./push";
import { PUSH_TYPES, type PushType } from "./push-types";
import { hit } from "./rate-limit";
import type { SiteLang } from "./site-lang";

/** Cài đặt thông báo của tài khoản, dùng chung cho trang Tài khoản và app Amoframe Studio */

/** Bật / tắt một loại thông báo cho mọi thiết bị của tài khoản */
export async function setPushTypeFor(userId: string, type: PushType, on: boolean) {
  const me = await db.user.findUnique({ where: { id: userId }, select: { pushOff: true } });
  const off = new Set(me?.pushOff ?? []);
  if (on) off.delete(type);
  else off.add(type);
  await db.user.update({ where: { id: userId }, data: { pushOff: PUSH_TYPES.map((t) => t.key).filter((k) => off.has(k)) } });
}

/** Gửi thử một thông báo; `types` là các loại được phép dùng để thử (app Studio chỉ nhận tin Studio) */
export async function sendTestPushTo(userId: string, lang: SiteLang, url: string, types: readonly PushType[] = PUSH_TYPES.map((t) => t.key)) {
  if (!hit(`push-test:${userId}`, 5, 10 * 60_000)) return { ok: false, error: "Bạn gửi thử nhiều quá, chờ vài phút nhé" };
  const count = await db.pushSubscription.count({ where: { userId } });
  if (!count) return { ok: false, error: "Chưa có thiết bị nào bật thông báo" };
  // notify() bỏ qua loại đã tắt, nên gửi thử dưới một loại đang bật
  const me = await db.user.findUnique({ where: { id: userId }, select: { pushOff: true } });
  const type = types.find((t) => !me?.pushOff.includes(t));
  if (!type) return { ok: false, error: "Bạn đang tắt mọi loại thông báo" };
  await notify([userId], type, {
    title: lang === "en" ? "🔔 Notifications are working" : "🔔 Thông báo đã hoạt động",
    body: lang === "en" ? "You will get alerts like this even when the app is closed." : "Bạn sẽ nhận tin như thế này kể cả khi đã đóng app.",
    url,
    tag: "test",
  });
  return { ok: true };
}
