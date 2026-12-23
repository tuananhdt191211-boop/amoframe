"use server";

import { refresh, updateTag } from "next/cache";
import { getCardTemplate, type LetterText } from "@/cards/catalog";
import { getCurrentUser, requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { MAX_LETTERS, cleanLetter, letterTag, letterUrl, newLetterSlug } from "@/lib/letter-cards";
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

export type SaveLetterResult = { id: string; url: string } | { error: string } | { login: true };

export async function saveLetter(input: LetterText & { id?: string; templateId: string }): Promise<SaveLetterResult> {
  const user = await getCurrentUser();
  // Chưa đăng nhập: trình soạn giữ bản nháp rồi mới chuyển sang trang đăng ký
  if (!user) return { login: true };
  if (typeof input?.templateId !== "string" || !getCardTemplate(input.templateId)) return { error: await tr("Mẫu thiệp không tồn tại.", "This card design does not exist.") };

  const r = cleanLetter(input);
  if ("missing" in r) return { error: await tr(`Vui lòng nhập ${FIELD[r.missing][0]}.`, `Please enter ${FIELD[r.missing][1]}.`) };
  if ("tooLong" in r) return { error: await tr("Có ô quá dài, bạn rút ngắn lại nhé.", "One of the fields is too long, please shorten it.") };
  if (!hit(`letter:${user.id}`, 60, 60 * 60_000)) return { error: await tr("Bạn lưu hơi nhanh, chờ ít phút rồi thử lại.", "Too many saves, please wait a few minutes.") };

  const data = { templateId: input.templateId, ...r.text };
  if (input.id) {
    const found = await db.letterCard.findFirst({ where: { id: String(input.id), userId: user.id }, select: { id: true, slug: true } });
    if (!found) return { error: await tr("Không tìm thấy lá thư này.", "This letter no longer exists.") };
    await db.letterCard.update({ where: { id: found.id }, data });
    updateTag(letterTag(found.slug));
    return { id: found.id, url: letterUrl(found.slug) };
  }
  if ((await db.letterCard.count({ where: { userId: user.id } })) >= MAX_LETTERS) {
    return { error: await tr(`Bạn đã có ${MAX_LETTERS} lá thư. Xóa bớt thư cũ để viết thêm.`, `You already have ${MAX_LETTERS} letters. Delete some to write more.`) };
  }
  const card = await db.letterCard.create({ data: { ...data, slug: newLetterSlug(), userId: user.id }, select: { id: true, slug: true } });
  return { id: card.id, url: letterUrl(card.slug) };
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
