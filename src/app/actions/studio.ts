"use server";

import { after } from "next/server";
import { pushNewFollower, pushPicksSubmitted, pushStudioComment, pushStudioLike } from "@/lib/push-events";
import { cleanPickTags, PICK_LIMIT_MAX } from "@/lib/proofing";
import { MAX_ALBUM_VIDEOS, parseVideoUrl } from "@/lib/studio-video";
import { checkDns, domainConfig, forgetHost, normalizeHost } from "@/lib/custom-domain";
import { randomBytes } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser, logAdminAction, requireUser } from "@/lib/dal";
import { editableAlbumWhere, hasPermission } from "@/lib/permissions";
import { deleteFile, deleteStudioFolder } from "@/lib/storage";
import { orderCutoff, paymentAccount } from "@/lib/payments";
import { clientIp, hit, hitShared } from "@/lib/rate-limit";
import {
  ACCESS_ALBUM_SELECT,
  albumAccess,
  getOrCreateVisitorId,
  grantAlbumPasscode,
  readVisitorId,
} from "@/lib/studio-access";
import { LINK_KINDS, LINK_META, normalizeLink } from "@/lib/studio-links";
import { UNLOCK_PRICE, canDownloadOriginal, newStudioOrderCode } from "@/lib/studio-payments";
import {
  commenterAvatar,
  SPECIALTIES_BY_ROLE,
  STUDIO_FEED_TAG,
  studioAlbumTag,
  studioProfileTag,
} from "@/lib/studio-tags";
import { both, msgIn, stateIn } from "@/lib/site-messages";
import { VideoUploadError, finishVideoUpload, removeUploadVideo, startVideoUpload, type StartVideoInput } from "@/lib/studio-video-upload";
import { getSiteLang } from "@/lib/site-lang-server";
import { packQc, unpackQc } from "@/lib/photo-qc";

const VISIBILITIES = ["PUBLIC", "PASSCODE", "PRIVATE"] as const;

/**
 * Người có quyền studio:edit_any sửa album của Studio khác: ghi nhật ký (chủ album tự sửa thì không ghi).
 * Tải ảnh / video lên và bộ lọc ảnh không ghi, vì mỗi ảnh là một request.
 */
async function logAlbumEdit(
  user: { id: string },
  album: { profileId: string; title: string; profile: { userId: string } },
  action: "STUDIO_ALBUM_EDIT" | "STUDIO_ALBUM_DELETE" | "STUDIO_MEDIA_DELETE" | "STUDIO_VIDEO_REMOVE",
  what?: string,
) {
  if (album.profile.userId === user.id) return;
  await logAdminAction({ actorId: user.id, action, targetType: "STUDIO", targetId: album.profileId, note: [album.title, what].filter(Boolean).join(" · ") });
}

export type StudioActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
};

const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Tên đường dẫn tối thiểu 3 ký tự")
    .max(30, "Tên đường dẫn tối đa 30 ký tự")
    .regex(/^[a-z0-9-]+$/, "Chỉ dùng chữ thường không dấu, số và dấu gạch ngang"),
  displayName: z.string().trim().min(2, "Nhập tên hiển thị").max(60),
  role: z.enum(["PHOTOGRAPHER", "ARTIST", "CLIENT"], "Chọn bạn là ai"),
  bio: z.string().trim().max(1500, "Giới thiệu tối đa 1.500 ký tự").optional().default(""),
  contactZalo: z.string().trim().max(20).optional().default(""),
  location: z.string().trim().max(80, "Khu vực tối đa 80 ký tự").optional().default(""),
  isPublic: z.boolean().default(true),
});

const albumSchema = z.object({
  title: z.string().trim().min(2, "Nhập tên album").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Nhập đường dẫn album")
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug chỉ dùng chữ thường, số và dấu gạch ngang"),
  description: z.string().trim().max(400).optional().default(""),
  visibility: z.enum(["PUBLIC", "PASSCODE", "PRIVATE"]),
  passcode: z.string().trim().optional().default(""),
  watermarkPreview: z.boolean().default(true),
  allowDownload: z.boolean().default(false),
  allowProofing: z.boolean().default(false),
});

export async function saveCreatorProfile(
  _prev: StudioActionState,
  formData: FormData
): Promise<StudioActionState> {
  return stateIn(await getSiteLang(), await saveCreatorProfileIn(_prev, formData));
}

async function saveCreatorProfileIn(
  _prev: StudioActionState,
  formData: FormData
): Promise<StudioActionState> {
  const user = await requireUser();
  const raw = {
    username: String(formData.get("username") ?? ""),
    displayName: String(formData.get("displayName") ?? ""),
    role: String(formData.get("role") ?? "PHOTOGRAPHER"),
    bio: String(formData.get("bio") ?? ""),
    contactZalo: String(formData.get("contactZalo") ?? ""),
    location: String(formData.get("location") ?? ""),
    ...Object.fromEntries(LINK_KINDS.map((k) => [LINK_META[k].field, String(formData.get(LINK_META[k].field) ?? "").slice(0, 300)])),
  };

  // Liên kết cá nhân: chuẩn hóa thành URL https đúng mạng xã hội, lỗi thì báo theo từng ô
  const links: Record<string, string | null> = {};
  const linkErrors: Record<string, string[]> = {};
  for (const k of LINK_KINDS) {
    const field = LINK_META[k].field;
    const r = normalizeLink(k, raw[field as keyof typeof raw] ?? "");
    if (r && typeof r === "object") linkErrors[field] = [r.error];
    else links[field] = r;
  }

  const parsed = profileSchema.safeParse({
    ...raw,
    isPublic: formData.get("isPublic") === "on",
  });
  // Chỉ giữ thẻ thuộc vai trò đang chọn (form có thể còn gửi thẻ của vai trò cũ)
  const roleTags = new Set<string>((SPECIALTIES_BY_ROLE[raw.role as keyof typeof SPECIALTIES_BY_ROLE] ?? []).map((t) => t.value));
  const specialties = [...new Set(formData.getAll("specialties").map(String))].filter((v) => roleTags.has(v)).slice(0, 12);
  // Ô chọn cũng được trả lại để form khôi phục khi lỗi
  const echo = { ...raw, specialties: specialties.join(","), isPublic: formData.get("isPublic") === "on" ? "on" : "" };

  if (!parsed.success || Object.keys(linkErrors).length) {
    return {
      error: "Vui lòng kiểm tra lại thông tin",
      fieldErrors: { ...(parsed.success ? {} : z.flattenError(parsed.error).fieldErrors), ...linkErrors },
      values: echo,
    };
  }
  const existing = await db.creatorProfile.findUnique({ where: { userId: user.id }, include: { _count: { select: { albums: true } } } });
  // Hồ sơ khách hàng không có album: phải xóa album trước khi chuyển sang
  if (parsed.data.role === "CLIENT" && existing && existing._count.albums > 0) {
    return {
      error: "Studio đang có album. Xóa hết album trước khi chuyển sang hồ sơ Khách hàng.",
      fieldErrors: { role: ["Còn album nên chưa chuyển sang Khách hàng được"] },
      values: echo,
    };
  }

  const conflict = await db.creatorProfile.findFirst({
    where: {
      username: parsed.data.username,
      NOT: { userId: user.id },
    },
  });
  if (conflict) {
    return {
      error: "Đường dẫn username này đã có người dùng",
      fieldErrors: { username: ["Đã có người sử dụng"] },
      values: echo,
    };
  }

  const oldUsername = existing?.username;
  // Hồ sơ bị admin ẩn vì vi phạm: chủ hồ sơ không tự công khai lại được
  if (existing?.adminHiddenAt) parsed.data.isPublic = false;

  await db.creatorProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      ...parsed.data,
      ...links,
      bio: parsed.data.bio || null,
      contactZalo: parsed.data.contactZalo || null,
      location: parsed.data.location || null,
      specialties,
    },
    update: {
      ...parsed.data,
      ...links,
      bio: parsed.data.bio || null,
      contactZalo: parsed.data.contactZalo || null,
      location: parsed.data.location || null,
      specialties,
    },
  });

  if (oldUsername && oldUsername !== parsed.data.username) {
    updateTag(studioProfileTag(oldUsername));
  }
  updateTag(studioProfileTag(parsed.data.username));
  updateTag(STUDIO_FEED_TAG);
  refresh();

  return { ok: true, values: echo };
}

export async function createStudioAlbum(
  _prev: StudioActionState,
  formData: FormData
): Promise<StudioActionState> {
  return stateIn(await getSiteLang(), await createStudioAlbumIn(_prev, formData));
}

async function createStudioAlbumIn(
  _prev: StudioActionState,
  formData: FormData
): Promise<StudioActionState> {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id } });
  if (!profile) {
    return { error: "Vui lòng tạo hồ sơ Studio trước khi tạo album" };
  }
  if (profile.role === "CLIENT") {
    return { error: "Hồ sơ Khách hàng không có album. Đổi sang Nhiếp ảnh gia hoặc Họa sĩ để đăng tác phẩm." };
  }

  const raw = {
    title: String(formData.get("title") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    description: String(formData.get("description") ?? ""),
    visibility: String(formData.get("visibility") ?? "PRIVATE"),
    passcode: String(formData.get("passcode") ?? ""),
  };

  const parsed = albumSchema.safeParse({
    ...raw,
    watermarkPreview: formData.get("watermarkPreview") === "on",
    allowDownload: formData.get("allowDownload") === "on",
    allowProofing: formData.get("allowProofing") === "on",
  });

  if (!parsed.success) {
    return {
      error: "Dữ liệu album chưa hợp lệ",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values: raw,
    };
  }

  if (parsed.data.visibility === "PASSCODE" && parsed.data.passcode.length < 4) {
    return {
      error: "Chế độ khóa PIN cần mật khẩu tối thiểu 4 ký tự",
      fieldErrors: { passcode: ["Tối thiểu 4 ký tự"] },
      values: raw,
    };
  }

  const dupSlug = await db.studioAlbum.findUnique({
    where: { profileId_slug: { profileId: profile.id, slug: parsed.data.slug } },
    select: { id: true },
  });
  if (dupSlug) {
    return {
      error: "Đường dẫn slug album này đã tồn tại trong Studio của bạn",
      fieldErrors: { slug: ["Slug đã tồn tại"] },
      values: raw,
    };
  }

  const passcodeHash =
    parsed.data.visibility === "PASSCODE"
      ? await bcrypt.hash(parsed.data.passcode, 10)
      : null;

  const album = await db.studioAlbum.create({
    data: {
      profileId: profile.id,
      title: parsed.data.title,
      slug: parsed.data.slug,
      description: parsed.data.description || null,
      visibility: parsed.data.visibility,
      passcodeHash,
      watermarkPreview: parsed.data.watermarkPreview,
      allowDownload: parsed.data.allowDownload,
      allowProofing: parsed.data.allowProofing,
    },
  });

  updateTag(studioProfileTag(profile.username));
  if (album.visibility === "PUBLIC") updateTag(STUDIO_FEED_TAG);

  redirect(`/dashboard/studio/${album.id}`);
}

export async function updateAlbumVisibility(
  albumId: string,
  _prev: StudioActionState,
  formData: FormData
): Promise<StudioActionState> {
  return stateIn(await getSiteLang(), await updateAlbumVisibilityIn(albumId, _prev, formData));
}

async function updateAlbumVisibilityIn(
  albumId: string,
  _prev: StudioActionState,
  formData: FormData
): Promise<StudioActionState> {
  const user = await requireUser();
  const album = await db.studioAlbum.findFirst({
    where: { id: albumId, ...editableAlbumWhere(user) },
    include: { profile: true },
  });
  if (!album) return { error: "Không tìm thấy album" };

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
    data: { visibility, passcodeHash, watermarkPreview, allowDownload, allowProofing, allowPrints, pickLimit, unlockPriceVnd },
  });
  await logAlbumEdit(user, album, "STUDIO_ALBUM_EDIT", `chế độ ${album.visibility} → ${visibility}`);

  updateTag(studioAlbumTag(album.id));
  updateTag(studioProfileTag(album.profile.username));
  updateTag(STUDIO_FEED_TAG);
  refresh();

  return { ok: true };
}

export async function unlockAlbumWithPasscode(
  albumId: string,
  _prev: StudioActionState,
  formData: FormData
): Promise<StudioActionState> {
  return stateIn(await getSiteLang(), await unlockAlbumWithPasscodeIn(albumId, _prev, formData));
}

async function unlockAlbumWithPasscodeIn(
  albumId: string,
  _prev: StudioActionState,
  formData: FormData
): Promise<StudioActionState> {
  const pin = String(formData.get("passcode") ?? "").trim();
  if (!pin) return { error: "Vui lòng nhập mã PIN" };

  // Mã PIN ngắn nên phải chặn dò: tối đa 8 lần thử mỗi 15 phút cho mỗi IP + album
  if (!(await hitShared(`studio-pin:${await clientIp()}:${albumId}`, 8, 15 * 60_000))) {
    return { error: "Bạn đã thử quá nhiều lần, vui lòng đợi 15 phút rồi thử lại" };
  }

  const album = await db.studioAlbum.findUnique({
    where: { id: albumId },
    select: { id: true, visibility: true, passcodeHash: true },
  });

  if (!album || album.visibility !== "PASSCODE" || !album.passcodeHash) {
    return { error: "Album không hỗ trợ mở khóa bằng PIN" };
  }

  const valid = await bcrypt.compare(pin, album.passcodeHash);
  if (!valid) {
    return { error: "Mã PIN không đúng, vui lòng thử lại" };
  }

  await grantAlbumPasscode(album.id);
  return { ok: true };
}

/** Thả / bỏ tim. Trả về null khi không được phép (album riêng tư, chưa mở khóa PIN, thao tác quá nhanh). */
export async function toggleStudioLike(
  mediaId: string
): Promise<{ liked: boolean; likeCount: number } | null> {
  if (!hit(`studio-like:${await clientIp()}`, 120, 10 * 60_000)) return null;

  const media = await db.studioMedia.findUnique({
    where: { id: mediaId },
    select: {
      id: true,
      albumId: true,
      album: { select: { ...ACCESS_ALBUM_SELECT, profile: { select: { ...ACCESS_ALBUM_SELECT.profile.select, username: true } } } },
    },
  });
  if (!media) return null;

  const user = await getCurrentUser();
  const access = await albumAccess(media.album, user);
  // Album riêng tư không có tim (chỉ chủ xem)
  if (!access.canView || media.album.visibility === "PRIVATE") return null;

  const userId = user?.id ?? null;
  const visitorId = userId ? null : await getOrCreateVisitorId();

  const result = await db.$transaction(async (tx) => {
    const existing = userId
      ? await tx.studioLike.findUnique({ where: { mediaId_userId: { mediaId, userId } } })
      : await tx.studioLike.findUnique({
          where: { mediaId_visitorId: { mediaId, visitorId: visitorId! } },
        });

    if (existing) {
      await tx.studioLike.delete({ where: { id: existing.id } });
      const updated = await tx.studioMedia.update({
        where: { id: mediaId },
        data: { likeCount: { decrement: 1 } },
        select: { likeCount: true },
      });
      return { liked: false, likeCount: Math.max(0, updated.likeCount) };
    }

    await tx.studioLike.create({
      data: { mediaId, userId, visitorId },
    });
    const updated = await tx.studioMedia.update({
      where: { id: mediaId },
      data: { likeCount: { increment: 1 } },
      select: { likeCount: true },
    });
    return { liked: true, likeCount: updated.likeCount };
  });

  updateTag(studioAlbumTag(media.albumId));
  updateTag(studioProfileTag(media.album.profile.username));
  updateTag(STUDIO_FEED_TAG);
  if (result.liked) after(() => pushStudioLike(mediaId, userId));

  return result;
}

export async function toggleStudioFollow(profileId: string): Promise<{ following: boolean }> {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({
    where: { id: profileId },
    select: { id: true, userId: true, username: true, role: true },
  });
  // Hồ sơ khách hàng không có tác phẩm để theo dõi
  if (!profile || profile.userId === user.id || profile.role === "CLIENT") {
    throw new Error("Không thể theo dõi hồ sơ này");
  }

  const existing = await db.studioFollow.findUnique({
    where: {
      followerId_followingProfileId: {
        followerId: user.id,
        followingProfileId: profile.id,
      },
    },
  });

  if (existing) {
    await db.studioFollow.delete({
      where: {
        followerId_followingProfileId: {
          followerId: user.id,
          followingProfileId: profile.id,
        },
      },
    });
    updateTag(studioProfileTag(profile.username));
    return { following: false };
  }

  await db.studioFollow.create({
    data: { followerId: user.id, followingProfileId: profile.id },
  });
  updateTag(studioProfileTag(profile.username));
  after(() => pushNewFollower(user.id, profile.id));
  return { following: true };
}

export async function deleteStudioMedia(mediaId: string) {
  const user = await requireUser();
  const media = await db.studioMedia.findFirst({
    where: { id: mediaId, album: editableAlbumWhere(user) },
    include: { album: { include: { profile: true } } },
  });
  if (!media) return;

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
  await logAlbumEdit(user, media.album, "STUDIO_MEDIA_DELETE", media.fileName ?? media.id);

  updateTag(studioAlbumTag(media.albumId));
  updateTag(studioProfileTag(media.album.profile.username));
  updateTag(STUDIO_FEED_TAG);
  refresh();
}

/** Xóa cả album cùng mọi ảnh trong đó (chủ album, hoặc admin có quyền studio:edit_any) */
export async function deleteStudioAlbum(albumId: string) {
  const user = await requireUser();
  const album = await db.studioAlbum.findFirst({
    where: { id: albumId, ...editableAlbumWhere(user) },
    select: { id: true, title: true, profileId: true, visibility: true, profile: { select: { username: true, userId: true } } },
  });
  if (!album) return;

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
  await logAlbumEdit(user, album, "STUDIO_ALBUM_DELETE");

  updateTag(studioAlbumTag(album.id));
  updateTag(studioProfileTag(album.profile.username));
  if (album.visibility === "PUBLIC") updateTag(STUDIO_FEED_TAG);
  redirect(album.profile.userId === user.id ? "/dashboard/studio" : `/admin/studio/${album.profileId}`);
}

/* ───────────── Đợt 2: chọn ảnh (proofing), bình luận, lưu, mở khóa tải bản gốc ───────────── */

/** Ảnh + album đủ để kiểm tra quyền xem */
async function viewableMedia(mediaId: string) {
  const media = await db.studioMedia.findUnique({
    where: { id: mediaId },
    select: {
      id: true,
      albumId: true,
      album: {
        select: {
          ...ACCESS_ALBUM_SELECT,
          allowProofing: true,
          pickLimit: true,
          profile: { select: { ...ACCESS_ALBUM_SELECT.profile.select, username: true } },
        },
      },
    },
  });
  if (!media) return null;
  const user = await getCurrentUser();
  const access = await albumAccess(media.album, user);
  return access.canView ? { media, user, isOwner: access.isOwner } : null;
}

const cleanName = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, 60) || null;

export type PickResult = { ok: true; picked: boolean } | { ok: false; error: string; locked?: boolean };

const isLocked = async (albumId: string, visitorId: string) =>
  !!(await db.studioPickSubmit.findUnique({ where: { albumId_visitorId: { albumId, visitorId } }, select: { id: true } }));

/** Còn chọn thêm được ảnh mới không (giới hạn số ảnh mỗi khách của album) */
async function underLimit(albumId: string, visitorId: string, limit: number | null) {
  if (!limit) return true;
  return (await db.studioPick.count({ where: { visitorId, media: { albumId } } })) < limit;
}

const LOCKED: PickResult = { ok: false, locked: true, error: "Bạn đã gửi lựa chọn nên không sửa được nữa. Nhắn studio nếu cần mở lại." };
const limitError = (n: number): PickResult => ({ ok: false, error: both(`Album này chọn tối đa ${n} ảnh. Bỏ chọn ảnh khác trước khi chọn thêm.`, `You can pick at most ${n} photos in this album. Unpick another photo first.`) });

/** Khách bấm chọn / bỏ chọn ảnh trong album bật allowProofing (theo cookie `vid`, không cần đăng nhập). */
export async function toggleStudioPick(mediaId: string, guestName?: string): Promise<PickResult> {
  return stateIn(await getSiteLang(), await toggleStudioPickIn(mediaId, guestName));
}

async function toggleStudioPickIn(mediaId: string, guestName?: string): Promise<PickResult> {
  if (!hit(`studio-pick:${await clientIp()}`, 300, 10 * 60_000)) return { ok: false, error: "Bạn thao tác quá nhanh, thử lại sau ít phút." };
  const found = await viewableMedia(mediaId);
  if (!found?.media.album.allowProofing) return { ok: false, error: "Album không cho chọn ảnh." };
  const { albumId } = found.media;
  const visitorId = await getOrCreateVisitorId();
  if (await isLocked(albumId, visitorId)) return LOCKED;
  const name = cleanName(guestName);

  const existing = await db.studioPick.findUnique({ where: { mediaId_visitorId: { mediaId, visitorId } }, select: { id: true } });
  if (existing) {
    await db.studioPick.delete({ where: { id: existing.id } });
    return { ok: true, picked: false };
  }
  const limit = found.media.album.pickLimit;
  if (!(await underLimit(albumId, visitorId, limit))) return limitError(limit!);
  await db.studioPick.create({ data: { mediaId, visitorId, guestName: name } });
  if (name) await setPickGuestName(albumId, visitorId, name);
  return { ok: true, picked: true };
}

async function setPickGuestName(albumId: string, visitorId: string, guestName: string) {
  await db.studioPick.updateMany({ where: { visitorId, media: { albumId } }, data: { guestName } });
}

/** Khách ghi chú + chọn yêu cầu chỉnh nhanh cho một ảnh (tự chọn ảnh đó nếu chưa chọn) */
export async function saveStudioPickNote(mediaId: string, note: string, guestName?: string, tags?: string[]): Promise<PickResult> {
  return stateIn(await getSiteLang(), await saveStudioPickNoteIn(mediaId, note, guestName, tags));
}

async function saveStudioPickNoteIn(mediaId: string, note: string, guestName?: string, tags?: string[]): Promise<PickResult> {
  if (!hit(`studio-pick:${await clientIp()}`, 300, 10 * 60_000)) return { ok: false, error: "Bạn thao tác quá nhanh, thử lại sau ít phút." };
  const found = await viewableMedia(mediaId);
  if (!found?.media.album.allowProofing) return { ok: false, error: "Album không cho chọn ảnh." };
  const { albumId } = found.media;
  const visitorId = await getOrCreateVisitorId();
  if (await isLocked(albumId, visitorId)) return LOCKED;
  const text = String(note ?? "").trim().slice(0, 500) || null;
  const name = cleanName(guestName);
  const cleanTags = cleanPickTags(tags);
  const exists = await db.studioPick.findUnique({ where: { mediaId_visitorId: { mediaId, visitorId } }, select: { id: true } });
  if (!exists && !(await underLimit(albumId, visitorId, found.media.album.pickLimit))) return limitError(found.media.album.pickLimit!);
  await db.studioPick.upsert({
    where: { mediaId_visitorId: { mediaId, visitorId } },
    create: { mediaId, visitorId, note: text, tags: cleanTags, guestName: name },
    update: { note: text, tags: cleanTags, ...(name && { guestName: name }) },
  });
  if (name) await setPickGuestName(albumId, visitorId, name);
  return { ok: true, picked: true };
}

/** Khách đổi tên hiển thị cho mọi ảnh đã chọn trong album */
export async function setStudioGuestName(albumId: string, guestName: string): Promise<{ ok: boolean }> {
  const visitorId = await readVisitorId();
  const name = cleanName(guestName);
  if (!visitorId || !name) return { ok: false };
  await setPickGuestName(albumId, visitorId, name);
  await db.studioPickSubmit.updateMany({ where: { albumId, visitorId }, data: { guestName: name } });
  return { ok: true };
}

/**
 * Khách bấm "Gửi lựa chọn cho studio": chốt và khóa lựa chọn của trình duyệt này trong album,
 * báo cho chủ album. Chủ album mở lại bằng reopenStudioPicks.
 */
export async function submitStudioPicks(albumId: string, guestName: string): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  return stateIn(await getSiteLang(), await submitStudioPicksIn(albumId, guestName));
}

async function submitStudioPicksIn(albumId: string, guestName: string): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  if (!hit(`studio-pick:${await clientIp()}`, 300, 10 * 60_000)) return { ok: false, error: "Bạn thao tác quá nhanh, thử lại sau ít phút." };
  const name = cleanName(guestName);
  if (!name) return { ok: false, error: "Nhập tên của bạn để studio biết ai đã chọn." };
  const album = await db.studioAlbum.findUnique({ where: { id: albumId }, select: { ...ACCESS_ALBUM_SELECT, allowProofing: true } });
  if (!album?.allowProofing) return { ok: false, error: "Album không cho chọn ảnh." };
  const user = await getCurrentUser();
  if (!(await albumAccess(album, user)).canView) return { ok: false, error: "Không mở được album này." };
  const visitorId = await readVisitorId();
  if (!visitorId) return { ok: false, error: "Bạn chưa chọn ảnh nào." };
  const count = await db.studioPick.count({ where: { visitorId, media: { albumId } } });
  if (count === 0) return { ok: false, error: "Bạn chưa chọn ảnh nào." };
  try {
    const sub = await db.studioPickSubmit.create({ data: { albumId, visitorId, guestName: name, count }, select: { id: true } });
    await setPickGuestName(albumId, visitorId, name);
    after(() => pushPicksSubmitted(sub.id));
  } catch (e) {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    // Bấm hai lần: đã chốt rồi
  }
  return { ok: true, count };
}

/** Chủ album mở lại cho một khách sửa lựa chọn đã chốt */
export async function reopenStudioPicks(albumId: string, visitorId: string) {
  const album = await myAlbum(albumId);
  if (!album) return;
  await db.studioPickSubmit.deleteMany({ where: { albumId: album.id, visitorId } });
  await logAlbumEdit(album.user, album, "STUDIO_ALBUM_EDIT", "mở lại lựa chọn của khách");
  refresh();
}

/** Chủ album xóa toàn bộ lựa chọn của một khách (vd khách chọn thử, hoặc chọn nhầm album) */
export async function clearStudioPicks(albumId: string, visitorId: string) {
  const album = await myAlbum(albumId);
  if (!album) return;
  await db.$transaction([
    db.studioPick.deleteMany({ where: { visitorId, media: { albumId } } }),
    db.studioPickSubmit.deleteMany({ where: { albumId, visitorId } }),
  ]);
  await logAlbumEdit(album.user, album, "STUDIO_ALBUM_EDIT", "xóa lựa chọn của khách");
  refresh();
}

export type CommentResult =
  | {
      ok: true;
      comment: { id: string; parentId: string | null; body: string; createdAt: string; hidden: boolean; author: { name: string; username: string | null; avatar: string | null } };
    }
  | { ok: false; error: string; needLogin?: boolean };

/**
 * Bình luận dưới tác phẩm: cần đăng nhập, giới hạn tần suất theo tài khoản và IP.
 * `replyToId`: trả lời một bình luận. Phản hồi chỉ một tầng như Facebook: luôn gắn vào bình luận gốc
 * (form đã chèn sẵn "@Tên" khi trả lời một phản hồi).
 */
export async function addStudioComment(mediaId: string, body: string, replyToId?: string): Promise<CommentResult> {
  return stateIn(await getSiteLang(), await addStudioCommentIn(mediaId, body, replyToId));
}

async function addStudioCommentIn(mediaId: string, body: string, replyToId?: string): Promise<CommentResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Đăng nhập để bình luận", needLogin: true };
  const text = body.trim().replace(/\n{3,}/g, "\n\n");
  if (text.length < 1) return { ok: false, error: "Nhập nội dung bình luận" };
  if (text.length > 500) return { ok: false, error: "Bình luận tối đa 500 ký tự" };
  if (!hit(`studio-comment:u:${user.id}`, 8, 10 * 60_000) || !hit(`studio-comment:ip:${await clientIp()}`, 20, 10 * 60_000)) {
    return { ok: false, error: "Bạn bình luận nhanh quá, thử lại sau vài phút nhé" };
  }
  const found = await viewableMedia(mediaId);
  if (!found) return { ok: false, error: "Không tìm thấy tác phẩm" };

  let parentId: string | null = null;
  if (replyToId) {
    const target = await db.studioComment.findFirst({
      where: { id: replyToId, mediaId, hiddenAt: null },
      select: { id: true, parentId: true, parent: { select: { hiddenAt: true } } },
    });
    if (!target || target.parent?.hiddenAt) return { ok: false, error: "Bình luận này không còn để trả lời" };
    parentId = target.parentId ?? target.id;
  }

  const c = await db.studioComment.create({
    data: { mediaId, userId: user.id, body: text, parentId },
    select: { id: true, parentId: true, body: true, createdAt: true, user: { select: { name: true, avatarKey: true, creatorProfile: { select: { id: true, avatarKey: true, username: true, displayName: true, isPublic: true } } } } },
  });
  after(() => pushStudioComment(c.id));
  return {
    ok: true,
    comment: {
      id: c.id,
      parentId: c.parentId,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      hidden: false,
      author: {
        name: c.user.creatorProfile?.displayName ?? c.user.name ?? ((await getSiteLang()) === "en" ? "Member" : "Thành viên"),
        username: c.user.creatorProfile?.isPublic ? c.user.creatorProfile.username : null,
        avatar: commenterAvatar(c.user),
      },
    },
  };
}

/** Chủ ảnh hoặc admin ẩn / hiện lại một bình luận */
export async function hideStudioComment(commentId: string, hidden: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const comment = await db.studioComment.findUnique({
    where: { id: commentId },
    select: { id: true, media: { select: { album: { select: { profile: { select: { userId: true } } } } } } },
  });
  if (!comment) return { ok: false };
  if (!hasPermission(user, "studio:manage") && comment.media.album.profile.userId !== user.id) return { ok: false };
  await db.studioComment.update({ where: { id: comment.id }, data: { hiddenAt: hidden ? new Date() : null } });
  return { ok: true };
}

/** Lưu / bỏ lưu tác phẩm (cần đăng nhập). Danh sách ở /dashboard/studio/da-luu. */
export async function toggleStudioSave(mediaId: string): Promise<{ saved: boolean } | { needLogin: true } | null> {
  const user = await getCurrentUser();
  if (!user) return { needLogin: true };
  if (!hit(`studio-save:${user.id}`, 120, 10 * 60_000)) return null;
  const found = await viewableMedia(mediaId);
  if (!found) return null;
  const key = { userId_mediaId: { userId: user.id, mediaId } };
  const existing = await db.studioSave.findUnique({ where: key, select: { mediaId: true } });
  if (existing) {
    await db.studioSave.delete({ where: key });
    return { saved: false };
  }
  await db.studioSave.create({ data: { userId: user.id, mediaId } });
  return { saved: true };
}

/**
 * Khách bấm "Mở khóa tải bản gốc": tạo đơn VietQR chờ thanh toán cho trình duyệt này (hoặc dùng lại đơn còn hạn
 * cùng giá) rồi chuyển sang trang mã QR. Giá lấy từ album ở server.
 */
export async function startStudioUnlock(albumId: string) {
  const album = await db.studioAlbum.findUnique({
    where: { id: albumId },
    select: { ...ACCESS_ALBUM_SELECT, slug: true, allowDownload: true, unlockPriceVnd: true, profile: { select: { ...ACCESS_ALBUM_SELECT.profile.select, username: true } } },
  });
  if (!album) redirect("/explore");
  const back = `/studio/${album.profile.username}/${album.slug}`;
  const user = await getCurrentUser();
  const { canView } = await albumAccess(album, user);
  if (!canView || album.allowDownload || !album.unlockPriceVnd || !(await paymentAccount())) redirect(back);
  // Chủ album, admin hoặc trình duyệt đã mua: tải được rồi, không tạo đơn
  if (await canDownloadOriginal(album)) redirect(back);
  if (!hit(`studio-unlock:${await clientIp()}`, 20, 60 * 60_000)) redirect(back);

  const visitorId = await getOrCreateVisitorId();
  const amount = album.unlockPriceVnd;
  const existing = await db.studioOrder.findFirst({
    where: { albumId: album.id, visitorId, amount, status: { in: ["PENDING", "PAID"] }, createdAt: { gt: orderCutoff() } },
    orderBy: { createdAt: "desc" },
    select: { code: true },
  });
  let code = existing?.code;
  for (let i = 0; !code && i < 5; i++) {
    try {
      code = (await db.studioOrder.create({ data: { code: newStudioOrderCode(), albumId: album.id, visitorId, amount }, select: { code: true } })).code;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  if (!code) throw new Error("Không tạo được mã đơn");
  redirect(`${back}/unlock?don=${code}`);
}

/** Khách hủy đơn mở khóa đang chờ */
export async function cancelStudioUnlock(code: string) {
  const visitorId = await readVisitorId();
  const order = await db.studioOrder.findUnique({
    where: { code },
    select: { visitorId: true, album: { select: { slug: true, profile: { select: { username: true } } } } },
  });
  if (!order || !visitorId || order.visitorId !== visitorId) redirect("/explore");
  await db.studioOrder.updateMany({ where: { code, visitorId, status: "PENDING" }, data: { status: "CANCELLED" } });
  redirect(`/studio/${order.album.profile.username}/${order.album.slug}`);
}


/* ───────────── Video trong album (link YouTube / Vimeo / Google Drive / mp4) ───────────── */

/** Album người đang đăng nhập quản lý được: của chính mình, hoặc mọi album khi có quyền studio:edit_any */
async function myAlbum(albumId: string) {
  const user = await requireUser();
  const album = await db.studioAlbum.findFirst({
    where: { id: albumId, ...editableAlbumWhere(user) },
    select: { id: true, title: true, profileId: true, profile: { select: { username: true, userId: true } } },
  });
  return album && { ...album, user };
}

/** Thêm video vào album bằng link (không tải file lên) */
export async function addAlbumVideo(albumId: string, _prev: StudioActionState, formData: FormData): Promise<StudioActionState> {
  return stateIn(await getSiteLang(), await addAlbumVideoIn(albumId, _prev, formData));
}

async function addAlbumVideoIn(albumId: string, _prev: StudioActionState, formData: FormData): Promise<StudioActionState> {
  const album = await myAlbum(albumId);
  if (!album) return { error: "Không tìm thấy album" };
  const url = String(formData.get("url") ?? "").trim().slice(0, 1000);
  const title = String(formData.get("title") ?? "").trim().replace(/\s+/g, " ").slice(0, 120) || null;
  const parsed = parseVideoUrl(url);
  if (!parsed) return { error: "Chưa nhận ra link. Dán link YouTube, Vimeo, Google Drive (đã bật “Bất kỳ ai có đường liên kết”) hoặc file .mp4 bắt đầu bằng https://" };
  const count = await db.studioAlbumVideo.count({ where: { albumId } });
  if (count >= MAX_ALBUM_VIDEOS) return { error: both(`Mỗi album tối đa ${MAX_ALBUM_VIDEOS} video`, `At most ${MAX_ALBUM_VIDEOS} videos per album`) };
  await db.studioAlbumVideo.create({ data: { albumId, url, title, ...parsed, sortOrder: count } });
  await logAlbumEdit(album.user, album, "STUDIO_ALBUM_EDIT", `thêm video ${title ?? url}`);
  updateTag(studioAlbumTag(albumId));
  updateTag(STUDIO_FEED_TAG);
  refresh();
  return { ok: true };
}

/** Video tải lên, bước 1: giữ chỗ dung lượng, trả link đẩy file (xem src/lib/studio-video-upload.ts) */
export async function startStudioVideoUpload(input: StartVideoInput) {
  try {
    return { ok: true as const, ...(await startVideoUpload(input)) };
  } catch (e) {
    return { ok: false as const, error: msgIn(await getSiteLang(), videoError(e)) };
  }
}

/** Video tải lên, bước 3: đo file thật trên kho và mở cho khách xem */
export async function finishStudioVideoUpload(videoId: string) {
  try {
    const v = await finishVideoUpload(videoId);
    updateTag(studioAlbumTag(v.albumId));
    updateTag(STUDIO_FEED_TAG);
    refresh();
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, error: msgIn(await getSiteLang(), videoError(e)) };
  }
}

function videoError(e: unknown) {
  if (e instanceof VideoUploadError) return e.message;
  console.error("studio video upload:", e);
  return "Chưa tải được video, thử lại sau";
}

export async function deleteAlbumVideo(videoId: string) {
  const user = await requireUser();
  const v = await db.studioAlbumVideo.findFirst({
    where: { id: videoId, album: editableAlbumWhere(user) },
    select: {
      id: true,
      albumId: true,
      provider: true,
      title: true,
      storageKey: true,
      posterKey: true,
      sizeBytes: true,
      album: { select: { profileId: true, title: true, profile: { select: { userId: true } } } },
    },
  });
  if (!v) return;
  // Video tải lên: xóa cả file trên kho và trả lại dung lượng Studio
  if (v.provider === "upload") await removeUploadVideo(v);
  else await db.studioAlbumVideo.delete({ where: { id: v.id } });
  await logAlbumEdit(user, v.album, "STUDIO_VIDEO_REMOVE", v.title ?? v.id);
  updateTag(studioAlbumTag(v.albumId));
  updateTag(STUDIO_FEED_TAG);
  refresh();
}

/** Đưa video lên đầu / xuống cuối danh sách (dir = -1 lên, 1 xuống) */
export async function moveAlbumVideo(videoId: string, dir: -1 | 1) {
  const user = await requireUser();
  const v = await db.studioAlbumVideo.findFirst({ where: { id: videoId, album: editableAlbumWhere(user) }, select: { id: true, albumId: true } });
  if (!v) return;
  const list = await db.studioAlbumVideo.findMany({ where: { albumId: v.albumId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const i = list.findIndex((x) => x.id === v.id);
  const j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db.$transaction(list.map((x, k) => db.studioAlbumVideo.update({ where: { id: x.id }, data: { sortOrder: k } })));
  updateTag(studioAlbumTag(v.albumId));
  updateTag(STUDIO_FEED_TAG);
  refresh();
}

/* ───────────── Lọc ảnh lỗi (chạy trên trình duyệt của chủ album) ───────────── */

const QC_FLAGS = new Set(["blur", "dark", "bright", "dup", "eyes"]);

/** Lưu kết quả bộ lọc ảnh lỗi cho các ảnh vừa kiểm tra (ảnh không lỗi được xóa cờ) */
export async function saveQcFlags(albumId: string, results: { id: string; flags: string[]; qc?: unknown }[]) {
  const album = await myAlbum(albumId);
  if (!album || !Array.isArray(results)) return { ok: false };
  const rows = results.slice(0, 5000).map((r) => ({ id: String(r.id), flags: [...new Set((r.flags ?? []).filter((f) => QC_FLAGS.has(f)))], qc: unpackQc(r.qc) }));
  // Gom theo bộ cờ để cập nhật ít câu lệnh
  const groups = new Map<string, string[]>();
  for (const r of rows) {
    const key = r.flags.sort().join(",");
    groups.set(key, [...(groups.get(key) ?? []), r.id]);
  }
  await db.$transaction([
    ...[...groups].map(([key, ids]) => db.studioMedia.updateMany({ where: { albumId, id: { in: ids } }, data: { qcFlags: key ? key.split(",") : [] } })),
    // Số đo mỗi ảnh một giá trị: chỉ gửi kèm cho ảnh vừa quét (client chia nhỏ từng đợt)
    ...rows
      .filter((r) => r.qc)
      .slice(0, 500)
      .map((r) => db.studioMedia.updateMany({ where: { albumId, id: r.id }, data: { qcMetrics: packQc(r.qc!.m, r.qc!.eyesClosed) } })),
  ]);
  return { ok: true };
}

/** Ẩn / hiện ảnh với khách (ảnh ẩn chỉ chủ album thấy, không hiện trên Khám phá) */
export async function setMediaHidden(albumId: string, ids: string[], hidden: boolean) {
  const album = await myAlbum(albumId);
  if (!album || !Array.isArray(ids) || ids.length === 0) return { ok: false };
  await db.studioMedia.updateMany({ where: { albumId, id: { in: ids.slice(0, 5000).map(String) } }, data: { hiddenAt: hidden ? new Date() : null } });
  await logAlbumEdit(album.user, album, "STUDIO_ALBUM_EDIT", `${hidden ? "ẩn" : "hiện lại"} ${Math.min(ids.length, 5000)} ảnh`);
  updateTag(studioAlbumTag(albumId));
  updateTag(studioProfileTag(album.profile.username));
  updateTag(STUDIO_FEED_TAG);
  refresh();
  return { ok: true };
}

/* ───────────── Tên miền riêng của Studio ───────────── */

export type DomainState = { ok?: boolean; error?: string };

async function myCreatorProfile() {
  const user = await requireUser();
  const p = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true, username: true } });
  return p && p.role !== "CLIENT" ? p : null;
}

/** Nhập / đổi tên miền: tạo mã xác minh mới, chưa hoạt động cho tới khi kiểm tra DNS đạt */
export async function saveStudioDomain(_prev: DomainState, formData: FormData): Promise<DomainState> {
  return stateIn(await getSiteLang(), await saveStudioDomainIn(_prev, formData));
}

async function saveStudioDomainIn(_prev: DomainState, formData: FormData): Promise<DomainState> {
  const profile = await myCreatorProfile();
  if (!profile) return { error: "Chỉ Studio của thợ chụp / họa sĩ mới gắn được tên miền" };
  if (!(await domainConfig())) return { error: "Tính năng đang chờ quản trị viên bật" };
  const host = normalizeHost(String(formData.get("host") ?? ""));
  if (!host) return { error: "Tên miền chưa đúng, vd album.tenstudio.vn" };
  const taken = await db.studioDomain.findUnique({ where: { host }, select: { profileId: true } });
  if (taken && taken.profileId !== profile.id) return { error: "Tên miền này đã được một Studio khác dùng" };
  const old = await db.studioDomain.findUnique({ where: { profileId: profile.id }, select: { host: true } });
  const token = `amoframe-${randomBytes(12).toString("hex")}`;
  await db.studioDomain.upsert({
    where: { profileId: profile.id },
    create: { profileId: profile.id, host, token },
    update: old?.host === host ? {} : { host, token, verifiedAt: null, checkedAt: null, lastError: null },
  });
  if (old) forgetHost(old.host);
  forgetHost(host);
  refresh();
  return { ok: true };
}

/** Kiểm tra DNS ngay: đạt thì tên miền hoạt động */
export async function verifyStudioDomain(): Promise<DomainState> {
  return stateIn(await getSiteLang(), await verifyStudioDomainIn());
}

async function verifyStudioDomainIn(): Promise<DomainState> {
  const profile = await myCreatorProfile();
  if (!profile) return { error: "Không tìm thấy Studio" };
  const cfg = await domainConfig();
  const d = await db.studioDomain.findUnique({ where: { profileId: profile.id } });
  if (!cfg || !d) return { error: "Chưa có tên miền" };
  if (!hit(`domain-check:${profile.id}`, 20, 10 * 60_000)) return { error: "Bạn kiểm tra quá nhiều lần, đợi vài phút rồi thử lại" };
  const r = await checkDns(d.host, d.token, cfg);
  await db.studioDomain.update({
    where: { id: d.id },
    data: { checkedAt: new Date(), lastError: r.error, ...(r.ok ? { verifiedAt: d.verifiedAt ?? new Date() } : { verifiedAt: null }) },
  });
  forgetHost(d.host);
  refresh();
  return r.ok ? { ok: true } : { error: r.error ?? "Chưa đạt" };
}

export async function removeStudioDomain() {
  const profile = await myCreatorProfile();
  if (!profile) return;
  const d = await db.studioDomain.findUnique({ where: { profileId: profile.id }, select: { host: true } });
  if (!d) return;
  await db.studioDomain.delete({ where: { profileId: profile.id } });
  forgetHost(d.host);
  refresh();
}
