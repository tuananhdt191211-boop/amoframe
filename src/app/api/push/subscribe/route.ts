import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { deviceName } from "@/lib/push";
import { hit } from "@/lib/rate-limit";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";

const subSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
  /** App Amoframe Studio gửi "studio" */
  app: z.literal("studio").optional(),
});

/**
 * Lưu địa chỉ nhận thông báo của thiết bị này (PushSubscription từ trình duyệt).
 * Cùng một máy đăng nhập tài khoản khác thì địa chỉ chuyển sang tài khoản mới (endpoint là duy nhất).
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: msgIn(await getSiteLang(), "Đăng nhập để bật thông báo") }, { status: 401 });
  if (!hit(`push-sub:${user.id}`, 20, 60 * 60_000)) return Response.json({ error: msgIn(await getSiteLang(), "Thử lại sau ít phút") }, { status: 429 });
  const parsed = subSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: msgIn(await getSiteLang(), "Dữ liệu thông báo không hợp lệ") }, { status: 400 });
  const { endpoint, keys } = parsed.data;
  const app = parsed.data.app ?? null;
  const device = deviceName(req.headers.get("user-agent") ?? "");
  await db.pushSubscription.upsert({
    where: { endpoint },
    create: { userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, device, app },
    update: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth, device, app },
  });
  return Response.json({ ok: true });
}

/** Tắt thông báo trên thiết bị này */
export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: true });
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint === "string") await db.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: user.id } });
  return Response.json({ ok: true });
}
