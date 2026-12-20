"use server";

import { getSiteLang } from "@/lib/site-lang-server";
import { guestGuard } from "@/lib/guest-guard";
import { stateIn } from "@/lib/site-messages";
import { z } from "zod";
import { refresh, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { getMyWedding, requireUser } from "@/lib/dal";
import { weddingTag } from "@/lib/public-data";
import { deleteFile } from "@/lib/storage";
import { formToObject, invalid, songRequestSchema, trackSchema, type FormState } from "@/lib/validation";
import { GUEST_MSG, formLang, guestErrors } from "@/templates/i18n";

/* ---------------- Khách: yêu cầu bài hát ---------------- */

/** Chặn spam: mỗi thiệp nhận tối đa chừng này yêu cầu */
const MAX_REQUESTS = 1000;

export async function submitSongRequest(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const lang = formLang(formData);
  const en = lang === "en";
  const guard = await guestGuard("song", slug, formData);
  if (guard === "bot") return { ok: true, message: en ? "Song request sent!" : "Đã gửi yêu cầu bài hát!" };
  if (guard === "limited") return { message: GUEST_MSG[lang].tooMany, values: raw };
  const parsed = songRequestSchema.safeParse(raw);
  if (!parsed.success) return invalid(guestErrors(z.flattenError(parsed.error).fieldErrors, lang), raw);

  const wedding = await db.wedding.findFirst({
    where: { slug, hiddenAt: null },
    select: { id: true, songRequests: true, _count: { select: { songRequestList: true } } },
  });
  if (!wedding) return { message: GUEST_MSG[lang].notFound };
  if (!wedding.songRequests) return { message: en ? "The couple is no longer taking song requests." : "Cô dâu chú rể đã tắt nhận yêu cầu bài hát." };
  if (wedding._count.songRequestList >= MAX_REQUESTS) return { message: en ? "The request list is full, thank you!" : "Danh sách yêu cầu đã đầy, cảm ơn bạn!" };

  await db.songRequest.create({ data: { ...parsed.data, weddingId: wedding.id } });
  // Giữ lại tên để khách gửi tiếp bài khác không phải gõ lại
  return { ok: true, message: en ? "Song request sent!" : "Đã gửi yêu cầu bài hát!", values: { name: parsed.data.name } };
}

/* ---------------- Chủ thiệp: quản lý yêu cầu ---------------- */

async function myRequest(weddingId: string, requestId: string) {
  const wedding = await getMyWedding(weddingId);
  return db.songRequest.findFirst({ where: { id: requestId, weddingId: wedding.id } });
}

/** Đánh dấu đã phát / chưa phát */
export async function toggleSongPlayed(weddingId: string, requestId: string) {
  const req = await myRequest(weddingId, requestId);
  if (!req) return;
  await db.songRequest.update({ where: { id: req.id }, data: { played: !req.played } });
  refresh();
}

export async function deleteSongRequest(weddingId: string, requestId: string) {
  const req = await myRequest(weddingId, requestId);
  if (!req) return;
  await db.songRequest.delete({ where: { id: req.id } });
  refresh();
}

/* ---------------- Chủ thiệp: nhạc tự tải lên ---------------- */

async function myTrack(weddingId: string | null, trackId: string) {
  const user = await requireUser();
  if (weddingId) {
    const wedding = await getMyWedding(weddingId);
    const track = await db.track.findFirst({
      where: { id: trackId, OR: [{ weddingId: wedding.id }, { ownerId: user.id }] },
    });
    return track ? { wedding, track } : null;
  }
  const track = await db.track.findFirst({ where: { id: trackId, ownerId: user.id } });
  return track ? { wedding: null, track } : null;
}

/** Đổi tên bài / ca sĩ của bài tự tải lên */
export async function renameOwnTrack(weddingId: string | null, trackId: string, title: string, artist: string) {
  return stateIn(await getSiteLang(), await renameOwnTrackIn(weddingId, trackId, title, artist));
}

async function renameOwnTrackIn(weddingId: string | null, trackId: string, title: string, artist: string) {
  const found = await myTrack(weddingId, trackId);
  if (!found) return { error: "Không tìm thấy bài" };
  const parsed = trackSchema.safeParse({ title, artist });
  if (!parsed.success) return { error: z.flattenError(parsed.error).fieldErrors.title?.[0] ?? "Tên bài không hợp lệ" };
  await db.track.update({ where: { id: trackId }, data: { title: parsed.data.title, artist: parsed.data.artist } });
  if (found.wedding) updateTag(weddingTag(found.wedding.slug));
  return { ok: true };
}

/** Xóa hẳn bài tự tải lên (cả file); bài cũng rời khỏi danh sách phát */
export async function deleteOwnTrack(weddingId: string | null, trackId: string) {
  const found = await myTrack(weddingId, trackId);
  if (!found) return;
  await db.track.delete({ where: { id: trackId } });
  if (found.track.storageKey) await deleteFile(found.track.storageKey);
  if (found.wedding) updateTag(weddingTag(found.wedding.slug));
}
