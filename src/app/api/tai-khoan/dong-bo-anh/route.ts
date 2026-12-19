import { syncAvatars } from "@/lib/avatar-sync";
import { getCurrentUser } from "@/lib/dal";
import { hit } from "@/lib/rate-limit";

/** Đồng bộ một lần ảnh tài khoản ↔ ảnh Studio đang lệch nhau (gọi từ AvatarSync trong /dashboard) */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false }, { status: 401 });
  if (!hit(`avatar-sync:${user.id}`, 5, 60 * 60_000)) return Response.json({ ok: false }, { status: 429 });
  try {
    return Response.json({ ok: true, changed: await syncAvatars(user.id) });
  } catch (err) {
    console.error("avatar sync:", err);
    return Response.json({ ok: false }, { status: 500 });
  }
}
