"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/dal";
import { formatDay, dayKey, rangeLabel } from "@/lib/booking";
import { notify } from "@/lib/push";
import { clientIp, hit } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/site";
import { getSiteLang } from "@/lib/site-lang-server";
import { both, msgIn, stateIn } from "@/lib/site-messages";
import { isCreatorRole } from "@/lib/studio-tags";
import { APPOINTMENT_LIMITS, APPOINTMENT_TOKEN_RE, appointmentOpen, appointmentPath } from "@/lib/appointment-rules";
import type { FormState } from "@/lib/validation";

/**
 * Link lịch hẹn gửi khách. Phía thợ: lấy link (tạo khóa lần đầu), soạn danh sách chuẩn bị, đánh dấu đã xử lý
 * yêu cầu dời lịch. Phía khách (không đăng nhập, khóa trong link là đủ): xác nhận có mặt, xin dời lịch.
 */

async function myCreator() {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true } });
  return profile && isCreatorRole(profile.role) ? profile : null;
}

/** Link cho khách của một lịch (tạo khóa nếu chưa có). Bận riêng / lịch đã hủy không có link. */
export async function appointmentLink(bookingId: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const lang = await getSiteLang();
  const profile = await myCreator();
  if (!profile) return { ok: false, error: msgIn(lang, "Không tìm thấy Studio") };
  const b = await db.studioBooking.findFirst({ where: { id: bookingId, profileId: profile.id, isBlock: false }, select: { id: true, token: true, status: true } });
  if (!b) return { ok: false, error: msgIn(lang, "Không tìm thấy lịch này.") };
  if (b.status === "CANCELLED") return { ok: false, error: msgIn(lang, "Lịch đã hủy nên không gửi link được") };
  let token = b.token;
  if (!token) {
    token = randomBytes(18).toString("base64url");
    // Hai lần bấm cùng lúc: chỉ lần đầu ghi được, lần sau đọc lại khóa đã lưu
    await db.studioBooking.updateMany({ where: { id: b.id, token: null }, data: { token } });
    token = (await db.studioBooking.findUniqueOrThrow({ where: { id: b.id }, select: { token: true } })).token!;
  }
  return { ok: true, url: `${siteUrl()}${appointmentPath(token)}` };
}

/** Danh sách việc khách cần chuẩn bị (hiện trên mọi link lịch hẹn của Studio) */
export async function saveAppointmentChecklist(_prev: FormState, formData: FormData): Promise<FormState> {
  const lang = await getSiteLang();
  const profile = await myCreator();
  if (!profile) return stateIn(lang, { message: "Không tìm thấy Studio" });
  const text = String(formData.get("checklist") ?? "").trim();
  if (text.length > APPOINTMENT_LIMITS.checklist) return stateIn(lang, { message: both(`Tối đa ${APPOINTMENT_LIMITS.checklist} ký tự`, `At most ${APPOINTMENT_LIMITS.checklist} characters`), values: { checklist: text } });
  await db.creatorProfile.update({ where: { id: profile.id }, data: { bookingChecklist: text || null } });
  refresh();
  return stateIn(lang, { ok: true, message: "Đã lưu danh sách chuẩn bị.", values: { checklist: text } });
}

/** Thợ đã liên hệ khách về yêu cầu dời lịch: xóa yêu cầu (đổi giờ thì sửa lịch như thường) */
export async function resolveReschedule(bookingId: string) {
  const profile = await myCreator();
  if (!profile) return;
  await db.studioBooking.updateMany({ where: { id: bookingId, profileId: profile.id }, data: { rescheduleNote: null, rescheduleAt: null } });
  refresh();
}

// ============ Phía khách ============

async function openByToken(token: string) {
  if (!APPOINTMENT_TOKEN_RE.test(token)) return null;
  const b = await db.studioBooking.findUnique({
    where: { token },
    select: {
      id: true,
      status: true,
      isBlock: true,
      title: true,
      clientName: true,
      startAt: true,
      endAt: true,
      allDay: true,
      clientConfirmedAt: true,
      profile: { select: { userId: true, user: { select: { blockedAt: true } } } },
    },
  });
  if (!b || b.isBlock || b.profile.user.blockedAt) return null;
  return b;
}

const when = (b: { startAt: Date; endAt: Date; allDay: boolean }) => `${formatDay(dayKey(b.startAt))} · ${rangeLabel(b)}`;

/** Khách bấm "Tôi sẽ có mặt" */
export async function confirmAppointment(token: string): Promise<{ ok: boolean; error?: string }> {
  const lang = await getSiteLang();
  if (!hit(`appt-confirm:${await clientIp()}`, 20, 60 * 60_000)) return { ok: false, error: msgIn(lang, "Bạn thao tác nhiều quá, thử lại sau ít phút.") };
  const b = await openByToken(token);
  if (!b || b.status !== "CONFIRMED" || !appointmentOpen(b)) return { ok: false, error: msgIn(lang, "Lịch này không còn xác nhận được") };
  const done = await db.studioBooking.updateMany({ where: { id: b.id, clientConfirmedAt: null }, data: { clientConfirmedAt: new Date() } });
  if (done.count === 1) {
    after(() =>
      notify([b.profile.userId], "booking", {
        title: `${b.clientName ?? "Khách"} xác nhận sẽ có mặt`,
        body: `${b.title} · ${when(b)}`,
        url: `/dashboard/studio/calendar?ngay=${dayKey(b.startAt)}#chi-tiet`,
        tag: `appt-${b.id}`,
      }).catch(() => {}),
    );
  }
  refresh();
  return { ok: true };
}

/** Khách xin dời lịch: ghi lời nhắn, bỏ xác nhận có mặt cũ, báo thợ */
export async function requestReschedule(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const lang = await getSiteLang();
  const note = String(formData.get("note") ?? "").trim().slice(0, APPOINTMENT_LIMITS.rescheduleNote);
  if (note.length < 5) return stateIn(lang, { errors: { note: ["Cho Studio biết bạn muốn dời sang khi nào"] }, values: { note } });
  if (!hit(`appt-move:${await clientIp()}`, 5, 60 * 60_000)) return stateIn(lang, { message: "Bạn thao tác nhiều quá, thử lại sau ít phút.", values: { note } });
  const b = await openByToken(token);
  if (!b || !appointmentOpen(b)) return stateIn(lang, { message: "Lịch này không còn dời được, hãy liên hệ Studio", values: { note } });
  await db.studioBooking.update({ where: { id: b.id }, data: { rescheduleNote: note, rescheduleAt: new Date(), clientConfirmedAt: null } });
  after(() =>
    notify([b.profile.userId], "booking", {
      title: `${b.clientName ?? "Khách"} xin dời lịch`,
      body: `${b.title} · ${when(b)}\n“${note.slice(0, 120)}”`,
      url: `/dashboard/studio/calendar?ngay=${dayKey(b.startAt)}#chi-tiet`,
      tag: `appt-${b.id}`,
    }).catch(() => {}),
  );
  refresh();
  return stateIn(lang, { ok: true, message: "Đã gửi. Studio sẽ liên hệ bạn để chốt giờ mới." });
}
