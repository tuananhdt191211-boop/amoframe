import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { photoFileKey } from "@/lib/media";
import { PHOTO_SELECT, cleanupOrphans } from "@/lib/photobooks";
import { hit } from "@/lib/rate-limit";
import { tr } from "@/lib/site-lang-server";
import { putFile } from "@/lib/storage";

const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Tải MỘT ảnh cho photobook (cần đăng nhập). Ảnh được xoay đúng chiều, bỏ EXIF (vị trí GPS…), lưu hai cỡ WebP
 * dưới book/{userId}/…, phát qua /media bằng khóa ngẫu nhiên. saveBook gắn ảnh vào sách khi lưu.
 */
export async function POST(req: Request) {
  const fail = async (status: number, vi: string, en: string) => Response.json({ error: await tr(vi, en) }, { status });
  const user = await getCurrentUser();
  if (!user) return fail(401, "Đăng nhập để tải ảnh", "Log in to upload photos");
  if (!hit(`photobook-photo:${user.id}`, 180, 60 * 60_000)) return fail(429, "Bạn tải ảnh nhanh quá, thử lại sau ít phút", "Too many uploads, try again in a few minutes");

  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return fail(400, "Thiếu file ảnh", "No photo received");
  if (file.size > MAX_BYTES) return fail(413, "Ảnh quá lớn (tối đa 20MB)", "The photo is too large (20MB at most)");

  let lg: { data: Buffer; info: { width: number; height: number } }, sm: Buffer;
  try {
    const base = sharp(Buffer.from(await file.arrayBuffer()), { failOn: "error" }).rotate();
    [lg, sm] = await Promise.all([
      base.clone().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true }),
      base.clone().resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true }).webp({ quality: 75 }).toBuffer(),
    ]);
  } catch {
    return fail(400, "Không đọc được ảnh. Hãy thử ảnh JPG hoặc PNG khác.", "Could not read this photo. Try another JPG or PNG.");
  }

  const key = `book/${user.id.toLowerCase()}/${randomBytes(12).toString("hex")}`;
  try {
    await Promise.all([putFile(photoFileKey(key, "lg"), lg.data), putFile(photoFileKey(key, "sm"), sm)]);
  } catch (err) {
    console.error(err);
    return fail(500, "Không lưu được ảnh, vui lòng thử lại", "Could not save the photo, please try again");
  }
  const photo = await db.photobookPhoto.create({ data: { ownerId: user.id, key, width: lg.info.width, height: lg.info.height }, select: PHOTO_SELECT });
  await cleanupOrphans(user.id);
  return Response.json(photo);
}
