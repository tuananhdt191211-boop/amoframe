import { randomBytes } from "node:crypto";
import { getCurrentUser } from "@/lib/dal";
import { mediaUrl } from "@/lib/media";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";
import { putFile } from "@/lib/storage";

const MAX_QR_BYTES = 2 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return Response.json({ error: msgIn(await getSiteLang(), "Vui lòng đăng nhập lại") }, { status: 401 });
    }
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return Response.json({ error: "Thiếu file ảnh QR" }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_QR_BYTES) {
      return Response.json({ error: "Ảnh QR không hợp lệ (tối đa 2MB)" }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const key = `qr/${user.id}/${randomBytes(8).toString("hex")}.png`;
    await putFile(key, buf);

    return Response.json({ ok: true, key, url: mediaUrl(key) });
  } catch (err) {
    console.error(err);
    return Response.json({ error: msgIn(await getSiteLang(), "Có lỗi xảy ra, vui lòng thử lại") }, { status: 500 });
  }
}
