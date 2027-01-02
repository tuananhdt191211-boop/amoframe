"use client";
/* eslint-disable @next/next/no-img-element -- ảnh bìa YouTube từ i.ytimg.com / ảnh bìa video tải lên */

import { useState } from "react";
import { embedUrl, formatDuration, studioVideoUrl, videoThumb } from "@/lib/studio-video";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

export type AlbumVideo = { id: string; provider: string; ref: string; startSec: number; title: string | null; poster?: boolean; durationSec?: number | null; width?: number | null; height?: number | null };

/** Một video: YouTube hiện ảnh bìa + nút ▶ (chỉ tải trình phát khi khách bấm), nhà cung cấp khác nhúng luôn */
function Player({ v }: { v: AlbumVideo }) {
  const [play, setPlay] = useState(false);
  const tr = useTr();
  const thumb = videoThumb(v);
  const label = v.title ?? "Video";
  return (
    <figure className="overflow-hidden rounded-2xl bg-black shadow-sm ring-1 ring-stone-200/70">
      <div className="relative aspect-video">
        {v.provider === "upload" ? (
          play || !thumb ? (
            // Video tải lên: chỉ tải file khi khách bấm (preload none), tua bằng Range
            <video
              src={studioVideoUrl(v.id)}
              poster={thumb ?? undefined}
              controls
              playsInline
              autoPlay={play}
              preload={play ? "auto" : "none"}
              controlsList="nodownload"
              className="absolute inset-0 h-full w-full bg-black object-contain"
              aria-label={label}
            />
          ) : (
            <button type="button" onClick={() => setPlay(true)} className="group absolute inset-0 block h-full w-full" aria-label={`${tr("Phát", "Play")} ${label}`}>
              <img src={thumb} alt="" loading="lazy" className="h-full w-full object-contain opacity-95 transition group-hover:opacity-100" />
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 pl-1 text-2xl text-rose-600 shadow-lg transition group-hover:scale-110"><Icon name="play" /></span>
              </span>
              {v.durationSec ? <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">{formatDuration(v.durationSec)}</span> : null}
            </button>
          )
        ) : v.provider === "file" ? (
          <video src={v.ref} controls playsInline preload="metadata" className="absolute inset-0 h-full w-full bg-black" aria-label={label} />
        ) : thumb && !play ? (
          <button type="button" onClick={() => setPlay(true)} className="group absolute inset-0 block h-full w-full" aria-label={`${tr("Phát", "Play")} ${label}`}>
            <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 pl-1 text-2xl text-rose-600 shadow-lg transition group-hover:scale-110"><Icon name="play" /></span>
            </span>
          </button>
        ) : (
          <iframe
            src={embedUrl(v, play)}
            title={label}
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 h-full w-full border-0"
          />
        )}
      </div>
      {v.title && <figcaption className="bg-white px-4 py-2.5 text-sm font-semibold text-stone-800">{v.title}</figcaption>}
    </figure>
  );
}

/** Mục "Video" trên trang album (đã qua kiểm tra quyền xem album) */
export function AlbumVideos({ videos }: { videos: AlbumVideo[] }) {
  if (!videos.length) return null;
  return (
    <section id="video" className="mx-auto mb-8 max-w-5xl scroll-mt-24" aria-label="Video">
      <h2 className="mb-3 text-lg font-bold text-stone-900"><Icon name="video" /> Video {videos.length > 1 ? `(${videos.length})` : ""}</h2>
      <div className={videos.length > 1 ? "grid gap-4 sm:grid-cols-2" : ""}>
        {videos.map((v) => (
          <Player key={v.id} v={v} />
        ))}
      </div>
    </section>
  );
}
