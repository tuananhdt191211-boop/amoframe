"use server";

import { randomBytes } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logAdminAction, requirePermission, requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { findPlacesForForm, isPlaceId, mapsKey, type GooglePlace } from "@/lib/google-places";
import { hit } from "@/lib/rate-limit";
import { slugify } from "@/lib/slug";
import { deleteFile } from "@/lib/storage";
import { normalizeLink } from "@/lib/studio-links";
import { formToObject, invalid, type FormState } from "@/lib/validation";
import { ACTIVE_CATEGORIES, inVietnam, PROVINCES, province, STUDIO_CATEGORIES, VENDOR_CATEGORIES, VENDOR_LIMITS, VENDOR_TAG, vendorTag } from "@/lib/vendors";
import { getSiteLang } from "@/lib/site-lang-server";
import { both, stateIn } from "@/lib/site-messages";

/**
 * Dịch vụ cưới. Server action là endpoint công khai nên mỗi hàm tự kiểm tra đăng nhập / quyền.
 * Trang mới hoặc vừa sửa luôn về PENDING chờ admin duyệt (admin tự thêm thì hiện ngay),
 * để không ai đổi một trang đã duyệt thành spam.
 */

const [NMIN, NMAX] = VENDOR_LIMITS.name;
const optional = (max: number, msg: string) => z.string().trim().max(max, msg);
const coord = z.union([z.literal(""), z.coerce.number().finite()]);

const vendorSchema = z.object({
  name: z.string().trim().min(NMIN, `Tên cần ít nhất ${NMIN} ký tự`).max(NMAX, `Tên tối đa ${NMAX} ký tự`),
  category: z.enum(VENDOR_CATEGORIES.map((c) => c.value) as [string, ...string[]], "Chọn loại dịch vụ").refine((c) => ACTIVE_CATEGORIES.includes(c), "Hiện chỉ nhận studio chụp ảnh, quay phim, váy cưới và vest chú rể"),
  province: z.enum(PROVINCES.map((p) => p.value) as [string, ...string[]], "Chọn tỉnh / thành phố"),
  tagline: optional(VENDOR_LIMITS.tagline, `Câu giới thiệu tối đa ${VENDOR_LIMITS.tagline} ký tự`),
  description: optional(VENDOR_LIMITS.description, `Giới thiệu tối đa ${VENDOR_LIMITS.description.toLocaleString("vi-VN")} ký tự`),
  address: optional(200, "Địa chỉ tối đa 200 ký tự"),
  priceFrom: z.union([
    z.literal(""),
    z.coerce.number().int("Nhập số tiền, không có dấu chấm").min(0, "Giá không hợp lệ").max(2_000_000_000, "Giá không hợp lệ"),
  ]),
  phone: z.union([z.literal(""), z.string().trim().regex(/^[0-9 +().-]{8,20}$/, "Số điện thoại không hợp lệ")]),
  zalo: z.union([z.literal(""), z.string().trim().regex(/^[0-9 ]{9,15}$/, "Số Zalo không hợp lệ")]),
  websiteUrl: z.string().trim().max(300),
  facebookUrl: z.string().trim().max(300),
  googlePlaceId: z.union([z.literal(""), z.string().refine(isPlaceId, "Địa điểm Google không hợp lệ")]),
  lat: coord,
  lng: coord,
  imageIds: z.string().max(400),
});

export async function saveVendor(prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await saveVendorIn(prev, formData));
}

async function saveVendorIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const raw = formToObject(formData);
  const parsed = vendorSchema.safeParse({
    ...raw,
    priceFrom: (raw.priceFrom ?? "").replace(/[.,\s]/g, ""),
  });
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;

  const errors: Record<string, string[]> = {};
  const website = normalizeLink("website", d.websiteUrl);
  const facebook = normalizeLink("facebook", d.facebookUrl);
  if (website && typeof website === "object") errors.websiteUrl = [website.error];
  if (facebook && typeof facebook === "object") errors.facebookUrl = [facebook.error];
  const hasCoords = d.lat !== "" && d.lng !== "";
  if (hasCoords && !inVietnam(d.lat as number, d.lng as number)) errors.address = ["Vị trí trên bản đồ phải ở Việt Nam"];
  const imageIds = [...new Set(d.imageIds.split(",").map((s) => s.trim()).filter(Boolean))];
  if (imageIds.length > VENDOR_LIMITS.images) errors.imageIds = [both(`Tối đa ${VENDOR_LIMITS.images} ảnh`, `At most ${VENDOR_LIMITS.images} photos`)];
  if (Object.keys(errors).length) return invalid(errors, raw);

  const id = raw.id?.trim() || null;
  const existing = id
    ? await db.vendor.findUnique({ where: { id }, select: { id: true, slug: true, ownerId: true, images: { select: { id: true, key: true } } } })
    : null;
  if (id && (!existing || (existing.ownerId !== user.id && !isAdmin))) return { message: "Không tìm thấy trang dịch vụ." };

  if (!existing && !isAdmin) {
    const mine = await db.vendor.count({ where: { ownerId: user.id } });
    if (mine >= VENDOR_LIMITS.perOwner) return { ...invalid({}, raw), message: both(`Mỗi tài khoản đăng tối đa ${VENDOR_LIMITS.perOwner} trang dịch vụ.`, `Each account can post at most ${VENDOR_LIMITS.perOwner} listings.`) };
  }

  // Ảnh giữ lại phải thuộc trang này; ảnh mới phải do chính người này tải lên và chưa gắn trang nào
  const images = imageIds.length
    ? await db.vendorImage.findMany({
        where: { id: { in: imageIds }, OR: [...(existing ? [{ vendorId: existing.id }] : []), { ownerId: user.id, vendorId: null }] },
        select: { id: true },
      })
    : [];
  if (images.length !== imageIds.length) return invalid({ imageIds: ["Có ảnh không hợp lệ, hãy tải lại ảnh"] }, raw);

  // Gắn Studio (portfolio) của chủ trang cho danh mục chụp ảnh / quay phim
  const ownerId = existing ? existing.ownerId : user.id;
  const profile =
    raw.linkStudio === "on" && STUDIO_CATEGORIES.includes(d.category) && ownerId
      ? await db.creatorProfile.findUnique({ where: { userId: ownerId }, select: { id: true } })
      : null;

  const data = {
    name: d.name,
    category: d.category,
    province: d.province,
    tagline: d.tagline || null,
    description: d.description,
    address: d.address || null,
    priceFrom: d.priceFrom === "" ? null : d.priceFrom,
    phone: d.phone || null,
    zalo: d.zalo.replace(/\s/g, "") || null,
    websiteUrl: (website as string | null) ?? null,
    facebookUrl: (facebook as string | null) ?? null,
    googlePlaceId: d.googlePlaceId || null,
    lat: hasCoords ? (d.lat as number) : null,
    lng: hasCoords ? (d.lng as number) : null,
    profileId: profile?.id ?? null,
    status: isAdmin ? ("APPROVED" as const) : ("PENDING" as const),
    rejectReason: null,
  };

  const removed = existing?.images.filter((i) => !imageIds.includes(i.id)) ?? [];
  const slug = existing?.slug ?? `${slugify(d.name) || "dich-vu"}-${randomBytes(3).toString("hex")}`;
  await db.$transaction(async (tx) => {
    const v = existing
      ? await tx.vendor.update({ where: { id: existing.id }, data, select: { id: true } })
      : await tx.vendor.create({ data: { ...data, slug, ownerId: user.id }, select: { id: true } });
    if (removed.length) await tx.vendorImage.deleteMany({ where: { id: { in: removed.map((i) => i.id) } } });
    for (const [i, imgId] of imageIds.entries()) {
      await tx.vendorImage.update({ where: { id: imgId }, data: { vendorId: v.id, sortOrder: i } });
    }
  });
  await removeFiles(removed.map((i) => i.key));

  updateTag(VENDOR_TAG);
  updateTag(vendorTag(slug));
  redirect(`/dashboard/vendors?da-gui=${isAdmin ? "dang" : "cho-duyet"}`);
}

async function removeFiles(keys: string[]) {
  await Promise.all(keys.flatMap((k) => [deleteFile(k), deleteFile(k.replace(/-lg\.webp$/, "-sm.webp"))])).catch(() => {});
}

async function destroy(id: string) {
  const v = await db.vendor.delete({ where: { id }, select: { slug: true, images: { select: { key: true } } } });
  await removeFiles(v.images.map((i) => i.key));
  updateTag(VENDOR_TAG);
  updateTag(vendorTag(v.slug));
}

/** Chủ trang (hoặc admin) xóa trang dịch vụ cùng ảnh */
export async function deleteVendor(id: string) {
  const user = await requireUser();
  const v = await db.vendor.findUnique({ where: { id }, select: { ownerId: true } });
  if (!v || (v.ownerId !== user.id && user.role !== "ADMIN")) return;
  await destroy(id);
  refresh();
}

/** Form đăng ký: tìm địa điểm trên Google Maps để gắn sao đánh giá (giới hạn 20 lần / 10 phút mỗi người) */
export async function searchGooglePlaces(query: string, provinceCode: string): Promise<{ places: GooglePlace[] } | { error: string }> {
  return stateIn(await getSiteLang(), await searchGooglePlacesIn(query, provinceCode));
}

async function searchGooglePlacesIn(query: string, provinceCode: string): Promise<{ places: GooglePlace[] } | { error: string }> {
  const user = await requireUser();
  const q = String(query ?? "").trim().slice(0, 120);
  if (q.length < 3) return { error: "Nhập tên cửa hàng (ít nhất 3 ký tự)" };
  if (!(await mapsKey())) return { error: "Tìm trên Google Maps chưa được bật" };
  if (!hit(`places:${user.id}`, 20, 10 * 60_000)) return { error: "Bạn tìm nhanh quá, thử lại sau ít phút" };
  const p = province(String(provinceCode ?? ""));
  try {
    return { places: await findPlacesForForm(p ? `${q} ${p.name}` : q, p) };
  } catch (err) {
    console.error("searchGooglePlaces:", err);
    return { error: "Không tìm được trên Google Maps lúc này, thử lại sau" };
  }
}

// ============ Admin ============

export async function moderateVendor(id: string, action: "approve" | "reject" | "hide" | "unhide", reason?: string) {
  const actor = await requirePermission("vendor:moderate");
  const note = String(reason ?? "").trim().slice(0, 300) || null;
  const data =
    action === "approve"
      ? { status: "APPROVED" as const, rejectReason: null, hiddenAt: null }
      : action === "reject"
        ? { status: "REJECTED" as const, rejectReason: note ?? "Thông tin chưa phù hợp" }
        : action === "hide"
          ? { hiddenAt: new Date(), rejectReason: note }
          : { hiddenAt: null };
  const v = await db.vendor.update({ where: { id }, data, select: { slug: true } });
  await logAdminAction({ actorId: actor.id, action: `VENDOR_${action.toUpperCase()}`, targetType: "VENDOR", targetId: id, note });
  updateTag(VENDOR_TAG);
  updateTag(vendorTag(v.slug));
  refresh();
}

export async function adminDeleteVendor(id: string) {
  const actor = await requirePermission("vendor:moderate");
  await destroy(id);
  await logAdminAction({ actorId: actor.id, action: "VENDOR_DELETE", targetType: "VENDOR", targetId: id });
  refresh();
}
