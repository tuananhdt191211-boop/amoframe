"use server";

import { refresh, updateTag } from "next/cache";
import { recordGameGemPayment, cancelGameGemOrder } from "@/game/server/gem-topup";
import { FEED_TAG } from "@/lib/community";
import { forgetHost } from "@/lib/custom-domain";
import { logAdminAction, requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { letterTag } from "@/lib/letter-cards";
import { recordLetterPayment } from "@/lib/letter-orders";
import { recordStudioPlanPayment } from "@/lib/studio-plan-orders";
import { STUDIO_PLANS } from "@/lib/studio-plans";
import { recordStudioPayment } from "@/lib/studio-payments";
import { DEFAULT_STORAGE_GB, STORAGE_GB_MAX, STUDIO_FEED_TAG, studioAlbumTag, studioProfileTag } from "@/lib/studio-tags";
import { TRENDING_TAG } from "@/lib/trending";
import { bookingTag } from "@/lib/booking";
import { removeUploadVideo } from "@/lib/studio-video-upload";

/*
 * Thao tác quản trị cho Creator Studio và các nguồn tiền ngoài đơn thiệp (đơn mở khóa ảnh Studio, đơn nạp Gems game).
 * Mỗi hàm tự kiểm tra quyền (server action là endpoint công khai) và ghi nhật ký.
 */

const clean = (v: unknown, max = 300) => String(v ?? "").trim().slice(0, max);

/* ---------------- Đơn mở khóa ảnh gốc Studio ---------------- */

/** Xác nhận đã nhận tiền (đối chiếu sao kê): đơn PAID, trình duyệt của khách tải được bản gốc */
export async function confirmStudioOrder(orderId: string, rawNote = "") {
  const actor = await requirePermission("order:confirm");
  const order = await db.studioOrder.findUnique({ where: { id: orderId }, select: { amount: true, paidAmount: true } });
  if (!order) return;
  const note = clean(rawNote, 200);
  await recordStudioPayment(orderId, {
    amount: Math.max(0, order.amount - (order.paidAmount ?? 0)),
    force: true,
    note: `Xác nhận tay bởi ${actor.email}${note ? `: ${note}` : ""}`,
  });
  await logAdminAction({ actorId: actor.id, action: "STUDIO_ORDER_CONFIRM", targetType: "STUDIO_ORDER", targetId: orderId, note: note || null });
  refresh();
}

export async function cancelStudioOrder(orderId: string) {
  const actor = await requirePermission("order:confirm");
  const { count } = await db.studioOrder.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (count) await logAdminAction({ actorId: actor.id, action: "STUDIO_ORDER_CANCEL", targetType: "STUDIO_ORDER", targetId: orderId });
  refresh();
}

/* ---------------- Đơn gói dung lượng Studio ---------------- */

/** Xác nhận đã nhận tiền gói Studio: đơn PAID, gói được mở hoặc cộng thêm hạn */
export async function confirmStudioPlanOrder(orderId: string, rawNote = "") {
  const actor = await requirePermission("order:confirm");
  const order = await db.studioPlanOrder.findUnique({ where: { id: orderId }, select: { amount: true, paidAmount: true, status: true } });
  if (!order || order.status === "PAID") return;
  const note = clean(rawNote, 200);
  await recordStudioPlanPayment(orderId, {
    amount: Math.max(0, order.amount - (order.paidAmount ?? 0)),
    force: true,
    note: `Xác nhận tay bởi ${actor.email}${note ? `: ${note}` : ""}`,
  });
  await logAdminAction({ actorId: actor.id, action: "STUDIO_PLAN_CONFIRM", targetType: "STUDIO_PLAN_ORDER", targetId: orderId, note: note || null });
  refresh();
}

export async function cancelStudioPlanOrder(orderId: string) {
  const actor = await requirePermission("order:confirm");
  const { count } = await db.studioPlanOrder.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (count) await logAdminAction({ actorId: actor.id, action: "STUDIO_PLAN_CANCEL", targetType: "STUDIO_PLAN_ORDER", targetId: orderId });
  refresh();
}

/* ---------------- Đơn mở link thư tay ---------------- */

/** Xác nhận đã nhận tiền một lá thư tay: đơn PAID, link gửi mở được ngay */
export async function confirmLetterOrder(orderId: string, rawNote = "") {
  const actor = await requirePermission("order:confirm");
  const order = await db.letterOrder.findUnique({ where: { id: orderId }, select: { amount: true, paidAmount: true, status: true } });
  if (!order || order.status === "PAID") return;
  const note = clean(rawNote, 200);
  const { slug } = await recordLetterPayment(orderId, {
    amount: Math.max(0, order.amount - (order.paidAmount ?? 0)),
    force: true,
    note: `Xác nhận tay bởi ${actor.email}${note ? `: ${note}` : ""}`,
  });
  if (slug) updateTag(letterTag(slug));
  await logAdminAction({ actorId: actor.id, action: "LETTER_ORDER_CONFIRM", targetType: "LETTER_ORDER", targetId: orderId, note: note || null });
  refresh();
}

export async function cancelLetterOrder(orderId: string) {
  const actor = await requirePermission("order:confirm");
  const { count } = await db.letterOrder.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (count) await logAdminAction({ actorId: actor.id, action: "LETTER_ORDER_CANCEL", targetType: "LETTER_ORDER", targetId: orderId });
  refresh();
}

/** Kết thúc gói dung lượng ngay (dùng khi hoàn tiền). Ảnh của Studio không bị đụng tới. */
export async function endStudioPlan(profileId: string, rawReason = "") {
  const actor = await requirePermission("studio:manage");
  const p = await db.creatorProfile.findUnique({ where: { id: profileId }, select: { studioPlan: true, studioPlanUntil: true } });
  if (!p?.studioPlan) return;
  await db.creatorProfile.update({ where: { id: profileId }, data: { studioPlan: null, studioPlanUntil: null } });
  await logAdminAction({
    actorId: actor.id,
    action: "STUDIO_PLAN_END",
    targetType: "STUDIO",
    targetId: profileId,
    note: clean(rawReason, 200) || null,
    metadata: { plan: STUDIO_PLANS[p.studioPlan].label, until: p.studioPlanUntil?.toISOString() ?? null },
  });
  refresh();
}

/**
 * Đánh dấu đã chuyển tiền bán ảnh cho thợ. Chỉ các đơn admin nhìn thấy lúc bấm (orderIds), đã PAID, chưa trả,
 * và đúng là của Studio này: đơn mới phát sinh sau đó vẫn nằm lại cho lần trả sau.
 */
export async function markStudioPayout(profileId: string, orderIds: string[], rawNote = "") {
  const actor = await requirePermission("payout:manage");
  const ids = [...new Set(orderIds.map(String))].slice(0, 500);
  if (!ids.length) return;
  const note = clean(rawNote, 200) || null;
  const where = { id: { in: ids }, status: "PAID" as const, payoutAt: null, album: { profileId } };
  const sum = await db.studioOrder.aggregate({ where, _sum: { amount: true }, _count: true });
  const { count } = await db.studioOrder.updateMany({ where, data: { payoutAt: new Date(), payoutNote: note } });
  if (count) {
    await logAdminAction({
      actorId: actor.id,
      action: "STUDIO_PAYOUT",
      targetType: "STUDIO",
      targetId: profileId,
      note,
      metadata: { orders: sum._count, amount: sum._sum.amount ?? 0 },
    });
  }
  refresh();
}

/* ---------------- Video trong album Studio ---------------- */

/**
 * Gỡ một video vi phạm (file tải lên hoặc link nhúng). File tải lên bị xóa khỏi kho và dung lượng trả lại cho Studio.
 * Lý do bắt buộc, ghi vào nhật ký (kèm tên video, album, dung lượng) để trả lời chủ Studio khi họ hỏi.
 */
export async function adminRemoveStudioVideo(videoId: string, rawNote = "") {
  const actor = await requirePermission("studio:manage");
  const note = clean(rawNote, 300);
  if (!note) return;
  const v = await db.studioAlbumVideo.findUnique({
    where: { id: String(videoId) },
    select: {
      id: true,
      provider: true,
      title: true,
      url: true,
      storageKey: true,
      posterKey: true,
      sizeBytes: true,
      albumId: true,
      album: { select: { profileId: true, title: true, profile: { select: { username: true } } } },
    },
  });
  if (!v) return;
  if (v.provider === "upload") await removeUploadVideo(v);
  else await db.studioAlbumVideo.delete({ where: { id: v.id } });
  await logAdminAction({
    actorId: actor.id,
    action: "STUDIO_VIDEO_REMOVE",
    targetType: "STUDIO",
    targetId: v.album.profileId,
    note,
    metadata: { videoId: v.id, title: v.title, provider: v.provider, url: v.url || null, album: v.album.title, sizeBytes: v.sizeBytes },
  });
  updateTag(studioAlbumTag(v.albumId));
  updateTag(studioProfileTag(v.album.profile.username));
  updateTag(STUDIO_FEED_TAG);
  refresh();
}

/* ---------------- Đơn nạp Gems (mini game) ---------------- */

export async function confirmGemOrder(code: string) {
  const actor = await requirePermission("order:confirm");
  const res = await recordGameGemPayment(clean(code, 40), { amount: 0, forceApprove: true, note: `Admin ${actor.email} duyệt thủ công` });
  if (res.order) await logAdminAction({ actorId: actor.id, action: "GEM_ORDER_CONFIRM", targetType: "GEM_ORDER", targetId: res.order.code });
  refresh();
}

export async function cancelGemOrder(code: string) {
  const actor = await requirePermission("order:confirm");
  const order = await cancelGameGemOrder(clean(code, 40), `Admin ${actor.email} hủy`);
  if (order) await logAdminAction({ actorId: actor.id, action: "GEM_ORDER_CANCEL", targetType: "GEM_ORDER", targetId: order.code });
  refresh();
}

/* ---------------- Hồ sơ Creator Studio ---------------- */

async function invalidateStudio(profileId: string, username: string) {
  const albums = await db.studioAlbum.findMany({ where: { profileId }, select: { id: true } });
  updateTag(STUDIO_FEED_TAG);
  updateTag(TRENDING_TAG);
  updateTag(FEED_TAG);
  updateTag(studioProfileTag(username));
  updateTag(bookingTag(profileId));
  for (const a of albums) updateTag(studioAlbumTag(a.id));
}

/**
 * Ẩn hồ sơ vi phạm: tắt isPublic và khóa lại (adminHiddenAt) để chủ hồ sơ không tự bật lên được.
 * Album có mã PIN vẫn mở được cho khách đã có mã (giống khi chủ tự ẩn hồ sơ). Bỏ ẩn thì công khai lại.
 */
export async function setStudioHidden(profileId: string, hidden: boolean, rawNote = "") {
  const actor = await requirePermission("studio:manage");
  const note = clean(rawNote, 500);
  if (hidden && !note) throw new Error("Nhập lý do ẩn hồ sơ");
  const p = await db.creatorProfile.update({
    where: { id: profileId },
    data: hidden ? { isPublic: false, adminHiddenAt: new Date(), adminNote: note } : { isPublic: true, adminHiddenAt: null },
    select: { username: true },
  });
  await logAdminAction({ actorId: actor.id, action: hidden ? "STUDIO_HIDE" : "STUDIO_UNHIDE", targetType: "STUDIO", targetId: profileId, note: note || null });
  await invalidateStudio(profileId, p.username);
  refresh();
}

/** Ghi chú nội bộ về một Studio (chủ hồ sơ không thấy) */
export async function setStudioNote(profileId: string, rawNote: string) {
  const actor = await requirePermission("studio:manage");
  const note = clean(rawNote, 500);
  await db.creatorProfile.update({ where: { id: profileId }, data: { adminNote: note || null } });
  await logAdminAction({ actorId: actor.id, action: "STUDIO_NOTE", targetType: "STUDIO", targetId: profileId, note: note || null });
  refresh();
}

/**
 * Mở / thu dung lượng một Studio (GB). null hoặc bằng mặc định = về mặc định 20GB.
 * Hạ thấp hơn phần đang dùng vẫn được (thợ không tải thêm được tới khi xóa bớt), giao diện cảnh báo trước.
 */
export async function setStudioStorageLimit(profileId: string, rawGb: number | null): Promise<{ error?: string }> {
  const actor = await requirePermission("studio:manage");
  const gb = rawGb === null ? null : Math.trunc(Number(rawGb));
  if (gb !== null && (!Number.isFinite(gb) || gb < 1 || gb > STORAGE_GB_MAX)) return { error: `Dung lượng phải từ 1 đến ${STORAGE_GB_MAX} GB` };
  const p = await db.creatorProfile.findUnique({ where: { id: profileId }, select: { storageLimitGb: true } });
  if (!p) return { error: "Không tìm thấy Studio" };
  const next = gb === null || gb === DEFAULT_STORAGE_GB ? null : gb;
  await db.creatorProfile.update({ where: { id: profileId }, data: { storageLimitGb: next } });
  await logAdminAction({
    actorId: actor.id,
    action: "STUDIO_STORAGE",
    targetType: "STUDIO",
    targetId: profileId,
    note: `${p.storageLimitGb ?? DEFAULT_STORAGE_GB} GB → ${next ?? DEFAULT_STORAGE_GB} GB`,
  });
  refresh();
  return {};
}

/** Gỡ tên miền riêng (vd trỏ về trang lừa đảo); chủ Studio thêm lại được nhưng phải xác minh DNS lại */
export async function adminRemoveStudioDomain(profileId: string) {
  const actor = await requirePermission("studio:manage");
  const d = await db.studioDomain.findUnique({ where: { profileId }, select: { host: true } });
  if (!d) return;
  await db.studioDomain.delete({ where: { profileId } });
  forgetHost(d.host);
  await logAdminAction({ actorId: actor.id, action: "STUDIO_DOMAIN_REMOVE", targetType: "STUDIO", targetId: profileId, note: d.host });
  refresh();
}
