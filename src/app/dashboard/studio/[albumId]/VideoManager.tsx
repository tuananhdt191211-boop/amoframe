"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addAlbumVideo, deleteAlbumVideo, moveAlbumVideo } from "@/app/actions/studio";
import { MAX_ALBUM_VIDEOS, PROVIDER_LABEL, formatDuration, parseVideoUrl, studioVideoPosterUrl, type VideoProvider } from "@/lib/studio-video";
import { formatBytes } from "@/lib/studio-tags";
import { VideoUpload } from "./VideoUpload";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

type Row = { id: string; provider: string; title: string | null; url: string; sizeBytes: number; durationSec: number | null; ready: boolean; posterKey: string | null };

/** Thợ tải file video lên hoặc dán link (YouTube / Vimeo / Google Drive / mp4) vào album, sắp thứ tự, xóa */
export function VideoManager({ albumId, videos }: { albumId: string; videos: Row[] }) {
  const tr = useTr();
  const [mode, setMode] = useState<"upload" | "link">("upload");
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
            "Phim cưới, highlight, behind the scenes: tải file lên thẳng album hoặc dán link YouTube / Vimeo / Google Drive. Khách xem ngay trên album, theo đúng quyền xem của album; album công khai thì video còn hiện ở Khám phá.",
            "Wedding films, highlights, behind the scenes: upload the file into the album or paste a YouTube / Vimeo / Google Drive link. Clients watch them in the album, with the album's own access rules; public albums also show them on Explore.",
          )}
        </p>
        <p className="mt-2 text-sm">
          <Link href="/dashboard/studio/films" className="font-semibold text-rose-600 hover:underline">
            {tr("Phim chưa chốt? Gửi khách xem và ghi chú từng đoạn ở Duyệt phim", "Not final yet? Let your client watch and add notes in Film review")} <Icon name="arrowRight" />
          </Link>
        </p>
      </div>
      {videos.length > 0 && (
        <ul className="divide-y divide-stone-100 rounded-2xl ring-1 ring-stone-200">
          {videos.map((v, i) => (
            <li key={v.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              {v.provider === "upload" && v.posterKey ? (
                // eslint-disable-next-line @next/next/no-img-element -- ảnh bìa qua route có kiểm tra quyền
                <img src={studioVideoPosterUrl(v.id)} alt="" loading="lazy" className="h-10 w-16 shrink-0 rounded-lg bg-stone-200 object-cover" />
              ) : (
                <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">
                  {v.provider === "file" ? tr("File video", "Video file") : v.provider === "upload" ? tr("Tải lên", "Uploaded") : (PROVIDER_LABEL[v.provider as VideoProvider] ?? v.provider)}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-stone-800">{v.title ?? tr("Video không tên", "Untitled video")}</span>
                {v.provider === "upload" ? (
                  <span className={`block truncate text-xs ${v.ready ? "text-stone-500" : "font-semibold text-amber-700"}`}>
                    {v.ready
                      ? [formatDuration(v.durationSec), formatBytes(v.sizeBytes)].filter(Boolean).join(" · ")
                      : tr("Chưa tải xong: xóa rồi tải lại", "Upload not finished: delete it and upload again")}
                  </span>
                ) : (
                  <a href={v.url} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-stone-500 hover:underline">
                    {v.url}
                  </a>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                <button type="button" disabled={busy || i === 0} onClick={() => start(() => moveAlbumVideo(v.id, -1))} className="rounded-full px-2 py-1 text-stone-600 hover:bg-stone-100 disabled:opacity-30" aria-label={tr("Lên trên", "Move up")}>
                  <Icon name="arrowUp" />
                </button>
                <button
                  type="button"
                  disabled={busy || i === videos.length - 1}
                  onClick={() => start(() => moveAlbumVideo(v.id, 1))}
                  className="rounded-full px-2 py-1 text-stone-600 hover:bg-stone-100 disabled:opacity-30"
                  aria-label={tr("Xuống dưới", "Move down")}
                >
                  <Icon name="arrowDown" />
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
        <div className="flex gap-1 rounded-lg bg-stone-100 p-1 text-sm font-semibold sm:w-fit" role="tablist">
          {(
            [
              ["upload", tr("Tải file lên", "Upload a file")],
              ["link", tr("Dán link", "Paste a link")],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`flex-1 rounded-lg px-4 py-1.5 transition sm:flex-none ${mode === m ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {!full && mode === "upload" && <VideoUpload albumId={albumId} disabled={false} />}
      {!full && mode === "link" && (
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
