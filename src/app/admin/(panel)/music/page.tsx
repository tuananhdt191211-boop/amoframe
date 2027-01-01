import { homeSettings } from "@/lib/home-music";
import { STARTER_TRACKS } from "@/lib/home-playlist";
import Link from "next/link";
import { deleteLibraryTrack } from "@/app/actions/admin";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { TRACK_SRC_SELECT, trackSrc } from "@/lib/music";
import { jamendoClientId } from "@/lib/settings";
import { ActionButton } from "../ActionButton";
import { HomePlaylistForm, JamendoLibraryAdd, LibraryUpload, TrackEditor } from "./LibraryForms";
import { Icon } from "@/components/MenuIcon";

export const metadata = { title: "Kho nhạc" };

export default async function MusicLibraryPage() {
  await requirePermission("music:manage");
  const [tracks, jamendo, settings] = await Promise.all([
    db.track.findMany({
      where: { weddingId: null, ownerId: null },
      orderBy: [{ category: "asc" }, { title: "asc" }],
      select: {
        id: true,
        title: true,
        artist: true,
        category: true,
        sizeBytes: true,
        jamendoId: true,
        licenseUrl: true,
        ...TRACK_SRC_SELECT,
        _count: { select: { playlists: true } },
      },
    }),
    jamendoClientId(),
    homeSettings(),
  ]);
  const categories = [...new Set(tracks.map((t) => t.category).filter((c): c is string => !!c))];

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Kho nhạc</h1>
      <p className="max-w-2xl text-sm text-stone-600">
        Bài trong kho hiện ở bước <b>Nhạc</b> của form thiệp để mọi người nghe thử và chọn cho Trạm phát nhạc. Chỉ đưa vào kho
        những bài có giấy phép sử dụng (nhạc miễn phí bản quyền, nhạc đã mua quyền…): thiệp là trang công khai.
      </p>

      <HomePlaylistForm settings={settings} tracks={[...STARTER_TRACKS, ...tracks.map((t) => ({ id: t.id, title: t.title, artist: t.artist, src: trackSrc(t) }))]} />
      <h2 className="text-lg font-semibold">Kho nhạc chung</h2>
      <LibraryUpload categories={categories} />

      {jamendo ? (
        <JamendoLibraryAdd jamendoIds={tracks.flatMap((t) => (t.jamendoId ? [t.jamendoId] : []))} />
      ) : (
        <p className="text-xs text-stone-500">
          Muốn tìm và thêm nhạc miễn phí bản quyền từ Jamendo ngay tại đây? Nhập Jamendo Client ID ở <Link href="/admin/settings?tab=tich-hop#jamendo" className="underline">Cài đặt</Link>.
        </p>
      )}

      {tracks.length === 0 ? (
        <p className="rounded-2xl bg-white p-10 text-center text-stone-500">Kho nhạc còn trống.</p>
      ) : (
        <ul className="divide-y divide-stone-100 rounded-2xl bg-white shadow-sm">
          {tracks.map((t) => (
            <li key={t.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <audio src={trackSrc(t)} controls preload="none" className="h-9 w-full shrink-0 lg:w-64" />
              <TrackEditor id={t.id} title={t.title} artist={t.artist ?? ""} category={t.category ?? ""} categories={categories} />
              <div className="flex shrink-0 items-center gap-3 text-xs text-stone-500">
                {t.jamendoId ? (
                  <a href={t.licenseUrl ?? "https://www.jamendo.com"} target="_blank" rel="noopener noreferrer" className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700" title="Phát trực tiếp từ Jamendo, giấy phép Creative Commons">
                    Jamendo
                  </a>
                ) : (
                  <span>{(t.sizeBytes / 1024 / 1024).toFixed(1)}MB</span>
                )}
                <span title="Số thiệp đang dùng bài này"><Icon name="invite" /> {t._count.playlists}</span>
                <ActionButton
                  tone="danger"
                  confirm={
                    t._count.playlists > 0
                      ? `Bài đang được ${t._count.playlists} thiệp dùng. Xóa sẽ gỡ bài khỏi các thiệp đó. Tiếp tục?`
                      : "Xóa bài này khỏi kho?"
                  }
                  action={deleteLibraryTrack.bind(null, t.id)}
                >
                  Xóa
                </ActionButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
