"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logAdminAction, requirePermission, requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { hit } from "@/lib/rate-limit";
import { normalizeLink } from "@/lib/studio-links";
import { formToObject, invalid, type FormState } from "@/lib/validation";
import { CLAIM_KEY_RE, CLAIM_LIMITS, CLAIM_ROLES, VENDOR_LIMITS, VENDOR_TAG, vendorTag } from "@/lib/vendors";
import { getSiteLang } from "@/lib/site-lang-server";
import { both, stateIn } from "@/lib/site-messages";

/**
 * Nhận quản lý ("xác nhận chính chủ") một trang Studio cưới nhập sẵn (Vendor.isClaimed = false, chưa có chủ).
 * Người dùng gửi VendorClaim kèm liên hệ đối chiếu, link chính thức và ảnh chứng minh; admin duyệt ở /admin/dich-vu.
 * Duyệt = gán ownerId, bật isClaimed và từ chối các yêu cầu khác cho cùng trang, trong một transaction có điều kiện
 * (hai admin bấm cùng lúc không thể giao một trang cho hai người).
 */

const claimSchema = z.object({
  contactName: z.string().trim().min(2, "Nhập họ tên").max(80, "Họ tên tối đa 80 ký tự"),
  roleInBusiness: z.enum(CLAIM_ROLES.map((r) => r.value) as [string, ...string[]], "Chọn vai trò của bạn"),
  contactPhone: z.string().trim().regex(/^[0-9 +().-]{9,20}$/, "Số điện thoại / Zalo không hợp lệ"),
  officialUrl: z.string().trim().max(300, "Link tối đa 300 ký tự"),
  proofNote: z.string().trim().max(CLAIM_LIMITS.note, `Ghi chú tối đa ${CLAIM_LIMITS.note} ký tự`),
  proofKeys: z.string().max(1000),
});

/** Vendor còn nhận được yêu cầu: đã duyệt hiển thị, chưa bị ẩn, chưa có chủ */
async function claimable(slug: string) {
  return db.vendor.findFirst({
    where: { slug, isClaimed: false, ownerId: null, status: "APPROVED", hiddenAt: null },
    select: { id: true, slug: true, name: true },
  });
}

export async function submitVendorClaim(slug: string, prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await submitVendorClaimIn(slug, prev, formData));
}

async function submitVendorClaimIn(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const vendor = await claimable(String(slug ?? ""));
  if (!vendor) redirect(`/dich-vu-cuoi/${encodeURIComponent(String(slug ?? ""))}`);

  const raw = formToObject(formData);
  const parsed = claimSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;

  const errors: Record<string, string[]> = {};
  const url = normalizeLink("website", d.officialUrl);
  if (url && typeof url === "object") errors.officialUrl = [url.error];
  const prefix = `claim/${user.id.toLowerCase()}/`;
  const keys = [...new Set(d.proofKeys.split(",").map((k) => k.trim()).filter(Boolean))];
  if (keys.length > CLAIM_LIMITS.images) errors.proofKeys = [both(`Tối đa ${CLAIM_LIMITS.images} ảnh`, `At most ${CLAIM_LIMITS.images} photos`)];
  // Chỉ nhận ảnh do chính người gửi vừa tải lên
  else if (keys.some((k) => !CLAIM_KEY_RE.test(k) || !k.startsWith(prefix))) errors.proofKeys = ["Có ảnh không hợp lệ, hãy tải lại ảnh"];
  if (!url && !keys.length) errors.officialUrl = ["Cần link Fanpage / website chính thức hoặc ít nhất một ảnh chứng minh"];
  if (Object.keys(errors).length) return invalid(errors, raw);

  const [owned, pendingMine, pendingHere] = await Promise.all([
    db.vendor.count({ where: { ownerId: user.id } }),
    db.vendorClaim.count({ where: { userId: user.id, status: "PENDING" } }),
    db.vendorClaim.findFirst({ where: { userId: user.id, vendorId: vendor.id, status: "PENDING" }, select: { id: true } }),
  ]);
  if (pendingHere) return { message: "Bạn đã gửi yêu cầu cho trang này, đang chờ duyệt." };
  if (owned + pendingMine >= VENDOR_LIMITS.perOwner) {
    return { ...invalid({}, raw), message: both(
        `Mỗi tài khoản quản lý tối đa ${VENDOR_LIMITS.perOwner} trang (tính cả yêu cầu đang chờ duyệt).`,
        `Each account can manage at most ${VENDOR_LIMITS.perOwner} listings (pending claims included).`,
      ),
    };
  }
  if (!hit(`claim:${user.id}`, 5, 24 * 60 * 60_000)) return { ...invalid({}, raw), message: "Bạn gửi nhiều yêu cầu quá, thử lại vào ngày mai." };

  await db.vendorClaim.create({
    data: {
      vendorId: vendor.id,
      userId: user.id,
      contactName: d.contactName,
      roleInBusiness: d.roleInBusiness,
      contactPhone: d.contactPhone,
      officialUrl: (url as string | null) ?? null,
      proofNote: d.proofNote || null,
      proofKeys: keys,
    },
  });
  refresh();
  return { ok: true, message: "Đã gửi yêu cầu. Chúng tôi sẽ đối chiếu và phản hồi trong 1–2 ngày làm việc." };
}

/** Người gửi rút lại yêu cầu đang chờ */
export async function cancelVendorClaim(id: string) {
  const user = await requireUser();
  await db.vendorClaim.deleteMany({ where: { id: String(id ?? ""), userId: user.id, status: "PENDING" } });
  refresh();
}

// ============ Admin ============

export async function approveVendorClaim(id: string): Promise<{ ok: boolean; message?: string }> {
  const admin = await requirePermission("vendor:moderate");
  const claim = await db.vendorClaim.findUnique({ where: { id: String(id ?? "") }, select: { id: true, status: true, vendorId: true, userId: true } });
  if (!claim || claim.status !== "PENDING") return { ok: false, message: "Yêu cầu không còn chờ duyệt." };

  const slug = await db.$transaction(async (tx) => {
    // Có điều kiện: chỉ giao trang chưa có chủ
    const taken = await tx.vendor.updateMany({
      where: { id: claim.vendorId, isClaimed: false, ownerId: null },
      data: { ownerId: claim.userId, isClaimed: true },
    });
    if (!taken.count) return null;
    const now = new Date();
    await tx.vendorClaim.update({ where: { id: claim.id }, data: { status: "APPROVED", reviewedById: admin.id, reviewedAt: now } });
    await tx.vendorClaim.updateMany({
      where: { vendorId: claim.vendorId, status: "PENDING", id: { not: claim.id } },
      data: { status: "REJECTED", rejectReason: "Trang đã được giao cho người khác sau khi đối chiếu", reviewedById: admin.id, reviewedAt: now },
    });
    // Ảnh nhập sẵn chuyển cho chủ mới để họ sửa / xóa như ảnh tự tải
    await tx.vendorImage.updateMany({ where: { vendorId: claim.vendorId }, data: { ownerId: claim.userId } });
    return (await tx.vendor.findUnique({ where: { id: claim.vendorId }, select: { slug: true } }))?.slug ?? null;
  });
  if (!slug) return { ok: false, message: "Trang này đã có chủ." };
  await logAdminAction({ actorId: admin.id, action: "CLAIM_APPROVE", targetType: "CLAIM", targetId: claim.id, metadata: { vendorId: claim.vendorId, userId: claim.userId } });
  updateTag(VENDOR_TAG);
  updateTag(vendorTag(slug));
  refresh();
  return { ok: true };
}

export async function rejectVendorClaim(id: string, reason?: string) {
  const admin = await requirePermission("vendor:moderate");
  const note = String(reason ?? "").trim().slice(0, 300) || "Chưa đủ thông tin để xác nhận";
  const { count } = await db.vendorClaim.updateMany({
    where: { id: String(id ?? ""), status: "PENDING" },
    data: { status: "REJECTED", rejectReason: note, reviewedById: admin.id, reviewedAt: new Date() },
  });
  if (count) await logAdminAction({ actorId: admin.id, action: "CLAIM_REJECT", targetType: "CLAIM", targetId: String(id), note });
  refresh();
}
