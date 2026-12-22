import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { both } from "./site-messages";
import { REVIEW_LIMITS } from "./studio-review-rules";
import type { FormState } from "./validation";

/** Đánh giá từ khách, phần của thợ: dùng chung cho server action trên web và API của app Amoframe Studio. Nơi gọi đã kiểm tra quyền */

export type InviteState = { ok?: boolean; error?: string; token?: string } | null;
type Owner = { id: string };

export const clean = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
export const oneLine = (v: unknown, max: number) => clean(v, max).replace(/\s+/g, " ");

/** Tạo link mời đánh giá cho một khách */
export async function createReviewInviteFor(profile: Owner, formData: FormData): Promise<NonNullable<InviteState>> {
  const clientName = oneLine(formData.get("clientName"), REVIEW_LIMITS.nameMax);
  if (clientName.length < 2) return { error: "Nhập tên khách (vd Anh Tuấn & Chị Mai)" };
  const albumId = String(formData.get("albumId") ?? "").trim() || null;
  if (albumId && !(await db.studioAlbum.count({ where: { id: albumId, profileId: profile.id } }))) return { error: "Không tìm thấy album" };
  const clientId = String(formData.get("clientId") ?? "").trim() || null;
  if (clientId && !(await db.studioClient.count({ where: { id: clientId, profileId: profile.id } }))) return { error: "Không tìm thấy khách" };
  const open = await db.studioReview.count({ where: { profileId: profile.id, submittedAt: null } });
  if (open >= REVIEW_LIMITS.openInvitesMax) {
    return { error: both(`Đã có ${open} lời mời chưa trả lời, xóa bớt lời mời cũ trước`, `${open} invites are still unanswered, delete some old ones first`) };
  }
  const token = randomBytes(18).toString("base64url");
  await db.studioReview.create({ data: { profileId: profile.id, token, clientName, albumId, clientId } });
  return { ok: true, token };
}

/** Xóa lời mời chưa trả lời (đánh giá khách đã gửi thì chỉ ẩn được, không xóa) */
export async function deleteReviewInviteFor(profile: Owner, id: string) {
  await db.studioReview.deleteMany({ where: { id, profileId: profile.id, submittedAt: null } });
}

/** Ẩn / hiện một đánh giá trên trang Studio. Nơi gọi làm mới trang Studio công khai */
export async function setReviewHiddenFor(profile: Owner, id: string, hidden: boolean) {
  await db.studioReview.updateMany({ where: { id, profileId: profile.id, submittedAt: { not: null } }, data: { hiddenAt: hidden ? new Date() : null } });
}

/** Trả lời công khai một đánh giá (để trống = xóa câu trả lời) */
export async function replyReviewFor(profile: Owner, id: string, text: unknown): Promise<FormState> {
  const reply = clean(text, REVIEW_LIMITS.replyMax);
  const r = await db.studioReview.updateMany({
    where: { id, profileId: profile.id, submittedAt: { not: null } },
    data: { reply: reply || null, repliedAt: reply ? new Date() : null },
  });
  if (!r.count) return { message: "Không tìm thấy đánh giá" };
  return { ok: true, message: reply ? "Đã lưu câu trả lời" : "Đã xóa câu trả lời" };
}
