import { ApiError, appRoute, appStudio, readBody } from "@/lib/app-api";
import type { AppPush } from "@/lib/app-types";
import { db } from "@/lib/db";
import { vapidKeys } from "@/lib/push";
import { STUDIO_PUSH_TYPES } from "@/lib/push-route";
import { sendTestPushTo, setPushTypeFor } from "@/lib/push-settings";
import { PUSH_TYPES } from "@/lib/push-types";

/** Cài đặt thông báo của app Studio. Bản cài từ web đăng ký máy qua /api/push/subscribe kèm app: "studio" */
export async function GET(request: Request) {
  return appRoute(request, async (): Promise<AppPush> => {
    const { userId } = await appStudio();
    const [{ publicKey }, me] = await Promise.all([vapidKeys(), db.user.findUnique({ where: { id: userId }, select: { pushOff: true } })]);
    return {
      publicKey,
      types: STUDIO_PUSH_TYPES.map((key) => {
        const t = PUSH_TYPES.find((x) => x.key === key)!;
        // Loại "plan" chung với hạn thiệp; trong app này chỉ nói về dung lượng Studio
        const plan = key === "plan" && { vi: "Hạn gói dung lượng", en: "Storage plan expiry", hintVi: "Nhắc trước khi gói dung lượng Studio hết hạn", hintEn: "A reminder before your Studio storage plan ends" };
        return { key, on: !me?.pushOff.includes(key), vi: t.label, en: t.en, hintVi: t.hint, hintEn: t.hintEn, ...plan };
      }),
    };
  });
}

export async function PATCH(request: Request) {
  return appRoute(request, async () => {
    const { userId } = await appStudio();
    const { type, on } = await readBody(request);
    const key = STUDIO_PUSH_TYPES.find((k) => k === type);
    if (!key || typeof on !== "boolean") throw new ApiError("Dữ liệu thông báo không hợp lệ");
    await setPushTypeFor(userId, key, on);
    return { ok: true };
  });
}

/** Gửi thử */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const { userId } = await appStudio();
    const r = await sendTestPushTo(userId, lang, "/dashboard/studio", STUDIO_PUSH_TYPES.filter((k) => k !== "plan"));
    if (!r.ok) throw new ApiError(r.error!);
    return { ok: true };
  });
}
