"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { getCardTemplate, type LetterText } from "@/cards/catalog";
import { getCurrentUser, requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { MAX_LETTERS, cleanLetter, cleanMusic, letterTag, letterUrl, newLetterSlug } from "@/lib/letter-cards";
import { newLetterOrderCode } from "@/lib/letter-orders";
import { orderCutoff, paymentAccount } from "@/lib/payments";
import { hasPermission } from "@/lib/permissions";
import { currentLetterPrice } from "@/lib/plan-prices";
import { hit } from "@/lib/rate-limit";
import { tr } from "@/lib/site-lang-server";

/** Thiệp thư tay. Mỗi hàm tự kiểm tra đăng nhập và chỉ đụng đến thư của chính người đó (where có userId). */

const FIELD: Record<keyof LetterText, [string, string]> = {
  toName: ["tên người nhận", "who it is for"],
  title: ["tiêu đề", "a title"],
  body: ["nội dung thư", "your letter"],
  closing: ["lời kết", "a closing"],
  fromName: ["tên người viết", "your name"],
};

/** url null: thư đã lưu nhưng chưa trả tiền nên chưa có link gửi */
export type SaveLetterResult = { id: string; url: string | null } | { error: string } | { login: true };

export async function saveLetter(input: LetterText & { id?: string; templateId: string; music: string | null }): Promise<SaveLetterResult> {
  const user = await getCurrentUser();
  // Chưa đăng nhập: trình soạn giữ bản nháp rồi mới chuyển sang trang đăng ký
  if (!user) return { login: true };
  if (typeof input?.templateId !== "string" || !getCardTemplate(input.templateId)) return { error: await tr("Mẫu thiệp không tồn tại.", "This card design does not exist.") };

  const r = cleanLetter(input);
  if ("missing" in r) return { error: await tr(`Vui lòng nhập ${FIELD[r.missing][0]}.`, `Please enter ${FIELD[r.missing][1]}.`) };
  if ("tooLong" in r) return { error: await tr("Có ô quá dài, bạn rút ngắn lại nhé.", "One of the fields is too long, please shorten it.") };
  if (!hit(`letter:${user.id}`, 60, 60 * 60_000)) return { error: await tr("Bạn lưu hơi nhanh, chờ ít phút rồi thử lại.", "Too many saves, please wait a few minutes.") };

  const data = { templateId: input.templateId, music: await cleanMusic(input.music), ...r.text };
  if (input.id) {
    const found = await db.letterCard.findFirst({ where: { id: String(input.id), userId: user.id }, select: { id: true, slug: true, paidAt: true } });
    if (!found) return { error: await tr("Không tìm thấy lá thư này.", "This letter no longer exists.") };
    await db.letterCard.update({ where: { id: found.id }, data });
    updateTag(letterTag(found.slug));
    return { id: found.id, url: found.paidAt ? letterUrl(found.slug) : null };
  }
  if ((await db.letterCard.count({ where: { userId: user.id } })) >= MAX_LETTERS) {
    return { error: await tr(`Bạn đã có ${MAX_LETTERS} lá thư. Xóa bớt thư cũ để viết thêm.`, `You already have ${MAX_LETTERS} letters. Delete some to write more.`) };
  }
  // Admin không phải trả tiền (như nâng gói thiệp); giá 0đ thì ai cũng có link ngay
  const free = hasPermission(user, "wedding:grant_free") || (await currentLetterPrice()) === 0;
  const card = await db.letterCard.create({ data: { ...data, slug: newLetterSlug(), userId: user.id, ...(free && { paidAt: new Date() }) }, select: { id: true, slug: true } });
  return { id: card.id, url: free ? letterUrl(card.slug) : null };
}

/**
 * Mở link gửi của một lá thư: tạo đơn chờ (hoặc dùng lại đơn cùng giá còn hạn) rồi sang màn hình mã QR.
 * Số tiền tính ở server. Giá 0đ hoặc admin thì mở luôn, không tạo đơn.
 */
export async function startLetterPayment(id: string) {
  const user = await requireUser();
  const card = await db.letterCard.findFirst({ where: { id: String(id), userId: user.id }, select: { id: true, slug: true, paidAt: true } });
  if (!card) redirect("/dashboard/cards");
  const page = `/dashboard/cards/${card.id}/pay`;
  if (card.paidAt) redirect(page);
  const amount = await currentLetterPrice();
  if (amount === 0 || hasPermission(user, "wedding:grant_free")) {
    await db.letterCard.update({ where: { id: card.id }, data: { paidAt: new Date() } });
    updateTag(letterTag(card.slug));
    redirect(page);
  }
  if (!(await paymentAccount())) redirect(page);

  const existing = await db.letterOrder.findFirst({
    where: { letterId: card.id, amount, status: "PENDING", createdAt: { gt: orderCutoff() } },
    orderBy: { createdAt: "desc" },
    select: { code: true },
  });
  let code = existing?.code;
  // Mã trùng (rất hiếm) thì thử mã khác
  for (let i = 0; !code && i < 5; i++) {
    try {
      code = (await db.letterOrder.create({ data: { code: newLetterOrderCode(), userId: user.id, letterId: card.id, amount }, select: { code: true } })).code;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  if (!code) throw new Error("Không tạo được mã đơn");
  redirect(`${page}?don=${code}`);
}

export async function deleteLetter(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (typeof id !== "string") return { ok: false };
  const found = await db.letterCard.findFirst({ where: { id, userId: user.id }, select: { id: true, slug: true } });
  if (!found) return { ok: false };
  await db.letterCard.delete({ where: { id: found.id } });
  updateTag(letterTag(found.slug));
  refresh();
  return { ok: true };
}
