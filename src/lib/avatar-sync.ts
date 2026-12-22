import "server-only";
import crypto from "node:crypto";
import { revalidateTag } from "next/cache";
import sharp from "sharp";
import type { StudioPlan } from "@/generated/prisma/enums";
import { AVATAR_KEY_RE } from "@/lib/avatar";
import { db } from "@/lib/db";
import { deleteFile, getFile, putFile } from "@/lib/storage";
import { STUDIO_FEED_TAG, storageLimitOf, studioProfileTag } from "@/lib/studio-tags";

/**
 * Một người chỉ có MỘT ảnh đại diện: ảnh tài khoản (User.avatarKey, công khai qua /media) và ảnh
 * Studio (CreatorProfile.avatarKey, phát qua /api/studio/profile/…) luôn là cùng một ảnh, lưu thành
 * hai file vì hai kho có quyền truy cập khác nhau. Hai file chung một mã: studio/{pid}/avatar-{uuid}.webp
 * ↔ avatar/{uid}/{uuid bỏ gạch}.webp, nhờ đó `avatarsInSync` biết hai ảnh có khớp không mà không cần cột mới.
 * Chỉ gọi từ Route Handler / Server Action (có revalidateTag).
 */

const studioUuid = (key: string | null) => (key ? /\/avatar-([0-9a-f-]{36})\.webp$/.exec(key)?.[1] ?? null : null);
const accountKey = (userId: string, uuid: string) => `avatar/${userId.toLowerCase()}/${uuid.replace(/-/g, "")}.webp`;

/** Ảnh vuông 400px WebP, xoay đúng chiều, bỏ EXIF, cắt giữ vùng nổi bật */
export function processAvatar(input: Buffer) {
  return sharp(input, { failOn: "error" })
    .rotate()
    .resize(400, 400, { fit: "cover", position: sharp.strategy.attention })
    .webp({ quality: 85 })
    .toBuffer();
}

type Owner = {
  id: string;
  avatarKey: string | null;
  creatorProfile: { id: string; username: string; avatarKey: string | null; storageBytes: bigint; storageLimitGb: number | null; studioPlan: StudioPlan | null; studioPlanUntil: Date | null } | null;
};

const loadOwner = (userId: string): Promise<Owner | null> =>
  db.user.findUnique({
    where: { id: userId },
    select: { id: true, avatarKey: true, creatorProfile: { select: { id: true, username: true, avatarKey: true, storageBytes: true, storageLimitGb: true, studioPlan: true, studioPlanUntil: true } } },
  });

/** true khi không cần đồng bộ: không có Studio, cả hai đều trống, hoặc hai file cùng mã */
export function avatarsInSync(o: Owner) {
  const p = o.creatorProfile;
  if (!p) return true;
  if (!p.avatarKey && !o.avatarKey) return true;
  const uuid = studioUuid(p.avatarKey);
  return !!uuid && o.avatarKey === accountKey(o.id, uuid);
}

function invalidateStudio(username: string) {
  revalidateTag(studioProfileTag(username), { expire: 0 });
  revalidateTag(STUDIO_FEED_TAG, { expire: 0 });
}

/** Đặt cùng một ảnh (đã qua processAvatar) cho tài khoản và Studio (nếu có). Trả về khóa ảnh tài khoản. */
export async function setAvatar(userId: string, data: Buffer, owner?: Owner) {
  const o = owner ?? (await loadOwner(userId));
  if (!o) throw new Error("user not found");
  const uuid = crypto.randomUUID();
  const accKey = accountKey(o.id, uuid);
  await putFile(accKey, data);

  const p = o.creatorProfile;
  let studioOld: string | null = null;
  if (p) {
    const oldBytes = p.avatarKey ? ((await getFile(p.avatarKey))?.length ?? 0) : 0;
    const next = p.storageBytes + BigInt(data.length - oldBytes);
    // Studio hết dung lượng thì chỉ đổi ảnh tài khoản (ảnh Studio giữ nguyên, lần sau đồng bộ lại)
    if (next <= storageLimitOf(p)) {
      const key = `studio/${p.id}/avatar-${uuid}.webp`;
      await putFile(key, data);
      await db.creatorProfile.update({ where: { id: p.id }, data: { avatarKey: key, storageBytes: next > BigInt(0) ? next : BigInt(0) } });
      studioOld = p.avatarKey;
    }
  }
  await db.user.update({ where: { id: o.id }, data: { avatarKey: accKey } });

  if (o.avatarKey && AVATAR_KEY_RE.test(o.avatarKey)) await deleteFile(o.avatarKey).catch(() => {});
  if (studioOld) await deleteFile(studioOld).catch(() => {});
  if (p) invalidateStudio(p.username);
  return accKey;
}

/** Gỡ ảnh đại diện ở cả tài khoản và Studio */
export async function clearAvatar(userId: string) {
  const o = await loadOwner(userId);
  if (!o) return;
  const p = o.creatorProfile;
  await db.user.update({ where: { id: o.id }, data: { avatarKey: null } });
  if (o.avatarKey && AVATAR_KEY_RE.test(o.avatarKey)) await deleteFile(o.avatarKey).catch(() => {});
  if (p?.avatarKey) {
    const bytes = BigInt((await getFile(p.avatarKey))?.length ?? 0);
    await db.creatorProfile.update({
      where: { id: p.id },
      data: { avatarKey: null, storageBytes: p.storageBytes > bytes ? p.storageBytes - bytes : BigInt(0) },
    });
    await deleteFile(p.avatarKey).catch(() => {});
    invalidateStudio(p.username);
  }
}

/** Người dùng có cần đồng bộ ảnh không (đọc nhẹ, dùng khi render khu quản lý) */
export async function needsAvatarSync(userId: string) {
  const o = await loadOwner(userId);
  return !!o && !avatarsInSync(o);
}

/**
 * Đồng bộ ảnh cũ (trước khi có tính năng này, hoặc Studio vừa tạo): khi lệch nhau, ảnh Studio
 * thắng (đó là ảnh khách thấy ở trang Studio, Khám phá, Cộng đồng); thiếu bên nào thì lấy bên còn lại.
 */
export async function syncAvatars(userId: string) {
  const o = await loadOwner(userId);
  if (!o || avatarsInSync(o)) return false;
  const studioKey = o.creatorProfile?.avatarKey ?? null;
  const uuid = studioUuid(studioKey);
  if (studioKey && uuid) {
    // Ảnh Studio giữ nguyên, chỉ chép sang tài khoản với cùng mã
    const data = await getFile(studioKey);
    if (!data) return false;
    const key = accountKey(o.id, uuid);
    await putFile(key, data);
    await db.user.update({ where: { id: o.id }, data: { avatarKey: key } });
    if (o.avatarKey && o.avatarKey !== key && AVATAR_KEY_RE.test(o.avatarKey)) await deleteFile(o.avatarKey).catch(() => {});
    return true;
  }
  const source = studioKey ?? o.avatarKey;
  const data = source ? await getFile(source) : null;
  if (!data) return false;
  await setAvatar(o.id, await processAvatar(data), o);
  return true;
}
