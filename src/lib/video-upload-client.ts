"use client";

import { uploadVideoExt } from "./studio-video";

/**
 * Tải video lớn từ trình duyệt (Studio: VideoUpload.tsx, Cộng đồng: Composer.tsx). Máy chủ: src/lib/video-server.ts.
 * Thứ tự: probeVideo (thời lượng, khung hình làm ảnh bìa) → start (giữ chỗ, nhận link) → ảnh bìa → đẩy file → finish.
 */

export type Probe = { duration: number | null; width: number | null; height: number | null; poster: Blob | null; unplayable: boolean };

/** Đọc thời lượng, kích thước và chụp một khung hình làm ảnh bìa ngay trên trình duyệt (không tải gì lên) */
export async function probeVideo(file: File): Promise<Probe> {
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

export class Aborted extends Error {}

/** PUT thẳng lên R2/S3 bằng XHR để có tiến độ */
export function putWithProgress(url: string, file: File, contentType: string, onProgress: (sent: number) => void, signal: AbortSignal) {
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
export async function putChunks(chunkUrl: string, chunkSize: number, file: File, onProgress: (sent: number) => void, signal: AbortSignal) {
  let offset = 0;
  let retries = 0;
  while (offset < file.size) {
    if (signal.aborted) throw new Aborted();
    const part = file.slice(offset, Math.min(file.size, offset + chunkSize));
    try {
      const res = await fetch(`${chunkUrl}${chunkUrl.includes("?") ? "&" : "?"}offset=${offset}`, { method: "PUT", body: part, signal });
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

export type VideoStart =
  | { ok: true; id: string; mode: "presigned"; uploadUrl: string; contentType: string }
  | { ok: true; id: string; mode: "chunks"; chunkUrl: string; chunkSize: number }
  | { ok: false; error: string };

/**
 * Chạy cả lượt tải; trả id video. Lỗi giữa chừng thì gọi discard(id) để trả lại dung lượng rồi ném lỗi
 * (Aborted khi người dùng bấm Hủy).
 */
export async function runVideoUpload(o: {
  file: File;
  poster: Blob | null;
  start: () => Promise<VideoStart>;
  posterUrl: (id: string) => string;
  finish: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  discard: (id: string) => Promise<unknown>;
  onUploading?: () => void;
  onProgress: (sent: number) => void;
  signal: AbortSignal;
  networkError: (detail: string) => string;
}) {
  let id: string | null = null;
  try {
    const start = await o.start();
    if (!start.ok) throw new Error(start.error);
    id = start.id;
    o.onUploading?.();
    if (o.poster) await fetch(o.posterUrl(id), { method: "POST", body: o.poster, signal: o.signal }).catch(() => undefined);
    if (start.mode === "presigned") {
      await putWithProgress(start.uploadUrl, o.file, start.contentType, o.onProgress, o.signal).catch((e) => {
        if (e instanceof Aborted) throw e;
        throw new Error(o.networkError(e instanceof Error ? e.message : String(e)));
      });
    } else {
      await putChunks(start.chunkUrl, start.chunkSize, o.file, o.onProgress, o.signal);
    }
    const fin = await o.finish(id);
    if (!fin.ok) throw new Error(fin.error);
    return id;
  } catch (e) {
    if (id) await o.discard(id).catch(() => undefined);
    throw e;
  }
}
