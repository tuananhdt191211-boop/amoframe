"use client";

import { useEffect, useRef, useState } from "react";
import { deleteAlbumVideo, finishStudioVideoUpload, startStudioVideoUpload } from "@/app/actions/studio";
import { formatBytes, STUDIO_LIMITS } from "@/lib/studio-tags";
import { UPLOAD_VIDEO_ACCEPT, formatDuration, uploadVideoExt } from "@/lib/studio-video";
import { Aborted, probeVideo, runVideoUpload, type VideoStart } from "@/lib/video-upload-client";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

/** Hạn mức tròn: 1073741824 -> "1GB" */
const gb = (bytes: number | bigint) => `${Math.round(Number(bytes) / 1024 ** 3)}GB`;

type Job = { name: string; size: number; sent: number; phase: "probe" | "upload" | "finish"; startedAt: number; at: number; warn: string | null };

/** Nơi nhận video khác album (bản dựng ở Duyệt phim): chữ trên ô nhập, lời giới thiệu và các bước gọi máy chủ riêng */
export type UploadTarget = {
  intro: string;
  label: string;
  placeholder: string;
  doneText: string;
  start: (meta: { fileName: string; size: number; type: string; text: string | null; durationSec: number | null; width: number | null; height: number | null }) => Promise<VideoStart>;
  posterUrl: (id: string) => string;
  finish: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  discard: (id: string) => Promise<unknown>;
};

/** Tải file video (≤ 1GB) vào album (hoặc `target`): thẳng lên kho, ảnh bìa chụp từ khung hình */
export function VideoUpload({ albumId = "", disabled, target }: { albumId?: string; disabled: boolean; target?: UploadTarget }) {
  const tr = useTr();
  const [title, setTitle] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Đang tải mà đóng tab: hỏi lại trước khi bỏ dở
  useEffect(() => {
    if (!job) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [job]);

  async function upload(file: File) {
    setError(null);
    setDone(null);
    if (!uploadVideoExt(file.name, file.type)) return setError(tr("Chỉ nhận video MP4, MOV hoặc WebM", "Only MP4, MOV or WebM videos"));
    if (file.size > STUDIO_LIMITS.MAX_VIDEO_BYTES) {
      return setError(tr("Video quá lớn (tối đa 1GB). Hãy xuất bản nhẹ hơn, VD 1080p H.264.", "The video is too large (1GB max). Export a lighter version, e.g. 1080p H.264."));
    }
    const ctrl = new AbortController();
    abort.current = ctrl;
    setJob({ name: file.name, size: file.size, sent: 0, phase: "probe", startedAt: Date.now(), at: Date.now(), warn: null });
    const meta = await probeVideo(file);
    if (ctrl.signal.aborted) {
      abort.current = null;
      setJob(null);
      return;
    }
    const warn = !meta.unplayable
      ? null
      : tr(
          "Trình duyệt này không mở được video (thường là HEVC / H.265 của iPhone): nhiều khách cũng sẽ không xem được. Nên xuất lại bằng H.264.",
          "This browser cannot open the video (often iPhone HEVC / H.265), so many clients will not be able to play it either. Re-export it as H.264.",
        );
    try {
      await runVideoUpload({
        file,
        poster: meta.poster,
        start: () => {
          const info = { fileName: file.name, size: file.size, type: file.type, durationSec: meta.duration, width: meta.width, height: meta.height };
          const text = title.trim() || null;
          return target ? target.start({ ...info, text }) : startStudioVideoUpload({ ...info, albumId, title: text });
        },
        posterUrl: target?.posterUrl ?? ((id) => `/api/studio/videos/${id}/poster`),
        finish: target?.finish ?? finishStudioVideoUpload,
        discard: target?.discard ?? deleteAlbumVideo,
        onUploading: () => setJob((j) => j && { ...j, phase: "upload", startedAt: Date.now(), at: Date.now(), warn }),
        onProgress: (sent) => setJob((j) => j && { ...j, sent, at: Date.now(), phase: sent >= file.size ? "finish" : j.phase }),
        signal: ctrl.signal,
        networkError: (d) => tr(`Không đẩy được video lên kho (${d}). Kiểm tra mạng rồi thử lại.`, `Could not upload the video (${d}). Check your connection and try again.`),
      });
      setDone(warn ?? target?.doneText ?? tr("Đã thêm video vào album.", "Video added to the album."));
      setTitle("");
    } catch (e) {
      if (!(e instanceof Aborted)) setError(e instanceof Error && e.message ? e.message : tr("Chưa tải được video, thử lại sau", "Could not upload the video, try again later"));
    } finally {
      abort.current = null;
      setJob(null);
      if (input.current) input.current.value = "";
    }
  }

  const pct = job ? Math.min(100, Math.round((job.sent / job.size) * 100)) : 0;
  const elapsed = job ? (job.at - job.startedAt) / 1000 : 0;
  const speed = job && job.phase === "upload" && elapsed > 2 ? job.sent / elapsed : 0;
  const left = speed > 0 && job ? Math.round((job.size - job.sent) / speed) : null;

  return (
    <div className="space-y-3 rounded-2xl border border-dashed border-stone-300 bg-stone-50/60 p-4">
      <p className="text-sm text-stone-600">
        {target?.intro ?? tr(
          `Tải file phim cưới, highlight lên thẳng album: MP4 / MOV / WebM, tối đa ${gb(STUDIO_LIMITS.MAX_VIDEO_BYTES)} mỗi video, tính vào dung lượng của Studio. Nên xuất 1080p H.264 để mọi máy đều xem được.`,
          `Upload wedding films and highlights straight into the album: MP4 / MOV / WebM, up to ${gb(STUDIO_LIMITS.MAX_VIDEO_BYTES)} each, counted in your Studio's storage. Export 1080p H.264 so every device can play it.`,
        )}
      </p>
      {job ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold text-stone-800">{job.name}</span>
            <span className="shrink-0 tabular-nums text-stone-600">
              {job.phase === "probe" ? tr("Đang đọc video…", "Reading the video…") : job.phase === "finish" ? tr("Đang hoàn tất…", "Finishing…") : `${pct}%`}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-rose-500 transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
            <span className="tabular-nums">
              {formatBytes(job.sent)} / {formatBytes(job.size)}
              {speed > 0 && ` · ${formatBytes(Math.round(speed))}/s`}
              {left !== null && left > 0 && ` · ${tr("còn khoảng", "about")} ${formatDuration(left)}`}
            </span>
            <button type="button" onClick={() => abort.current?.abort()} className="rounded-md px-3 py-1 font-semibold text-stone-600 ring-1 ring-stone-300 hover:bg-white">
              {tr("Hủy", "Cancel")}
            </button>
          </div>
          {job.warn && <p className="text-xs font-semibold text-amber-700">{job.warn}</p>}
          <p className="text-xs text-stone-500">{tr("Giữ trang này mở cho tới khi tải xong.", "Keep this page open until the upload finishes.")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1">
            <span className="field-label">{target?.label ?? tr("Tên video (không bắt buộc)", "Video title (optional)")}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={target ? 500 : 120} placeholder={target?.placeholder ?? tr("VD: Phim cưới highlight", "E.g. Wedding highlight film")} className="field-input" />
          </label>
          <label className={`btn-primary !px-5 !py-2.5 text-sm ${disabled ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
            <Icon name="upload" /> {tr("Chọn file video", "Choose a video file")}
            <input
              ref={input}
              type="file"
              accept={UPLOAD_VIDEO_ACCEPT}
              disabled={disabled}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
              }}
            />
          </label>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {done && <p className={`text-sm ${done.includes("H.264") ? "text-amber-700" : "text-emerald-700"}`}>{done}</p>}
    </div>
  );
}
