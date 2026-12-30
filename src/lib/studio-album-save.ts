import "server-only";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { PICK_LIMIT_MAX } from "./proofing";
import { both } from "./site-messages";
import { deleteFile, deleteStudioFolder } from "./storage";
import { UNLOCK_PRICE } from "./studio-payments";
import { lastOpenDay, parseExpiry } from "./studio-expiry";

/** Cài đặt album, xóa ảnh và xóa album: dùng chung cho server action trên web và API của app Amoframe Studio. Nơi gọi đã kiểm tra quyền và làm mới cache */

export type StudioActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
};

const VISIBILITIES = ["PUBLIC", "PASSCODE", "PRIVATE"] as const;
type Visibility = (typeof VISIBILITIES)[number];

export async function saveAlbumSettingsFor(album: { id: string; visibility: Visibility; passcodeHash: string | null; expiresAt?: Date | null }, formData: FormData): Promise<StudioActionState & { visibility?: Visibility }> {
  const rawVisibility = String(formData.get("visibility") ?? album.visibility);
  const visibility = VISIBILITIES.find((v) => v === rawVisibility);
  if (!visibility) return { error: "Chế độ hiển thị không hợp lệ" };
  const passcode = String(formData.get("passcode") ?? "").trim();
  const watermarkPreview = formData.get("watermarkPreview") === "on";
  const allowDownload = formData.get("allowDownload") === "on";
  const allowProofing = formData.get("allowProofing") === "on";
  const allowPrints = formData.get("allowPrints") === "on";
  const rawLimit = String(formData.get("pickLimit") ?? "").replace(/[^\d]/g, "");
  const pickLimit = rawLimit && Number(rawLimit) > 0 ? Math.min(Number(rawLimit), PICK_LIMIT_MAX) : null;
  const rawPrice = String(formData.get("unlockPriceVnd") ?? "").replace(/[^\d]/g, "");
  const unlockPriceVnd = rawPrice ? Number(rawPrice) : null;
  if (unlockPriceVnd !== null && (unlockPriceVnd < UNLOCK_PRICE.MIN || unlockPriceVnd > UNLOCK_PRICE.MAX)) {
    return {
      error: both(
        `Giá mở khóa từ ${UNLOCK_PRICE.MIN.toLocaleString("vi-VN")}đ đến ${UNLOCK_PRICE.MAX.toLocaleString("vi-VN")}đ (để trống nếu không bán)`,
        `The unlock price must be ${UNLOCK_PRICE.MIN.toLocaleString("vi-VN")}đ to ${UNLOCK_PRICE.MAX.toLocaleString("vi-VN")}đ (leave empty to not sell)`,
      ),
    };
  }

  // Hạn bàn giao chỉ dành cho album khóa PIN gửi khách (album công khai là portfolio, không hết hạn).
  // Form không có ô hạn (app) thì giữ hạn cũ; lưu các cài đặt khác mà không đổi ngày thì giữ cả hạn đã qua.
  let expiresAt: Date | null | undefined = undefined;
  if (visibility !== "PASSCODE") expiresAt = null;
  else if (formData.has("expiresOn")) {
    const expiresOn = String(formData.get("expiresOn") ?? "").trim();
    const unchanged = !!album.expiresAt && expiresOn === lastOpenDay(album.expiresAt);
    const exp = unchanged ? ({ ok: true, value: album.expiresAt ?? null } as const) : parseExpiry(expiresOn);
    if (!exp.ok) return { error: both(exp.error, exp.en) };
    expiresAt = exp.value;
  }

  let passcodeHash = album.passcodeHash;
  if (visibility === "PASSCODE") {
    if (passcode.length >= 4) {
      passcodeHash = await bcrypt.hash(passcode, 10);
    } else if (!passcodeHash) {
      return { error: "Cần nhập mã PIN (tối thiểu 4 ký tự)" };
    }
  } else {
    passcodeHash = null;
  }

  await db.studioAlbum.update({
    where: { id: album.id },
    data: { visibility, passcodeHash, watermarkPreview, allowDownload, allowProofing, allowPrints, pickLimit, unlockPriceVnd, expiresAt },
  });
  return { ok: true, visibility };
}

/** Xóa một ảnh: trừ dung lượng rồi xóa các file */
export async function removeStudioMedia(media: { id: string; sizeBytes: number; thumbKey: string; previewKey: string; originalKey: string | null; beforeKey: string | null; album: { profileId: string; profile: { storageBytes: bigint } } }) {
  const nextBytes =
    media.album.profile.storageBytes > BigInt(media.sizeBytes)
      ? media.album.profile.storageBytes - BigInt(media.sizeBytes)
      : BigInt(0);

  await db.$transaction(async (tx) => {
    await tx.studioMedia.delete({ where: { id: media.id } });
    await tx.creatorProfile.update({
      where: { id: media.album.profileId },
      data: { storageBytes: nextBytes },
    });
  });

  await Promise.allSettled([
    deleteFile(media.thumbKey),
    deleteFile(media.previewKey),
    ...(media.originalKey ? [deleteFile(media.originalKey)] : []),
    ...(media.beforeKey ? [deleteFile(media.beforeKey)] : []),
  ]);
}

/** Xóa cả album cùng mọi ảnh, video trong đó */
export async function removeStudioAlbum(album: { id: string; profileId: string }) {
  const [used, videoBytes] = await Promise.all([
    db.studioMedia.aggregate({ where: { albumId: album.id }, _sum: { sizeBytes: true } }),
    db.studioAlbumVideo.aggregate({ where: { albumId: album.id }, _sum: { sizeBytes: true } }),
  ]);
  await db.$transaction(async (tx) => {
    await tx.studioAlbum.delete({ where: { id: album.id } });
    const profile = await tx.creatorProfile.findUniqueOrThrow({ where: { id: album.profileId }, select: { storageBytes: true } });
    // Ảnh + video tải lên (file nằm chung thư mục album, deleteStudioFolder xóa cả hai)
    const freed = BigInt(used._sum.sizeBytes ?? 0) + BigInt(videoBytes._sum.sizeBytes ?? 0);
    await tx.creatorProfile.update({
      where: { id: album.profileId },
      data: { storageBytes: profile.storageBytes > freed ? profile.storageBytes - freed : BigInt(0) },
    });
  });
  await deleteStudioFolder(album.profileId, album.id).catch(() => undefined);
}
