import "server-only";
import { randomBytes } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { LIMITS, type LetterText } from "@/cards/catalog";
import { db } from "./db";
import { siteUrl } from "./site";

/** Thiệp thư tay đã lưu (bảng LetterCard). Mẫu và lời thư nằm trong src/cards. */

export const letterTag = (slug: string) => `letter:${slug}`;
export const letterUrl = (slug: string) => `${siteUrl()}/letter/${slug}`;
/** 16 ký tự ngẫu nhiên: thư riêng tư, không ghép tên vào link để khỏi đoán được */
export const newLetterSlug = () => randomBytes(12).toString("base64url");
export const MAX_LETTERS = 300;

export const LETTER_TEXT = { toName: true, title: true, body: true, closing: true, fromName: true } as const;

/** Lá thư người nhận mở. Tài khoản người viết bị khóa thì thư cũng ẩn. Sửa / xóa thư phải gọi updateTag(letterTag(slug)). */
export async function getPublicLetter(slug: string) {
  "use cache";
  cacheTag(letterTag(slug));
  cacheLife("hours");
  return db.letterCard.findFirst({ where: { slug, user: { blockedAt: null } }, select: { templateId: true, ...LETTER_TEXT } });
}

/** Làm sạch chữ người dùng nhập; thiếu ô bắt buộc thì trả tên ô đó */
export function cleanLetter(raw: Partial<Record<keyof LetterText, unknown>>): { text: LetterText } | { missing: keyof LetterText } | { tooLong: keyof LetterText } {
  const text = {} as LetterText;
  for (const key of Object.keys(LIMITS) as (keyof LetterText)[]) {
    const v = typeof raw[key] === "string" ? raw[key].replace(/\r\n?/g, "\n").trim() : "";
    // Nội dung giữ xuống dòng (tối đa một dòng trống), các ô khác nằm trên một dòng
    text[key] = key === "body" ? v.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n") : v.replace(/\s+/g, " ");
    if (text[key].length > LIMITS[key]) return { tooLong: key };
  }
  // Lời kết được để trống
  const missing = (["toName", "title", "body", "fromName"] as const).find((k) => !text[k]);
  return missing ? { missing } : { text };
}
