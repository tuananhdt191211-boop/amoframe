import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import crypto from "node:crypto";
import sharp from "sharp";
import { clearAvatar, processAvatar, setAvatar } from "@/lib/avatar-sync";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { deleteFile, getFile, putFile, StorageError } from "@/lib/storage";
import { PROFILE_IMAGE_KINDS, storageLimitOf, studioProfileTag, type ProfileImageKind } from "@/lib/studio-tags";

const FIELD = { avatar: "avatarKey", cover: "coverKey", watermark: "watermarkKey" } as const;
const MAX_BYTES = 10 * 1024 * 1024;

/** Xử lý ảnh theo loại (avatar đi qua processAvatar, dùng chung với tài khoản): ảnh bìa 1800×600, watermark PNG giữ nền trong suốt */
async function process(kind: ProfileImageKind, input: Buffer) {
  const img = sharp(input).rotate();
  if (kind === "cover") {
    return {
      ext: "webp",
      data: await img.resize(1800, 600, { fit: "cover", position: sharp.strategy.attention, withoutEnlargement: false }).webp({ quality: 84 }).toBuffer(),
    };
  }
  return { ext: "png", data: await img.resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true }).png().toBuffer() };
}

async function myProfile() {
  const user = await getCurrentUser();
  if (!user) return null;
  return db.creatorProfile.findUnique({ where: { userId: user.id } });
}

function invalidate(username: string) {
  revalidateTag(studioProfileTag(username), { expire: 0 });
}

const kindOf = (v: unknown) => PROFILE_IMAGE_KINDS.find((k) => k === v);

/** Tải avatar / ảnh bìa / logo watermark của Studio. Lưu dưới studio/{profileId}/, cộng vào storageBytes. */
/** Lỗi không lường trước (kho file, sharp…) trả JSON có thông báo, không để 500 rỗng */
export async function POST(request: Request) {
  const lang = await getSiteLang();
  try {
    return await handlePost(request);
  } catch (e) {
    console.error("studio profile image upload:", e);
    return NextResponse.json({ error: msgIn(lang, e instanceof StorageError ? e.message : `Lỗi máy chủ khi lưu ảnh (${e instanceof Error ? e.name : "Unknown"}), thử lại sau`) }, { status: 500 });
  }
}

async function handlePost(request: Request) {
  const lang = await getSiteLang();
  const profile = await myProfile();
  if (!profile) return NextResponse.json({ error: msgIn(lang, "Chưa có hồ sơ Studio") }, { status: 401 });

  const form = await request.formData();
  const kind = kindOf(form.get("kind"));
  const file = form.get("file");
  if (!kind) return NextResponse.json({ error: msgIn(lang, "Loại ảnh không hợp lệ") }, { status: 400 });
  if (!(file instanceof File)) return NextResponse.json({ error: msgIn(lang, "Thiếu tệp ảnh") }, { status: 400 });
  if (kind === "watermark" && file.type !== "image/png") {
    return NextResponse.json({ error: msgIn(lang, "Logo watermark cần là ảnh PNG nền trong suốt") }, { status: 400 });
  }
  if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
    return NextResponse.json({ error: msgIn(lang, "Chỉ hỗ trợ ảnh JPG, PNG, WebP, AVIF") }, { status: 400 });
  }
  if (file.size > MAX_BYTES) return NextResponse.json({ error: msgIn(lang, "Ảnh vượt quá 10MB") }, { status: 400 });

  // Ảnh đại diện dùng chung với tài khoản: đổi cả hai nơi cùng lúc
  if (kind === "avatar") {
    let data: Buffer;
    try {
      data = await processAvatar(Buffer.from(await file.arrayBuffer()));
    } catch {
      return NextResponse.json({ error: msgIn(lang, "Không đọc được ảnh") }, { status: 400 });
    }
    if (profile.storageBytes + BigInt(data.length) > storageLimitOf(profile)) {
      return NextResponse.json({ error: msgIn(lang, "Đã hết dung lượng lưu trữ của Studio") }, { status: 400 });
    }
    await setAvatar(profile.userId, data);
    return NextResponse.json({ ok: true });
  }

  let out: { ext: string; data: Buffer };
  try {
    out = await process(kind, Buffer.from(await file.arrayBuffer()));
  } catch {
    return NextResponse.json({ error: msgIn(lang, "Không đọc được ảnh") }, { status: 400 });
  }
  if (profile.storageBytes + BigInt(out.data.length) > storageLimitOf(profile)) {
    return NextResponse.json({ error: msgIn(lang, "Đã hết dung lượng lưu trữ của Studio") }, { status: 400 });
  }

  const key = `studio/${profile.id}/${kind}-${crypto.randomUUID()}.${out.ext}`;
  const oldKey = profile[FIELD[kind]];
  const oldBytes = oldKey ? ((await getFile(oldKey))?.length ?? 0) : 0;
  await putFile(key, out.data);

  const delta = BigInt(out.data.length - oldBytes);
  const next = profile.storageBytes + delta;
  await db.creatorProfile.update({
    where: { id: profile.id },
    data: { [FIELD[kind]]: key, storageBytes: next > BigInt(0) ? next : BigInt(0) },
  });
  if (oldKey) await deleteFile(oldKey).catch(() => undefined);

  invalidate(profile.username);
  return NextResponse.json({ ok: true });
}

/** Gỡ ảnh: DELETE ?kind=avatar|cover|watermark */
export async function DELETE(request: Request) {
  const lang = await getSiteLang();
  const profile = await myProfile();
  if (!profile) return NextResponse.json({ error: msgIn(lang, "Chưa có hồ sơ Studio") }, { status: 401 });
  const kind = kindOf(new URL(request.url).searchParams.get("kind"));
  if (!kind) return NextResponse.json({ error: msgIn(lang, "Loại ảnh không hợp lệ") }, { status: 400 });
  if (kind === "avatar") {
    await clearAvatar(profile.userId);
    return NextResponse.json({ ok: true });
  }
  const oldKey = profile[FIELD[kind]];
  if (!oldKey) return NextResponse.json({ ok: true });

  const oldBytes = BigInt((await getFile(oldKey))?.length ?? 0);
  await db.creatorProfile.update({
    where: { id: profile.id },
    data: { [FIELD[kind]]: null, storageBytes: profile.storageBytes > oldBytes ? profile.storageBytes - oldBytes : BigInt(0) },
  });
  await deleteFile(oldKey).catch(() => undefined);
  invalidate(profile.username);
  return NextResponse.json({ ok: true });
}
