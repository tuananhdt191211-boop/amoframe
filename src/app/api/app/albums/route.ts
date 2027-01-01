import { randomBytes } from "node:crypto";
import { revalidateTag } from "next/cache";
import { ApiError, appRoute, appStudio, readBody } from "@/lib/app-api";
import { readAlbums } from "@/lib/app-data";
import { albumLock } from "@/lib/app-album";
import { db } from "@/lib/db";
import { slugify } from "@/lib/slug";
import { studioProfileTag } from "@/lib/studio-tags";

export async function GET(request: Request) {
  return appRoute(request, async () => readAlbums(await appStudio()));
}

/** Tạo album giao ảnh từ điện thoại: { title, passcode?, clientId? }. Có PIN thì khách mở bằng PIN, không thì chỉ chủ xem; công khai thì chỉnh trên web */
export async function POST(request: Request) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const body = await readBody(request);
    const title = String(body.title ?? "").trim().replace(/\s+/g, " ");
    if (title.length < 2 || title.length > 80) throw new ApiError("Nhập tên album", 400, { fields: { title: "Nhập tên album" } });
    const lock = body.passcode ? await albumLock(body.passcode) : { visibility: "PRIVATE" as const };
    const clientId = typeof body.clientId === "string" && body.clientId ? body.clientId : null;
    if (clientId && !(await db.studioClient.count({ where: { id: clientId, profileId: profile.id } }))) throw new ApiError("Không tìm thấy khách này", 404);
    // Đuôi ngẫu nhiên: hai album cùng tên không trùng link, và link không đoán được từ tên khách
    const slug = `${slugify(title) || "album"}-${randomBytes(3).toString("hex")}`;
    const album = await db.studioAlbum.create({
      data: { profileId: profile.id, title, slug, ...lock, clientId, allowProofing: true, photoOrder: "SHOT" },
      select: { id: true },
    });
    revalidateTag(studioProfileTag(profile.username), { expire: 0 });
    return (await readAlbums(profile, { id: album.id }))[0];
  });
}
