import "server-only";
import { db } from "./db";
import { both } from "./site-messages";
import { isClientSource, phoneKey } from "./studio-finance-rules";
import { invalid, type FormState } from "./validation";

/** Hồ sơ khách của Studio: dùng chung cho server action trên web và API của app Amoframe Studio. Nơi gọi đã kiểm tra quyền */

const line = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

/** Thêm / sửa một khách; `raw` là các ô của form dạng chữ */
export async function saveClientFor(profile: { id: string }, raw: Record<string, string>): Promise<{ state: FormState } | { savedId: string; created: boolean }> {
  const name = line(raw.name, 120);
  const phone = line(raw.phone, 30);
  const email = line(raw.email, 160);
  const errors: Record<string, string[]> = {};
  if (name.length < 2) errors.name = ["Nhập tên khách"];
  if (phone && !/^[0-9 +().-]{8,20}$/.test(phone)) errors.phone = ["Số điện thoại không hợp lệ"];
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = ["Email không hợp lệ"];
  if (Object.keys(errors).length) return { state: invalid(errors, raw) };
  const data = {
    name,
    phone: phone || null,
    phoneKey: phoneKey(phone),
    email: email || null,
    address: line(raw.address, 300) || null,
    source: isClientSource(raw.source) ? raw.source : null,
    note: text(raw.note, 3000) || null,
  };
  const id = raw.id?.trim();
  // Một số điện thoại là một khách: trùng số thì báo để thợ gộp thay vì tạo hai hồ sơ
  if (data.phoneKey) {
    const same = await db.studioClient.findFirst({ where: { profileId: profile.id, phoneKey: data.phoneKey, ...(id && { id: { not: id } }) }, select: { name: true } });
    if (same) return { state: invalid({ phone: [both(`Số này đã có ở khách “${same.name}”. Mở hồ sơ đó hoặc gộp hai khách.`, `This number already belongs to “${same.name}”. Open that record or merge the two.`)] }, raw) };
  }
  if (id) {
    const r = await db.studioClient.updateMany({ where: { id, profileId: profile.id }, data });
    if (!r.count) return { state: { message: "Không tìm thấy khách này" } };
    return { savedId: id, created: false };
  }
  const created = await db.studioClient.create({ data: { ...data, profileId: profile.id }, select: { id: true } });
  return { savedId: created.id, created: true };
}

/**
 * Xóa khách chưa có lịch / hợp đồng (album, đánh giá, khoản tiền vẫn giữ, chỉ bỏ gắn khách). Trả false nếu không xóa được.
 * Khách đã có lịch / hợp đồng thì không xóa: trang Khách hàng sẽ gom lại từ chính các lịch đó; trùng người thì gộp.
 */
export async function deleteClientFor(profile: { id: string }, id: string) {
  const r = await db.studioClient.deleteMany({ where: { id, profileId: profile.id, bookings: { none: {} }, contracts: { none: {} } } });
  return r.count > 0;
}
