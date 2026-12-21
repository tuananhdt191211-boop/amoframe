"use server";

import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { tr } from "@/lib/site-lang-server";
import { cleanAmount, isSide } from "@/lib/budget";
import { GIFT_GROUP_MAX, GIFT_ITEM_MAX, GIFT_NAME_MAX, GIFT_NOTE_MAX, GIFT_SELECT, MAX_GIFTS, cleanGoldChi, isGiftMethod, toGift, type GiftData } from "@/lib/gifts";

/**
 * Sổ tiền mừng cưới (tab Tiền mừng của /dashboard/budget). Server action là endpoint công khai: mỗi hàm tự kiểm tra đăng nhập
 * và chỉ đụng đến dòng của chính người đó (where có userId).
 */

export type GiftInput = Omit<GiftData, "id" | "createdAt"> & { id?: string };

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Thêm mới (không có id) hoặc sửa một dòng */
export async function saveGift(input: GiftInput): Promise<{ gift?: GiftData; error?: string }> {
  const user = await requireUser();
  const name = text(input?.name, GIFT_NAME_MAX);
  if (!name) return { error: await tr("Vui lòng nhập tên người mừng.", "Please enter who gave it.") };
  const method = isGiftMethod(input.method) ? input.method : "cash";
  const data = {
    name,
    amount: cleanAmount(input.amount),
    side: isSide(input.side) ? input.side : "both",
    group: text(input.group, GIFT_GROUP_MAX) || null,
    method,
    // Số chỉ chỉ có nghĩa với vàng; tên món với vàng / quà
    goldChi: method === "gold" ? cleanGoldChi(input.goldChi) : null,
    item: method === "gold" || method === "gift" ? text(input.item, GIFT_ITEM_MAX) || null : null,
    note: text(input.note, GIFT_NOTE_MAX) || null,
    returned: input.returned === true,
  };

  if (input.id) {
    const found = await db.giftEntry.findFirst({ where: { id: input.id, userId: user.id }, select: { id: true } });
    if (!found) return { error: await tr("Không tìm thấy dòng này.", "This entry no longer exists.") };
    return { gift: toGift(await db.giftEntry.update({ where: { id: found.id }, data, select: GIFT_SELECT })) };
  }
  const count = await db.giftEntry.count({ where: { userId: user.id } });
  if (count >= MAX_GIFTS) return { error: await tr(`Sổ đã đủ ${MAX_GIFTS} dòng.`, `The book is full (${MAX_GIFTS} entries).`) };
  return { gift: toGift(await db.giftEntry.create({ data: { ...data, userId: user.id }, select: GIFT_SELECT })) };
}

export async function deleteGift(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (typeof id !== "string") return { ok: false };
  const r = await db.giftEntry.deleteMany({ where: { id, userId: user.id } });
  return { ok: r.count > 0 };
}

/** Bấm "Đã đi lại": đánh dấu đã trả lễ nhà này */
export async function setGiftReturned(id: string, returned: boolean): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (typeof id !== "string") return { ok: false };
  const r = await db.giftEntry.updateMany({ where: { id, userId: user.id }, data: { returned: returned === true } });
  return { ok: r.count > 0 };
}
