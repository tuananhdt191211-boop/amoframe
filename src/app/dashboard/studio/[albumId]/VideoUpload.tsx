"use client";

import { useEffect, useRef, useState } from "react";
import { deleteAlbumVideo, finishStudioVideoUpload, startStudioVideoUpload } from "@/app/actions/studio";
import { formatBytes, STUDIO_LIMITS } from "@/lib/studio-tags";
import { UPLOAD_VIDEO_ACCEPT, formatDuration, uploadVideoExt } from "@/lib/studio-video";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

type Probe = { duration: number | null; width: number | null; height: number | null; poster: Blob | null; unplayable: boolean };

/** Đọc thời lượng, kích thước và chụp một khung hình làm ảnh bìa ngay trên trình duyệt (không tải gì lên) */
async function probeVideo(file: File): Promise<Probe> {
  // Chrome không nhận kiểu "video/quicktime" nhưng phát được .mov H.264 nếu coi là mp4
  const url = URL.createObjectURL(uploadVideoExt(file.name, file.type) === "mov" ? new Blob([file], { type: "video/mp4" }) : file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  const wait = (ev: "loadedmetadata" | "seeked", ms: number) =>
    new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("timeout")), ms);
      video.addEventListener(ev, () => (clearTimeout(t), resolve()), { once: true });
      video.addEventListener("error", () => (clearTimeout(t), reject(new Error("decode"))), { once: true });
    });
  try {
    await wait("loadedmetadata", 15000);
    const duration = Number.isFinite(video.duration) ? Math.round(video.duration) : null;
    const width = video.videoWidth || null;
    const height = video.videoHeight || null;
    let poster: Blob | null = null;
    if (width && height) {
      try {
        video.currentTime = Math.min(2, (video.duration || 0) * 0.1);
        await wait("seeked", 10000);
        const scale = Math.min(1, 1280 / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
        poster = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
      } catch {
        poster = null;
      }
    }
    // Đọc được thông tin mà không có hình (videoWidth 0): codec trình duyệt không giải được
    return { duration, width, height, poster, unplayable: !width };
  } catch (e) {
    // Chỉ cảnh báo khi trình duyệt báo lỗi giải mã; quá thời gian (máy chậm, file lớn) thì bỏ qua ảnh bìa
    return { duration: null, width: null, height: null, poster: null, unplayable: e instanceof Error && e.message === "decode" };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

class Aborted extends Error {}

/** Hạn mức tròn: 1073741824 -> "1GB" */
const gb = (bytes: number | bigint) => `${Math.round(Number(bytes) / 1024 ** 3)}GB`;

/** PUT thẳng lên R2/S3 bằng XHR để có tiến độ */
function putWithProgress(url: string, file: File, contentType: string, onProgress: (sent: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("network"));
    xhr.onabort = () => reject(new Aborted());
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

/** Kho ổ đĩa: gửi từng khúc, máy chủ báo số byte đã có để gửi lại đúng chỗ khi rớt mạng */
async function putChunks(chunkUrl: string, chunkSize: number, file: File, onProgress: (sent: number) => void, signal: AbortSignal) {
  let offset = 0;
  let retries = 0;
  while (offset < file.size) {
    if (signal.aborted) throw new Aborted();
    const part = file.slice(offset, Math.min(file.size, offset + chunkSize));
    try {
      const res = await fetch(`${chunkUrl}?offset=${offset}`, { method: "PUT", body: part, signal });
      const data = (await res.json().catch(() => null)) as { size?: number; error?: string } | null;
      if (!res.ok || typeof data?.size !== "number") throw new Error(data?.error ?? `HTTP ${res.status}`);
      offset = data.size;
      retries = 0;
      onProgress(offset);
    } catch (e) {
      if (signal.aborted) throw new Aborted();
      if (++retries > 4) throw e;
      await new Promise((r) => setTimeout(r, 1500 * retries));
    }
  }
}

type Job = { name: string; size: number; sent: number; phase: "probe" | "upload" | "finish"; startedAt: number; at: number; warn: string | null };

/** Tải file video (≤ 1GB) vào album: thẳng lên kho, ảnh bìa chụp từ khung hình */
export function VideoUpload({ albumId, disabled }: { albumId: string; disabled: boolean }) {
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
    let id: string | null = null;
    try {
      const start = await startStudioVideoUpload({
        albumId,
        fileName: file.name,
        size: file.size,
        type: file.type,
        title: title.trim() || null,
        durationSec: meta.duration,
        width: meta.width,
        height: meta.height,
      });
      if (!start.ok) throw new Error(start.error);
      id = start.id;
      setJob((j) => j && { ...j, phase: "upload", startedAt: Date.now(), at: Date.now(), warn });
      const onProgress = (sent: number) => setJob((j) => j && { ...j, sent, at: Date.now() });
      if (meta.poster) {
        await fetch(`/api/studio/videos/${id}/poster`, { method: "POST", body: meta.poster, signal: ctrl.signal }).catch(() => undefined);
      }
      if (start.mode === "presigned") {
        await putWithProgress(start.uploadUrl, file, start.contentType, onProgress, ctrl.signal).catch((e) => {
          if (e instanceof Aborted) throw e;
          throw new Error(tr(`Không đẩy được video lên kho (${e.message}). Kiểm tra mạng rồi thử lại.`, `Could not upload the video (${e.message}). Check your connection and try again.`));
        });
      } else {
        await putChunks(start.chunkUrl, start.chunkSize, file, onProgress, ctrl.signal);
      }
      setJob((j) => j && { ...j, phase: "finish", sent: file.size });
      const fin = await finishStudioVideoUpload(id);
      if (!fin.ok) throw new Error(fin.error);
      setDone(warn ?? tr("Đã thêm video vào album.", "Video added to the album."));
      setTitle("");
    } catch (e) {
      if (id) await deleteAlbumVideo(id).catch(() => undefined);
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
        {tr(
          `Tải file phim cưới, highlight lên thẳng album: MP4 / MOV / WebM, tối đa ${gb(STUDIO_LIMITS.MAX_VIDEO_BYTES)} mỗi video, tính vào dung lượng ${gb(STUDIO_LIMITS.MAX_STORAGE_BYTES)} của Studio. Nên xuất 1080p H.264 để mọi máy đều xem được.`,
          `Upload wedding films and highlights straight into the album: MP4 / MOV / WebM, up to ${gb(STUDIO_LIMITS.MAX_VIDEO_BYTES)} each, counted in your Studio's ${gb(STUDIO_LIMITS.MAX_STORAGE_BYTES)}. Export 1080p H.264 so every device can play it.`,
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
            <button type="button" onClick={() => abort.current?.abort()} className="rounded-full px-3 py-1 font-semibold text-stone-600 ring-1 ring-stone-300 hover:bg-white">
              {tr("Hủy", "Cancel")}
            </button>
          </div>
          {job.warn && <p className="text-xs font-semibold text-amber-700">{job.warn}</p>}
          <p className="text-xs text-stone-500">{tr("Giữ trang này mở cho tới khi tải xong.", "Keep this page open until the upload finishes.")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1">
            <span className="field-label">{tr("Tên video (không bắt buộc)", "Video title (optional)")}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={tr("VD: Phim cưới highlight", "E.g. Wedding highlight film")} className="field-input" />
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
