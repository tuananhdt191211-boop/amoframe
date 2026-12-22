import crypto from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { type AuthUserLike, editableAlbumWhere } from "@/lib/permissions";
import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { deleteFile, putFile } from "@/lib/storage";
import { STUDIO_IMAGE_TYPES, renderPreview } from "@/lib/studio-ingest";
import { STUDIO_FEED_TAG, storageLimitOf, studioAlbumTag, studioProfileTag } from "@/lib/studio-tags";

/**
 * Ảnh "trước khi chỉnh" của một ảnh Studio (khách kéo thanh so sánh trước / sau trong khung xem ảnh).
 * Trình duyệt đã thu ảnh về ≤ 2400px JPEG trước khi gửi nên body luôn nhỏ (< 4MB, lọt giới hạn của Vercel).
 * Lưu một bản WebP 1800px trong thư mục album (xóa album là xóa theo), đóng watermark như bản xem.
 */

const MAX_BYTES = 4 * 1024 * 1024;

async function ownedMedia(itemId: string, user: AuthUserLike) {
  return db.studioMedia.findFirst({
    where: { id: itemId, album: editableAlbumWhere(user) },
    select: {
      id: true,
      beforeKey: true,
      beforeBytes: true,
      sizeBytes: true,
      album: { select: { id: true, profileId: true, visibility: true, watermarkPreview: true, profile: true } },
    },
  });
}

function revalidate(m: NonNullable<Awaited<ReturnType<typeof ownedMedia>>>) {
  revalidateTag(studioAlbumTag(m.album.id), { expire: 0 });
  revalidateTag(studioProfileTag(m.album.profile.username), { expire: 0 });
  if (m.album.visibility === "PUBLIC") revalidateTag(STUDIO_FEED_TAG, { expire: 0 });
}

/** Đổi dung lượng ảnh + Studio sau khi thêm / bỏ bản trước (không để âm) */
async function setBefore(m: NonNullable<Awaited<ReturnType<typeof ownedMedia>>>, beforeKey: string | null, beforeBytes: number) {
  const delta = beforeBytes - m.beforeBytes;
  await db.$transaction(async (tx) => {
    await tx.studioMedia.update({ where: { id: m.id }, data: { beforeKey, beforeBytes, sizeBytes: Math.max(0, m.sizeBytes + delta) } });
    const p = await tx.creatorProfile.findUniqueOrThrow({ where: { id: m.album.profileId }, select: { storageBytes: true } });
    const next = p.storageBytes + BigInt(delta);
    await tx.creatorProfile.update({ where: { id: m.album.profileId }, data: { storageBytes: next > BigInt(0) ? next : BigInt(0) } });
  });
}

export async function POST(request: Request, context: RouteContext<"/api/studio/media/[itemId]/before">) {
  const lang = await getSiteLang();
  const fail = (msg: string, status = 400) => NextResponse.json({ error: msgIn(lang, msg) }, { status });
  const user = await getCurrentUser();
  if (!user) return fail("Chưa đăng nhập", 401);
  const { itemId } = await context.params;
  const m = await ownedMedia(itemId, user);
  if (!m) return fail("Không tìm thấy ảnh", 404);

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail("Thiếu tệp ảnh");
  if (!STUDIO_IMAGE_TYPES[file.type]) return fail("Chỉ hỗ trợ ảnh JPG, PNG, WebP, AVIF");
  if (file.size > MAX_BYTES) return fail("Ảnh vượt quá giới hạn 4MB");

  let out;
  try {
    out = await renderPreview(m.album, sharp(Buffer.from(await file.arrayBuffer())).rotate());
  } catch {
    return fail("Không đọc được ảnh (file hỏng hoặc không phải ảnh)");
  }
  if (m.album.profile.storageBytes + BigInt(out.data.length - m.beforeBytes) > storageLimitOf(m.album.profile)) return fail("Đã hết dung lượng lưu trữ của Studio");

  const key = `studio/${m.album.profileId}/${m.album.id}/${crypto.randomUUID()}-before.webp`;
  await putFile(key, out.data);
  // Thay bản cũ (nếu có): sizeBytes / storageBytes trừ đúng số byte đã cộng lúc lưu bản cũ
  await setBefore(m, key, out.data.length);
  if (m.beforeKey) await deleteFile(m.beforeKey).catch(() => undefined);
  revalidate(m);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: RouteContext<"/api/studio/media/[itemId]/before">) {
  const lang = await getSiteLang();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: msgIn(lang, "Chưa đăng nhập") }, { status: 401 });
  const { itemId } = await context.params;
  const m = await ownedMedia(itemId, user);
  if (!m) return NextResponse.json({ error: msgIn(lang, "Không tìm thấy ảnh") }, { status: 404 });
  if (!m.beforeKey) return NextResponse.json({ ok: true });
  await setBefore(m, null, 0);
  await deleteFile(m.beforeKey).catch(() => undefined);
  revalidate(m);
  return NextResponse.json({ ok: true });
}
