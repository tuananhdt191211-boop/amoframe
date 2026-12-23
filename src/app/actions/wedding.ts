"use server";

import { z } from "zod";
import { guestGuard } from "@/lib/guest-guard";
import { knownEvents, rsvpClosedWhy, rsvpKey, weddingEndsAt } from "@/lib/rsvp";
import { eventsFor } from "@/lib/events";
import { Prisma } from "@/generated/prisma/client";
import { redirect } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { after } from "next/server";
import { pushRsvp, pushWish } from "@/lib/wedding-notify";
import { db } from "@/lib/db";
import { getMyWedding, requireUser } from "@/lib/dal";
import { resolvePlaylist } from "@/lib/music";
import { initialPlan, PLANS } from "@/lib/plans";
import { weddingSlug } from "@/lib/slug";
import { formToObject, invalid, rsvpSchema, weddingSchema, wishSchema, type FormState } from "@/lib/validation";
import { getTemplate } from "@/templates";
import { weddingTag } from "@/lib/public-data";
import { MOMENTS_TAG } from "@/lib/moments";
import { GUEST_TOKEN_RE } from "@/lib/guests";
import { deleteFolder } from "@/lib/storage";
import { GUEST_MSG, formLang, guestErrors } from "@/templates/i18n";
import { getSiteLang } from "@/lib/site-lang-server";
import { stateIn } from "@/lib/site-messages";

function checkTemplateAllowed(
  templateId: string,
  plan: keyof typeof PLANS,
  raw: Record<string, string>,
): FormState | null {
  if (getTemplate(templateId).premium && !PLANS[plan].premiumTemplates) {
    return invalid({ templateId: ["Mẫu này thuộc gói Premium. Hãy nâng cấp để sử dụng."] }, raw);
  }
  return null;
}

/** Câu báo theo nút VI / EN của chủ thiệp (redirect vẫn ném ra như thường) */
export async function createWedding(prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await createWeddingIn(prev, formData));
}

async function createWeddingIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = formToObject(formData);
  const parsed = weddingSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);

  // Đám cưới mới bắt đầu ở gói Miễn phí; admin được Premium ngay
  const plan = initialPlan(user.role);
  const denied = checkTemplateAllowed(parsed.data.templateId, plan, raw);
  if (denied) return denied;

  const { tracks, groomQrKey, brideQrKey, design: designValue, ...rest } = parsed.data;
  const data = { ...rest, design: designValue ?? Prisma.DbNull };
  const playlist = await resolvePlaylist(null, tracks, plan, user.id);
  if ("error" in playlist) return invalid({ tracks: [playlist.error] }, raw);

  const initialSectionPhotos: Record<string, unknown> = {};
  if (groomQrKey) initialSectionPhotos.groomQr = { qrKey: groomQrKey };
  if (brideQrKey) initialSectionPhotos.brideQr = { qrKey: brideQrKey };

  const wedding = await db.wedding.create({
    data: {
      ...data,
      sectionPhotos: initialSectionPhotos as object,
      plan,
      ownerId: user.id,
      slug: weddingSlug(data.groomName, data.brideName),
      playlist: { create: playlist.ids.map((trackId, sortOrder) => ({ trackId, sortOrder })) },
    },
    select: { id: true },
  });
  if (playlist.ids.length > 0) {
    await db.track.updateMany({
      where: { id: { in: playlist.ids }, ownerId: user.id, weddingId: null },
      data: { weddingId: wedding.id },
    });
  }
  redirect(`/dashboard/${wedding.id}`);
}

export async function updateWedding(weddingId: string, prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await updateWeddingIn(weddingId, prev, formData));
}

async function updateWeddingIn(weddingId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const wedding = await getMyWedding(weddingId); // kiểm tra quyền sở hữu
  const raw = formToObject(formData);
  const parsed = weddingSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);

  const denied = checkTemplateAllowed(parsed.data.templateId, wedding.plan, raw);
  if (denied) return denied;

  const { tracks, groomQrKey, brideQrKey, design: designValue, ...rest } = parsed.data;
  const data = { ...rest, design: designValue ?? Prisma.DbNull };
  const playlist = await resolvePlaylist(wedding.id, tracks, wedding.plan, wedding.ownerId);
  if ("error" in playlist) return invalid({ tracks: [playlist.error] }, raw);

  const prevSec =
    wedding.sectionPhotos && typeof wedding.sectionPhotos === "object" && !Array.isArray(wedding.sectionPhotos)
      ? { ...(wedding.sectionPhotos as Record<string, unknown>) }
      : {};
  if (groomQrKey) prevSec.groomQr = { qrKey: groomQrKey };
  else delete prevSec.groomQr;
  if (brideQrKey) prevSec.brideQr = { qrKey: brideQrKey };
  else delete prevSec.brideQr;

  await db.$transaction([
    db.wedding.update({ where: { id: wedding.id }, data: { ...data, sectionPhotos: prevSec as object } }),
    db.weddingTrack.deleteMany({ where: { weddingId: wedding.id } }),
    db.weddingTrack.createMany({
      data: playlist.ids.map((trackId, sortOrder) => ({ weddingId: wedding.id, trackId, sortOrder })),
    }),
  ]);
  updateTag(weddingTag(wedding.slug));
  return { ok: true, message: "Đã lưu thay đổi", values: raw };
}

export async function deleteWedding(weddingId: string) {
  const wedding = await getMyWedding(weddingId);
  await db.wedding.delete({ where: { id: wedding.id } });
  await deleteFolder(wedding.id);
  updateTag(weddingTag(wedding.slug));
  updateTag(MOMENTS_TAG);
  redirect("/dashboard");
}

export async function submitRsvp(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  // Ô chọn lễ gửi nhiều giá trị cùng tên, formToObject chỉ giữ giá trị cuối
  const picked = formData.getAll("events").map(String);
  const raw = { ...formToObject(formData), events: picked.join(",") };
  const lang = formLang(formData);
  const guard = await guestGuard("rsvp", slug, formData);
  if (guard === "bot") return { ok: true, message: GUEST_MSG[lang].rsvpThanks };
  if (guard === "limited") return { message: GUEST_MSG[lang].tooMany, values: raw };
  const parsed = rsvpSchema.safeParse(raw);
  if (!parsed.success) return invalid(guestErrors(z.flattenError(parsed.error).fieldErrors, lang), raw);

  const wedding = await db.wedding.findFirst({
    where: { slug, hiddenAt: null },
    select: { id: true, eventTitle: true, eventDate: true, venueName: true, venueAddress: true, mapUrl: true, extraEvents: true, rsvpUntil: true },
  });
  if (!wedding) return { message: GUEST_MSG[lang].notFound };
  // Lễ cưới đã qua hoặc chủ thiệp đã chốt danh sách (form trên thiệp cũng đã đóng, chặn cả trang mở từ trước)
  const why = rsvpClosedWhy(wedding);
  if (why) return { message: GUEST_MSG[lang][why === "past" ? "rsvpClosed" : "rsvpClosedEarly"], values: raw };

  const data = parsed.data;
  const events = data.attendance === "DECLINED" ? [] : knownEvents(eventsFor(wedding).list, picked).map((e) => e.id);
  // `askEvents`: form có hỏi dự lễ nào (trang mở từ trước khi có câu hỏi thì không gửi ô này, vẫn nhận)
  if (data.attendance === "ATTENDING" && !events.length && formData.has("askEvents")) {
    return invalid(guestErrors({ events: ["Vui lòng chọn ít nhất một lễ"] }, lang), raw);
  }
  // Khách mở từ link riêng trong danh sách khách mời: gắn câu trả lời về đúng khách
  const token = formData.get("k");
  const guest =
    typeof token === "string" && GUEST_TOKEN_RE.test(token)
      ? await db.guest.findFirst({ where: { token, weddingId: wedding.id }, select: { id: true } })
      : null;
  const row = {
    ...data,
    events,
    guestId: guest?.id ?? null,
    guestCount: data.attendance === "DECLINED" ? 0 : data.guestCount,
  };
  // Cùng một khách gửi lại (đổi ý, bấm hai lần): sửa câu trả lời cũ, không thêm dòng (src/lib/rsvp.ts)
  const key = rsvpKey(row);
  const earlier = await db.rsvp.findMany({
    where: { weddingId: wedding.id, ...(row.guestId ? { guestId: row.guestId } : { guestId: null }) },
    orderBy: { createdAt: "desc" },
    select: { id: true, guestId: true, phone: true, name: true },
    take: 3000,
  });
  const same = earlier.find((r) => rsvpKey(r) === key);
  const saved = same
    ? await db.rsvp.update({ where: { id: same.id }, data: { ...row, createdAt: new Date() }, select: { id: true } })
    : await db.rsvp.create({ data: { ...row, weddingId: wedding.id }, select: { id: true } });
  after(() => pushRsvp(saved.id));
  return { ok: true, message: GUEST_MSG[lang].rsvpThanks };
}

export async function submitWish(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const lang = formLang(formData);
  const guard = await guestGuard("wish", slug, formData);
  if (guard === "bot") return { ok: true, message: GUEST_MSG[lang].wishThanks };
  if (guard === "limited") return { message: GUEST_MSG[lang].tooMany, values: raw };
  const parsed = wishSchema.safeParse(raw);
  if (!parsed.success) return invalid(guestErrors(z.flattenError(parsed.error).fieldErrors, lang), raw);

  const wedding = await db.wedding.findFirst({ where: { slug, hiddenAt: null }, select: { id: true } });
  if (!wedding) return { message: GUEST_MSG[lang].notFound };

  // Bấm gửi hai lần cùng một lời chúc: chỉ lưu một
  const dup = await db.wish.findFirst({
    where: { weddingId: wedding.id, name: parsed.data.name, message: parsed.data.message, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
    select: { id: true },
  });
  if (dup) return { ok: true, message: GUEST_MSG[lang].wishThanks };
  const wish = await db.wish.create({ data: { ...parsed.data, weddingId: wedding.id }, select: { id: true } });
  updateTag(weddingTag(slug));
  after(() => pushWish(wish.id));
  return { ok: true, message: GUEST_MSG[lang].wishThanks };
}

/**
 * Chủ thiệp chốt danh sách khách: `until` = "now" (đóng ngay), "YYYY-MM-DD" (nhận tới hết ngày đó, giờ Việt Nam)
 * hoặc null (nhận tới hết ngày cưới, cũng là mở lại).
 */
export async function setRsvpUntil(weddingId: string, until: string | null) {
  const wedding = await getMyWedding(weddingId);
  let value: Date | null = null;
  if (until === "now") value = new Date();
  else if (until !== null) {
    if (typeof until !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return;
    const end = new Date(`${until}T23:59:59.999+07:00`);
    // Ngày đã qua thì bỏ qua (ô ngày trên trang đã chặn); từ ngày cưới trở đi = không đặt hạn riêng
    if (Number.isNaN(end.getTime()) || end.getTime() < Date.now()) return;
    value = end < weddingEndsAt(wedding) ? end : null;
  }
  await db.wedding.update({ where: { id: wedding.id }, data: { rsvpUntil: value } });
  updateTag(weddingTag(wedding.slug));
  refresh();
}

/** Chủ thiệp ẩn/hiện một lời chúc trong sổ lưu bút */
export async function toggleWishHidden(weddingId: string, wishId: string) {
  const wedding = await getMyWedding(weddingId);
  const wish = await db.wish.findFirst({ where: { id: wishId, weddingId: wedding.id } });
  if (!wish) return;
  await db.wish.update({ where: { id: wish.id }, data: { hidden: !wish.hidden } });
  updateTag(weddingTag(wedding.slug));
}
