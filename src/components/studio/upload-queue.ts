"use client";

import { STUDIO_DIRECT_UPLOAD_BYTES, STUDIO_LIMITS } from "@/lib/studio-tags";
import { putChunks, putWithProgress } from "@/lib/video-upload-client";
import { beginBatch, finishBatch, markDone } from "./upload-resume";

/**
 * Hàng đợi tải ảnh Studio chạy ngầm: sống ở cấp module (không thuộc component nào), nên thợ bấm tải lên rồi
 * đi sang trang khác trong web (chuyển trang phía client) ảnh vẫn tiếp tục lên; ô tiến độ nổi (UploadDock) theo dõi.
 * Đóng tab / tải lại trang thì dừng (trình duyệt không cho chạy tiếp), phần còn lại tải tiếp nhờ upload-resume.
 * Trong lúc tải: giữ màn hình sáng (Wake Lock), hỏi lại trước khi rời trang; xong mà tab đang ẩn thì báo bằng thông báo.
 */

export type UploadOptions = {
  keepOriginal: boolean;
  showOnFeed: boolean;
  caption: string;
  artwork: { medium: string; dimensions: string; year: string; status: string };
};

export type TaskStatus = "wait" | "up" | "done" | "skip" | "error";

export type UploadTask = {
  id: number;
  albumId: string;
  albumTitle: string;
  name: string;
  status: TaskStatus;
  pct?: number;
  error?: string;
};

/** Lời báo lỗi theo ngôn ngữ người dùng, truyền vào lúc xếp hàng (module này không gọi được hook dịch) */
export type UploadTexts = { failed: string; tooBig: string; network: string; overMax: string; doneTitle: string; doneBody: (n: number, album: string) => string };

type Internal = UploadTask & { file: File; opts: UploadOptions; texts: UploadTexts };

const MAX_BYTES = STUDIO_LIMITS.MAX_FILE_BYTES;

let tasks: Internal[] = [];
let snapshot: UploadTask[] = [];
let seq = 0;
let running = false;
const listeners = new Set<() => void>();
const albumDone = new Map<string, Set<() => void>>();

function emit() {
  snapshot = tasks.map((t) => ({ id: t.id, albumId: t.albumId, albumTitle: t.albumTitle, name: t.name, status: t.status, pct: t.pct, error: t.error }));
  listeners.forEach((l) => l());
}

export function subscribeUploads(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export const getUploads = () => snapshot;
const EMPTY: UploadTask[] = [];
export const getUploadsServer = () => EMPTY;

/** Trang album đăng ký để tự làm mới danh sách ảnh khi một ảnh của album vừa lên xong */
export function onAlbumUploaded(albumId: string, cb: () => void) {
  const set = albumDone.get(albumId) ?? new Set();
  set.add(cb);
  albumDone.set(albumId, set);
  return () => set.delete(cb);
}

function patch(id: number, p: Partial<UploadTask>) {
  const t = tasks.find((x) => x.id === id);
  if (t) Object.assign(t, p);
  emit();
}

/** Xếp các file vào hàng đợi (ảnh đã lên trong lượt còn dở trước đó được bỏ qua) và chạy nếu đang rảnh */
export function enqueueUploads(albumId: string, albumTitle: string, files: File[], opts: UploadOptions, texts: UploadTexts) {
  // Lượt mới của cùng album: bỏ các dòng đã xong của lượt trước cho gọn
  tasks = tasks.filter((t) => !(t.albumId === albumId && (t.status === "done" || t.status === "skip" || t.status === "error")));
  const batch = beginBatch(albumId, files);
  for (const file of files) {
    tasks.push({ id: ++seq, albumId, albumTitle, name: file.name, file, opts, texts, status: batch.alreadyDone(file) ? "skip" : "wait" });
  }
  emit();
  void run();
}

/** Ẩn các dòng đã xong / lỗi (nút "Đóng" của ô tiến độ) */
export function clearFinished() {
  tasks = tasks.filter((t) => t.status === "wait" || t.status === "up");
  emit();
}

export const isUploading = () => tasks.some((t) => t.status === "wait" || t.status === "up");

/* ───────── Chạy hàng đợi ───────── */

let wakeLock: { release: () => Promise<void> } | null = null;

async function keepAwake() {
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (wl && document.visibilityState === "visible") wakeLock = await wl.request("screen");
  } catch {
    // máy không cho giữ sáng: vẫn tải bình thường
  }
}
const onVisible = () => {
  if (running && document.visibilityState === "visible") void keepAwake();
};
const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();

async function run() {
  if (running) return;
  running = true;
  window.addEventListener("beforeunload", onLeave);
  document.addEventListener("visibilitychange", onVisible);
  await keepAwake();
  const finished = new Map<string, { title: string; n: number; texts: UploadTexts }>();
  try {
    for (;;) {
      const t = tasks.find((x) => x.status === "wait");
      if (!t) break;
      patch(t.id, { status: "up" });
      try {
        if (t.file.size > MAX_BYTES) throw new Error(t.texts.overMax);
        if (t.file.size > STUDIO_DIRECT_UPLOAD_BYTES) await uploadLarge(t, (pct) => patch(t.id, { pct }));
        else await uploadSmall(t);
        markDone(t.albumId, t.file);
        patch(t.id, { status: "done", pct: undefined });
        const f = finished.get(t.albumId) ?? { title: t.albumTitle, n: 0, texts: t.texts };
        f.n++;
        finished.set(t.albumId, f);
        albumDone.get(t.albumId)?.forEach((cb) => cb());
      } catch (e) {
        patch(t.id, { status: "error", pct: undefined, error: e instanceof Error ? e.message : t.texts.failed });
      }
      // Hết ảnh chờ của album này: chốt lượt (quên tiến độ nếu đã lên hết)
      if (!tasks.some((x) => x.albumId === t.albumId && (x.status === "wait" || x.status === "up"))) finishBatch(t.albumId);
    }
  } finally {
    running = false;
    window.removeEventListener("beforeunload", onLeave);
    document.removeEventListener("visibilitychange", onVisible);
    await wakeLock?.release().catch(() => {});
    wakeLock = null;
  }
  // Tải xong lúc thợ đang ở app khác / tab khác: báo bằng thông báo (nếu đã cho phép)
  if (document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
    for (const [albumId, f] of finished) {
      const reg = await navigator.serviceWorker?.getRegistration("/").catch(() => undefined);
      const opts = { body: f.texts.doneBody(f.n, f.title), tag: `upload-${albumId}`, data: { url: `/dashboard/studio/${albumId}` }, icon: "/app/icon-192.png", badge: "/app/badge-96.png" };
      if (reg) await reg.showNotification(f.texts.doneTitle, opts).catch(() => {});
      else new Notification(f.texts.doneTitle, opts);
    }
  }
}

function base(t: Internal) {
  return `/api/studio/albums/${t.albumId}/media`;
}

/** Ảnh ≤ 4MB: một request như cũ */
async function uploadSmall(t: Internal) {
  const body = new FormData();
  body.append("file", t.file);
  body.append("keepOriginal", t.opts.keepOriginal ? "true" : "false");
  body.append("showOnFeed", t.opts.showOnFeed ? "true" : "false");
  if (t.opts.caption) body.append("caption", t.opts.caption);
  for (const [k, v] of Object.entries(t.opts.artwork)) if (v) body.append(k, v);
  const res = await fetch(base(t), { method: "POST", body }).catch(() => {
    throw new Error(t.texts.network);
  });
  if (res.status === 413) throw new Error(t.texts.tooBig);
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? t.texts.failed);
}

type PhotoStart =
  | { ticket: string; mode: "presigned"; uploadUrl: string; contentType: string }
  | { ticket: string; mode: "chunks"; chunkUrl: string; chunkSize: number };

/** Ảnh lớn: xin vé → đẩy thẳng file lên kho → máy chủ xử lý; lỗi giữa chừng thì xóa file tạm */
async function uploadLarge(t: Internal, onPct: (pct: number) => void) {
  const { file } = t;
  const res = await fetch(`${base(t)}/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, type: file.type, size: file.size }) });
  const start = (await res.json().catch(() => null)) as (PhotoStart & { error?: string }) | null;
  if (!res.ok || !start?.ticket) throw new Error(start?.error ?? t.texts.failed);
  const tk = encodeURIComponent(start.ticket);
  const progress = (sent: number) => onPct(Math.min(99, Math.round((sent / file.size) * 100)));
  const signal = new AbortController().signal;
  try {
    if (start.mode === "presigned") {
      await putWithProgress(start.uploadUrl, file, start.contentType, progress, signal).catch(() => {
        throw new Error(t.texts.network);
      });
    } else {
      await putChunks(`${start.chunkUrl}?t=${tk}`, start.chunkSize, file, progress, signal);
    }
    const fin = await fetch(`${base(t)}/finish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: start.ticket, ...t.opts }),
    });
    if (!fin.ok) throw new Error(((await fin.json().catch(() => null)) as { error?: string } | null)?.error ?? t.texts.failed);
  } catch (e) {
    await fetch(`${base(t)}/finish?t=${tk}`, { method: "DELETE" }).catch(() => undefined);
    throw e;
  }
}
