"use client";

import { useState, useTransition } from "react";
import { addAlbumVideo, deleteAlbumVideo, moveAlbumVideo } from "@/app/actions/studio";
import { MAX_ALBUM_VIDEOS, PROVIDER_LABEL, parseVideoUrl, type VideoProvider } from "@/lib/studio-video";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

type Row = { id: string; provider: string; title: string | null; url: string };

/** Thợ dán link video (YouTube / Vimeo / Google Drive / mp4) vào album, sắp thứ tự, xóa */
export function VideoManager({ albumId, videos }: { albumId: string; videos: Row[] }) {
  const tr = useTr();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startAdd] = useTransition();
  const [busy, start] = useTransition();
  const parsed = url.trim() ? parseVideoUrl(url) : null;
  const full = videos.length >= MAX_ALBUM_VIDEOS;

  return (
    <section className="card mt-10 space-y-4">
      <div>
        <h2 className="text-lg font-bold"><Icon name="video" /> {tr("Video trong album", "Videos in this album")}</h2>
        <p className="mt-1 text-sm text-stone-600">
          {tr(
            "Dán link phim cưới, highlight, behind the scenes: YouTube (kể cả video không công khai), Vimeo, Google Drive (bật “Bất kỳ ai có đường liên kết”) hoặc file .mp4. Khách xem ngay trên album, theo đúng quyền xem của album.",
            "Paste links to wedding films, highlights, behind the scenes: YouTube (unlisted too), Vimeo, Google Drive (set to “Anyone with the link”) or an .mp4 file. Clients watch them in the album, with the album's own access rules.",
          )}
        </p>
      </div>
      {videos.length > 0 && (
        <ul className="divide-y divide-stone-100 rounded-2xl ring-1 ring-stone-200">
          {videos.map((v, i) => (
            <li key={v.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">{v.provider === "file" ? tr("File video", "Video file") : (PROVIDER_LABEL[v.provider as VideoProvider] ?? v.provider)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-stone-800">{v.title ?? tr("Video không tên", "Untitled video")}</span>
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-stone-500 hover:underline">
                  {v.url}
                </a>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                <button type="button" disabled={busy || i === 0} onClick={() => start(() => moveAlbumVideo(v.id, -1))} className="rounded-full px-2 py-1 text-stone-600 hover:bg-stone-100 disabled:opacity-30" aria-label={tr("Lên trên", "Move up")}>
                  ↑
                </button>
                <button
                  type="button"
                  disabled={busy || i === videos.length - 1}
                  onClick={() => start(() => moveAlbumVideo(v.id, 1))}
                  className="rounded-full px-2 py-1 text-stone-600 hover:bg-stone-100 disabled:opacity-30"
                  aria-label={tr("Xuống dưới", "Move down")}
                >
                  ↓
                </button>
                <button type="button" disabled={busy} onClick={() => confirm(tr("Xóa video này khỏi album?", "Remove this video from the album?")) && start(() => deleteAlbumVideo(v.id))} className="rounded-full px-2 py-1 text-stone-500 hover:text-red-600">
                  {tr("Xóa", "Delete")}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startAdd(async () => {
              const r = await addAlbumVideo(albumId, {}, fd).catch(() => ({ error: tr("Chưa thêm được, kiểm tra mạng rồi thử lại.", "Could not add it. Check your connection and try again.") }));
              if (r.error) return setError(r.error);
              setError(null);
              setUrl("");
              setTitle("");
            });
          }}
          className="space-y-3"
        >
          <label className="block">
            <span className="field-label">{tr("Link video", "Video link")}</span>
            <input name="url" value={url} onChange={(e) => setUrl(e.target.value)} required inputMode="url" placeholder="https://youtu.be/…" className="field-input" />
            {url.trim() && (
              <span className={`mt-1 block text-xs ${parsed ? "text-emerald-700" : "text-amber-700"}`}>
                {parsed
                  ? `✓ ${parsed.provider === "file" ? tr("File video", "Video file") : PROVIDER_LABEL[parsed.provider]}${parsed.startSec ? ` · ${tr("bắt đầu ở giây", "starts at second")} ${parsed.startSec}` : ""}`
                  : tr("Chưa nhận ra link này", "Link not recognized")}
              </span>
            )}
          </label>
          <label className="block">
            <span className="field-label">{tr("Tên video (không bắt buộc)", "Video title (optional)")}</span>
            <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={tr("VD: Phim cưới highlight", "E.g. Wedding highlight film")} className="field-input" />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={pending || !parsed} className="btn-primary !px-5 !py-2.5 text-sm">
            {pending ? tr("Đang thêm…", "Adding…") : tr("＋ Thêm video", "＋ Add video")}
          </button>
        </form>
      )}
    </section>
  );
}
