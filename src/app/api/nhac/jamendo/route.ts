import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { revalidateTag } from "next/cache";
import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { db } from "@/lib/db";
import { JAMENDO_TAGS, JamendoError, getJamendoTrack, searchJamendoTracks } from "@/lib/jamendo";
import { PICKER_SELECT, slugsUsingTrack, toPicker } from "@/lib/music";
import { currentPlanPrices } from "@/lib/plan-prices";
import { limitMessage, PLANS } from "@/lib/plans";
import { weddingTag } from "@/lib/public-data";
import { hit } from "@/lib/rate-limit";
import { jamendoClientId } from "@/lib/settings";
import { UploadError, requireOwnedWedding } from "@/lib/uploads";

/*
 * Kho nhạc Jamendo cho form chọn nhạc (chủ thiệp) và /admin/music.
 * GET  ?q=&tag=   tìm bài (không có q lẫn tag: chỉ báo đã bật hay chưa, không gọi Jamendo)
 * POST {jamendoId, scope: "library" | "wedding", weddingId?, category?}
 *      Thông tin bài (link phát, tên, nghệ sĩ, giấy phép) luôn lấy lại từ Jamendo theo jamendoId,
 *      không tin các trường trình duyệt gửi kèm: thiệp là trang công khai.
 * Trả JSON (401/403 thay vì chuyển hướng như requireUser/requireAdmin).
 */

/** Câu lỗi theo nút VI / EN của người đang dùng */
const json = async (data: unknown, status = 200) => {
  const d = data as { error?: string } | null;
  return Response.json(d?.error ? { ...d, error: msgIn(await getSiteLang(), d.error) } : data, { status });
};
const LIMIT = 30;
const WINDOW = 60_000;

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Vui lòng đăng nhập lại" }, 401);
  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const tag = url.searchParams.get("tag")?.trim() ?? "";
  if (!q && !tag) return json({ enabled: !!(await jamendoClientId()), tags: JAMENDO_TAGS });
  if (!hit(`jamendo:${user.id}`, LIMIT, WINDOW)) return json({ error: "Bạn tìm hơi nhanh, đợi một phút rồi thử lại nhé" }, 429);
  try {
    return json({ tracks: await searchJamendoTracks({ query: q, tag }) });
  } catch (err) {
    if (err instanceof JamendoError) return json({ error: err.message }, 502);
    console.error(err);
    return json({ error: "Có lỗi xảy ra, vui lòng thử lại" }, 500);
  }
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Vui lòng đăng nhập lại" }, 401);
  if (!hit(`jamendo:${user.id}`, LIMIT, WINDOW)) return json({ error: "Bạn thao tác hơi nhanh, đợi một phút rồi thử lại nhé" }, 429);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const jamendoId = String(body?.jamendoId ?? "");
  const scope = body?.scope;
  if (scope !== "library" && scope !== "wedding") return json({ error: "Yêu cầu không hợp lệ" }, 400);

  try {
    if (scope === "library") {
      if (!hasPermission(user, "music:manage")) return json({ error: "Không có quyền" }, 403);
      const info = await getJamendoTrack(jamendoId);
      if (!info) return json({ error: "Không tìm thấy bài này trên Jamendo" }, 404);
      const category = String(body?.category ?? "").trim().slice(0, 60) || null;
      const existing = await db.track.findFirst({ where: { jamendoId, weddingId: null }, select: { id: true } });
      if (existing) {
        // Đã có trong kho: chỉ làm mới link phát/ảnh bìa, các thiệp đang dùng cũng được cập nhật
        await db.track.update({ where: { id: existing.id }, data: { externalUrl: info.audioUrl, coverUrl: info.coverUrl, licenseUrl: info.licenseUrl } });
        for (const slug of await slugsUsingTrack(existing.id)) revalidateTag(weddingTag(slug), { expire: 0 });
        return json({ ok: true, existed: true, id: existing.id });
      }
      const track = await db.track.create({
        data: {
          title: info.title,
          artist: info.artist || null,
          category,
          sizeBytes: 0,
          externalUrl: info.audioUrl,
          coverUrl: info.coverUrl,
          jamendoId: info.jamendoId,
          licenseUrl: info.licenseUrl,
        },
        select: { id: true },
      });
      return json({ ok: true, existed: false, id: track.id });
    }

    // scope === "wedding": nhạc riêng của một thiệp, tính chung giới hạn bài với nhạc tự tải lên
    const wedding = await requireOwnedWedding(String(body?.weddingId ?? ""));
    const max = PLANS[wedding.plan].maxTracks;
    const playlist = await db.weddingTrack.findMany({ where: { weddingId: wedding.id }, select: { trackId: true, sortOrder: true } });

    // Bài đã có trong kho chung hoặc thiệp này đã thêm rồi thì dùng lại, không tạo bản trùng
    let row = await db.track.findFirst({
      where: { jamendoId, OR: [{ weddingId: null }, { weddingId: wedding.id }] },
      orderBy: { weddingId: { sort: "asc", nulls: "first" } },
      select: PICKER_SELECT,
    });
    if (!row) {
      const ownCount = await db.track.count({ where: { weddingId: wedding.id } });
      if (ownCount >= max) throw new UploadError(limitMessage(await currentPlanPrices(), wedding.plan, "maxTracks", "ownMusic"));
      const info = await getJamendoTrack(jamendoId);
      if (!info) return json({ error: "Không tìm thấy bài này trên Jamendo" }, 404);
      row = await db.track.create({
        data: {
          title: info.title,
          artist: info.artist || null,
          sizeBytes: 0,
          externalUrl: info.audioUrl,
          coverUrl: info.coverUrl,
          jamendoId: info.jamendoId,
          licenseUrl: info.licenseUrl,
          weddingId: wedding.id,
        },
        select: PICKER_SELECT,
      });
    }

    const already = playlist.some((p) => p.trackId === row.id);
    const added = !already && playlist.length < max;
    if (added) {
      const last = Math.max(-1, ...playlist.map((p) => p.sortOrder));
      await db.weddingTrack.create({ data: { weddingId: wedding.id, trackId: row.id, sortOrder: last + 1 } });
      revalidateTag(weddingTag(wedding.slug), { expire: 0 });
    }
    return json({ ok: true, track: toPicker(row), added, inPlaylist: already || added });
  } catch (err) {
    if (err instanceof UploadError) return json({ error: err.message }, err.status);
    if (err instanceof JamendoError) return json({ error: err.message }, 502);
    console.error(err);
    return json({ error: "Có lỗi xảy ra, vui lòng thử lại" }, 500);
  }
}
