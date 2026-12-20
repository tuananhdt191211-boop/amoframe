import "server-only";
import { latestRsvps } from "@/lib/rsvp";
import { cache } from "react";
import { redirect, notFound } from "next/navigation";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { getSession } from "./session";
import { type AdminPermission, canAccessAdminPanel, hasPermission } from "./permissions";
import type { AuditTarget } from "./admin-audit";

/**
- Data Access Layer: mọi truy cập dữ liệu cần đăng nhập đi qua đây,
- để việc kiểm tra quyền nằm sát dữ liệu chứ không phụ thuộc giao diện.
 */

/** Người đang đăng nhập; tài khoản bị khóa coi như chưa đăng nhập. */
export const getCurrentUser = cache(async () => {
  const session = await getSession();
  if (!session?.userId) return null;

  try {
    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true, email: true, role: true, permissions: true, canBypassPayment: true, freeWeddingQuota: true, blockedAt: true, avatarKey: true, sessionsValidAfter: true },
    });
    if (!user || user.blockedAt) return null;
    // Phiên tạo trước lần đặt lại mật khẩu gần nhất: coi như đã đăng xuất
    if (user.sessionsValidAfter && session.issuedAt < user.sessionsValidAfter.getTime()) return null;
    return user;
  } catch (error) {
    console.error("Temp bypass getCurrentUser:", error);
    return null;
  }
});

/** Thông tin cho menu tài khoản trên header (ảnh, tên, Studio nếu có); null = chưa đăng nhập */
export const getMenuUser = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return null;
  const studio = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { username: true, role: true, isPublic: true } });
  return {
    name: user.name || user.email.split("@")[0],
    email: user.email,
    avatarKey: user.avatarKey,
    isAdmin: canAccessAdminPanel(user),
    role: user.role,
    studio,
  };
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
- Bắt buộc là admin. Chưa đăng nhập: về trang đăng nhập admin.
- Đăng nhập bằng tài khoản thường: 404 (không để lộ khu quản trị).
- Mọi trang và server action của /admin phải gọi hàm này.
 */
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (user.role !== "ADMIN") notFound();
  return user;
}

export async function requirePanelUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (!canAccessAdminPanel(user)) notFound();
  return user;
}

export async function requirePermission(perm: AdminPermission) {
  const user = await requirePanelUser();
  if (!hasPermission(user, perm)) notFound();
  return user;
}

export async function logAdminAction(input: {
  actorId: string;
  action: string;
  targetType: AuditTarget;
  targetId: string;
  note?: string | null;
  metadata?: Prisma.InputJsonValue;
}) {
  // Nhật ký không được làm hỏng thao tác chính: lỗi ghi chỉ in ra log máy chủ
  await db.adminAuditLog
    .create({
      data: {
        actorId: input.actorId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        note: input.note ?? null,
        metadata: input.metadata,
      },
    })
    .catch((err) => console.error("logAdminAction", err));
}

export async function getMyWeddings() {
  const user = await requireUser();
  return db.wedding.findMany({
    where: { ownerId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { rsvps: true, photos: true } },
      // Ảnh đầu album làm ảnh bìa thẻ thiệp
      photos: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 1, select: { storageKey: true } },
    },
  });
}

/** Thiệp sửa gần nhất của người đang đăng nhập (để điền sẵn thông tin khi tạo thiệp mới); chưa có thì null */
export async function getMyLatestWedding() {
  const user = await requireUser();
  return db.wedding.findFirst({ where: { ownerId: user.id }, orderBy: { updatedAt: "desc" } });
}

/** Lấy đám cưới của chính người đang đăng nhập; của người khác thì trả 404. */
export async function getMyWedding(id: string) {
  const user = await requireUser();
  const canEditAny = hasPermission(user, "wedding:edit_any");
  const wedding = await db.wedding.findFirst({ where: canEditAny ? { id } : { id, ownerId: user.id } });
  if (!wedding) notFound();
  return wedding;
}

/** Câu trả lời mới nhất của mỗi khách (gộp các lần gửi lại, src/lib/rsvp.ts) */
export async function getMyWeddingRsvps(id: string) {
  const wedding = await getMyWedding(id);
  return latestRsvps(
    await db.rsvp.findMany({
      where: { weddingId: wedding.id },
      orderBy: { createdAt: "desc" },
    }),
  );
}

export async function getMyWeddingWishes(id: string) {
  const wedding = await getMyWedding(id);
  return db.wish.findMany({
    where: { weddingId: wedding.id },
    orderBy: { createdAt: "desc" },
  });
}

/** Yêu cầu bài hát: chưa phát lên trước, mới nhất trước */
export async function getMyWeddingSongRequests(id: string) {
  const wedding = await getMyWedding(id);
  return db.songRequest.findMany({
    where: { weddingId: wedding.id },
    orderBy: [{ played: "asc" }, { createdAt: "desc" }],
  });
}

export async function getMyWeddingPhotos(id: string) {
  const wedding = await getMyWedding(id);
  return db.photo.findMany({
    where: { weddingId: wedding.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, storageKey: true, shareStatus: true },
  });
}