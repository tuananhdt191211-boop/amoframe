import "server-only";
import { randomBytes } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { CARD_TEMPLATES, LIMITS, getCardTemplate, type LetterText } from "@/cards/catalog";
import { isTune, tuneFor, tuneSrc, type MusicChoice } from "@/cards/music";
import { db } from "./db";
import { TRACK_SRC_SELECT, trackSrc } from "./music";
import { siteUrl } from "./site";

/** Thiệp thư tay đã lưu (bảng LetterCard). Mẫu và lời thư nằm trong src/cards. */

export const letterTag = (slug: string) => `letter:${slug}`;
export const letterUrl = (slug: string) => `${siteUrl()}/letter/${slug}`;
/** 16 ký tự ngẫu nhiên: thư riêng tư, không ghép tên vào link để khỏi đoán được */
export const newLetterSlug = () => randomBytes(12).toString("base64url");
export const MAX_LETTERS = 300;

export const LETTER_TEXT = { toName: true, title: true, body: true, closing: true, fromName: true } as const;

/** Bài trong kho nhạc bị sửa / xóa: updateTag(letterTrackTag(id)) để thư đang dùng bài đó đổi theo */
export const letterTrackTag = (trackId: string) => `letter-track:${trackId}`;
const LIBRARY = { weddingId: null, ownerId: null } as const;

/** Kiểm tra lựa chọn nhạc gửi từ trình soạn; bài lạ hoặc đã bị xóa thì về bài theo mẫu */
export async function cleanMusic(raw: unknown): Promise<MusicChoice> {
  if (typeof raw !== "string" || raw.length > 60) return null;
  if (raw === "off" || (raw.startsWith("t:") && isTune(raw.slice(2)))) return raw;
  if (!raw.startsWith("k:")) return null;
  return (await db.track.findFirst({ where: { id: raw.slice(2), ...LIBRARY }, select: { id: true } })) ? raw : null;
}

/** Tên bài từ kho đang chọn, cho trình soạn hiện lại; các lựa chọn khác trả null */
export async function libraryTrack(choice: MusicChoice) {
  if (!choice?.startsWith("k:")) return null;
  const t = await db.track.findFirst({ where: { id: choice.slice(2), ...LIBRARY }, select: { id: true, title: true, artist: true, ...TRACK_SRC_SELECT } });
  return t && { id: t.id, title: t.title, artist: t.artist, src: trackSrc(t) };
}

/**
 * Lá thư người nhận mở: chỉ thư đã trả tiền (paidAt). Tài khoản người viết bị khóa thì thư cũng ẩn.
 * Sửa / xóa thư, ghi nhận tiền phải gọi updateTag(letterTag(slug)).
 */
export async function getPublicLetter(slug: string) {
  "use cache";
  cacheTag(letterTag(slug));
  cacheLife("hours");
  const card = await db.letterCard.findFirst({ where: { slug, paidAt: { not: null }, user: { blockedAt: null } }, select: { templateId: true, music: true, ...LETTER_TEXT } });
  if (!card) return null;
  const { templateId, music, ...text } = card;
  const template = getCardTemplate(templateId) ?? CARD_TEMPLATES[0];
  if (music?.startsWith("k:")) cacheTag(letterTrackTag(music.slice(2)));
  const tune = tuneFor(music, template);
  return { templateId: template.id, text, music: (await libraryTrack(music))?.src ?? (tune && tuneSrc(tune)) };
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
