"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/lib/db";
import { FILM_LIMITS, FILM_TOKEN_RE, cleanSpan, filmSpan, filmTag } from "@/lib/film-rules";
import { finishFilmUpload, myFilmStudio, ownedVersion, purgeVersionFile, removeFilm, removeVersion, startFilmUpload, type StartFilmInput } from "@/lib/film-server";
import { notify } from "@/lib/push";
import { clientIp, hit } from "@/lib/rate-limit";
import { getSiteLang } from "@/lib/site-lang-server";
import { both, msgIn } from "@/lib/site-messages";
import { getOrCreateVisitorId, readVisitorId } from "@/lib/studio-access";
import { VideoUploadError } from "@/lib/video-server";

/**
 * Duyệt phim (src/lib/film-rules.ts). Phía thợ: mọi hàm chỉ đụng tới phim của Studio mình.
 * Phía khách: khóa trong link là đủ, chỉ ghi chú vào bản mới nhất khi phim chưa duyệt, chỉ sửa góp ý của chính trình duyệt mình.
 */

export type FilmResult = { ok: true } | { ok: false; error: string };
const fail = async (message: string): Promise<FilmResult> => ({ ok: false, error: msgIn(await getSiteLang(), message) });
const oneLine = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const newToken = () => randomBytes(18).toString("base64url");

// ============ Phía thợ ============

export async function createFilm(_prev: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  const lang = await getSiteLang();
  const studio = await myFilmStudio();
  if (!studio) return { error: msgIn(lang, "Không tìm thấy Studio") };
  const title = oneLine(formData.get("title"), FILM_LIMITS.title);
  if (!title) return { error: msgIn(lang, "Nhập tên phim") };
  if ((await db.studioFilm.count({ where: { profileId: studio.id } })) >= FILM_LIMITS.films) return { error: msgIn(lang, both(`Tối đa ${FILM_LIMITS.films} phim, xóa bớt phim cũ`, `At most ${FILM_LIMITS.films} films, delete old ones`)) };
  const film = await db.studioFilm.create({ data: { profileId: studio.id, title, token: newToken() }, select: { id: true } });
  redirect(`/dashboard/studio/films/${film.id}`);
}

async function myFilm(filmId: string) {
  const studio = await myFilmStudio();
  return studio && db.studioFilm.findFirst({ where: { id: String(filmId), profileId: studio.id }, select: { id: true, profileId: true } });
}

export async function renameFilm(filmId: string, title: string): Promise<FilmResult> {
  const film = await myFilm(filmId);
  const clean = oneLine(title, FILM_LIMITS.title);
  if (!film || !clean) return fail("Nhập tên phim");
  await db.studioFilm.update({ where: { id: film.id }, data: { title: clean } });
  refresh();
  return { ok: true };
}

/** Link mới, link cũ ngừng chạy ngay */
export async function resetFilmLink(filmId: string) {
  const film = await myFilm(filmId);
  if (!film) return;
  await db.studioFilm.update({ where: { id: film.id }, data: { token: newToken() } });
  refresh();
}

/** Khách duyệt nhầm hoặc muốn sửa thêm: cho ghi chú lại */
export async function reopenFilm(filmId: string) {
  const film = await myFilm(filmId);
  if (!film) return;
  await db.studioFilm.update({ where: { id: film.id }, data: { approvedAt: null, approvedName: null } });
  refresh();
}

export async function deleteFilm(filmId: string) {
  const film = await myFilm(filmId);
  if (film) await removeFilm(film);
  redirect("/dashboard/studio/films");
}

const uploadError = async (e: unknown) => {
  if (!(e instanceof VideoUploadError)) console.error("film upload:", e);
  return { ok: false as const, error: msgIn(await getSiteLang(), e instanceof VideoUploadError ? e.message : "Chưa tải được video, thử lại sau") };
};

export async function startFilmVersion(input: StartFilmInput) {
  try {
    return { ok: true as const, ...(await startFilmUpload(input)) };
  } catch (e) {
    return uploadError(e);
  }
}

export async function finishFilmVersion(versionId: string) {
  try {
    await finishFilmUpload(versionId);
    refresh();
    return { ok: true as const };
  } catch (e) {
    return uploadError(e);
  }
}

export async function deleteFilmVersion(versionId: string) {
  const v = await ownedVersion(versionId).catch(() => null);
  if (v) {
    // Xóa bản mới nhất thì lời duyệt (nếu có) là của bản vừa xóa
    if (v.ready && !(await db.studioFilmVersion.count({ where: { filmId: v.filmId, ready: true, number: { gt: v.number } } }))) await db.studioFilm.update({ where: { id: v.filmId }, data: { approvedAt: null, approvedName: null } });
    await removeVersion(v);
  }
  refresh();
}

/** Bản mới nhất không xóa riêng file được: khách đang xem bản đó */
export async function purgeFilmVersion(versionId: string) {
  const v = await ownedVersion(versionId).catch(() => null);
  if (v && (await db.studioFilmVersion.count({ where: { filmId: v.filmId, ready: true, number: { gt: v.number } } }))) await purgeVersionFile(v);
  refresh();
}

async function myNote(noteId: string) {
  const studio = await myFilmStudio();
  return studio && db.studioFilmNote.findFirst({ where: { id: String(noteId), version: { film: { profileId: studio.id } } }, select: { id: true, updatedAt: true } });
}

// Thợ đánh dấu / trả lời thì giữ nguyên updatedAt: mốc này chỉ để biết khách sửa góp ý sau lần gửi
export async function setNoteDone(noteId: string, done: boolean) {
  const n = await myNote(noteId);
  if (!n) return;
  await db.studioFilmNote.update({ where: { id: n.id }, data: { doneAt: done ? new Date() : null, updatedAt: n.updatedAt } });
  refresh();
}

export async function replyNote(noteId: string, reply: string): Promise<FilmResult> {
  const n = await myNote(noteId);
  if (!n) return fail("Góp ý này không còn nữa");
  await db.studioFilmNote.update({ where: { id: n.id }, data: { reply: String(reply ?? "").trim().slice(0, FILM_LIMITS.reply) || null, updatedAt: n.updatedAt } });
  refresh();
  return { ok: true };
}

// ============ Phía khách ============

const CLOSED = "Bản này không nhận góp ý nữa, tải lại trang để xem bản mới nhất";

/** Bản mới nhất của phim nếu còn nhận góp ý */
async function openVersion(token: string, versionId: string) {
  if (!FILM_TOKEN_RE.test(String(token))) return null;
  const film = await db.studioFilm.findUnique({
    where: { token },
    select: {
      id: true,
      title: true,
      approvedAt: true,
      profile: { select: { userId: true, user: { select: { blockedAt: true } } } },
      versions: { where: { ready: true }, orderBy: { number: "desc" }, take: 1, select: { id: true, number: true, durationSec: true, sentAt: true, _count: { select: { notes: true } } } },
    },
  });
  const latest = film?.versions[0];
  if (!film || !latest || film.approvedAt || film.profile.user.blockedAt || latest.id !== versionId) return null;
  return { film, latest };
}

const BUSY = "Bạn thao tác nhiều quá, thử lại sau ít phút.";
const allowed = async (what: string, limit: number) => hit(`film-${what}:${await clientIp()}`, limit, 60 * 60_000);

export type NoteInput = { id?: string | null; startSec: number; endSec: number | null; tag: string | null; body: string; name: string };

/** Thêm góp ý, hoặc sửa góp ý của chính mình (có id) */
export async function saveFilmNote(token: string, versionId: string, input: NoteInput): Promise<FilmResult> {
  const open = await openVersion(token, versionId);
  if (!open) return fail(CLOSED);
  if (!(await allowed("note", 200))) return fail(BUSY);
  const name = oneLine(input?.name, FILM_LIMITS.name);
  if (!name) return fail("Cho Studio biết tên bạn");
  const tag = filmTag(input.tag)?.key ?? null;
  const body = String(input.body ?? "").trim().slice(0, FILM_LIMITS.body);
  if (!body && !tag) return fail("Viết góp ý hoặc chọn một nhãn");
  const span = cleanSpan(input.startSec, input.endSec, open.latest.durationSec);
  if (!span) return fail("Mốc thời gian không hợp lệ");
  const visitorId = await getOrCreateVisitorId();
  const data = { ...span, tag, body, name };
  if (input.id) {
    const r = await db.studioFilmNote.updateMany({ where: { id: String(input.id), versionId, visitorId, doneAt: null }, data });
    if (!r.count) return fail("Góp ý này không sửa được nữa");
  } else {
    if (open.latest._count.notes >= FILM_LIMITS.notes) return fail(both(`Mỗi bản tối đa ${FILM_LIMITS.notes} góp ý`, `At most ${FILM_LIMITS.notes} notes per cut`));
    await db.studioFilmNote.create({ data: { ...data, versionId, visitorId } });
  }
  refresh();
  return { ok: true };
}

export async function deleteFilmNote(token: string, versionId: string, noteId: string): Promise<FilmResult> {
  const open = await openVersion(token, versionId);
  if (!open) return fail(CLOSED);
  const visitorId = await readVisitorId();
  const r = visitorId ? await db.studioFilmNote.deleteMany({ where: { id: String(noteId), versionId, visitorId, doneAt: null } }) : { count: 0 };
  if (!r.count) return fail("Góp ý này không sửa được nữa");
  refresh();
  return { ok: true };
}

/** "Gửi góp ý": báo cho thợ biết khách đã xem xong. Vẫn thêm góp ý rồi gửi lại được */
export async function sendFilmNotes(token: string, versionId: string, rawName: string): Promise<FilmResult> {
  const open = await openVersion(token, versionId);
  if (!open) return fail(CLOSED);
  if (!(await allowed("send", 20))) return fail(BUSY);
  const name = oneLine(rawName, FILM_LIMITS.name);
  if (!name) return fail("Cho Studio biết tên bạn");
  const { film, latest } = open;
  const first = await db.studioFilmNote.findFirst({ where: { versionId }, orderBy: { startSec: "asc" } });
  if (!first) return fail("Chưa có góp ý nào để gửi");
  await db.studioFilmVersion.update({ where: { id: versionId }, data: { sentAt: new Date(), sentName: name } });
  await db.studioFilm.update({ where: { id: film.id }, data: { updatedAt: new Date() } });
  after(() =>
    notify([film.profile.userId], "film", {
      title: `${name} gửi ${latest._count.notes} góp ý phim`,
      body: `${film.title} · bản ${latest.number}\n${filmSpan(first)} ${(first.body || filmTag(first.tag)?.vi || "").slice(0, 100)}`,
      url: `/dashboard/studio/films/${film.id}`,
      tag: `film-${film.id}`,
    }).catch(() => {}),
  );
  refresh();
  return { ok: true };
}

/** "Duyệt bản này": khóa góp ý, báo thợ xuất bản chính thức */
export async function approveFilm(token: string, versionId: string, rawName: string): Promise<FilmResult> {
  const open = await openVersion(token, versionId);
  if (!open) return fail(CLOSED);
  if (!(await allowed("send", 20))) return fail(BUSY);
  const name = oneLine(rawName, FILM_LIMITS.name);
  if (!name) return fail("Cho Studio biết tên bạn");
  const { film, latest } = open;
  const done = await db.studioFilm.updateMany({ where: { id: film.id, approvedAt: null }, data: { approvedAt: new Date(), approvedName: name } });
  if (done.count === 1)
    after(() =>
      notify([film.profile.userId], "film", {
        title: `${name} đã duyệt phim`,
        body: `${film.title} · bản ${latest.number}`,
        url: `/dashboard/studio/films/${film.id}`,
        tag: `film-${film.id}`,
      }).catch(() => {}),
    );
  refresh();
  return { ok: true };
}
