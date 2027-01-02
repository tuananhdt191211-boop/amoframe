"use client";

import { STUDIO_DIRECT_UPLOAD_BYTES, STUDIO_LIMITS } from "@/lib/studio-tags";
import { Aborted, putChunks, putWithProgress } from "@/lib/video-upload-client";
import { dropToken } from "./drive-picker";
import { beginBatch, finishBatch, forgetPending, markDone } from "./upload-resume";

/**
 * Hàng đợi tải ảnh Studio chạy ngầm: sống ở cấp module (không thuộc component nào), nên thợ bấm tải lên rồi
 * đi sang trang khác trong web (chuyển trang phía client) ảnh vẫn tiếp tục lên; ô tiến độ nổi (UploadDock) theo dõi.
 * Đóng tab / tải lại trang thì dừng (trình duyệt không cho chạy tiếp), phần còn lại tải tiếp nhờ upload-resume.
 *
 * Ba ảnh tải cùng lúc (PARALLEL). Ảnh nhập từ Google Drive cũng xếp ở đây: trình duyệt chỉ nhờ máy chủ tải từng ảnh.
 * Mỗi ảnh có phần trăm (cả ảnh nhỏ, gửi bằng XHR) và hai pha: "send" (đang gửi) → "server" (máy chủ đang xử lý).
 * Canh treo: STALL_MS không nhích thì báo "mạng chậm"; quá ABORT_MS (pha xử lý: ABORT_SERVER_MS) thì hủy và tự thử lại,
 * tối đa MAX_ATTEMPTS lần rồi mới báo lỗi; ảnh lỗi bấm "Thử lại" được. Mất mạng thì tạm dừng, có mạng lại tự chạy tiếp.
 * Trong lúc tải: giữ màn hình sáng (Wake Lock), hỏi lại trước khi rời trang; xong mà tab đang ẩn thì báo bằng thông báo.
 */

export type UploadOptions = {
  keepOriginal: boolean;
  showOnFeed: boolean;
  caption: string;
  artwork: { medium: string; dimensions: string; year: string; status: string };
  /** Khi thay bản đã chỉnh: giữ bản cũ làm ảnh "trước khi chỉnh" */
  keepBefore?: boolean;
};

/** Một ảnh cần đưa lên: file trên máy (replaceId = thay file của ảnh đang có), hoặc ảnh Google Drive do máy chủ tự tải */
export type UploadSource = { file: File; replaceId?: string } | { drive: { id: string; name: string; size: number; resourceKey?: string }; token?: string };

export type TaskStatus = "wait" | "up" | "done" | "skip" | "error";

export type UploadTask = {
  id: number;
  albumId: string;
  albumTitle: string;
  name: string;
  status: TaskStatus;
  pct?: number;
  error?: string;
  /** Khi đang tải: "send" = đang gửi ảnh, "server" = đã gửi xong, máy chủ đang xử lý */
  phase?: "send" | "server";
  /** Lâu không nhích (mạng chậm / treo) */
  stalled?: boolean;
  /** Lần thử hiện tại (1 = lần đầu) */
  attempt: number;
};

/** Lời báo lỗi theo ngôn ngữ người dùng, truyền vào lúc xếp hàng (module này không gọi được hook dịch) */
export type UploadTexts = {
  failed: string;
  tooBig: string;
  network: string;
  overMax: string;
  stuck: string;
  driveExpired: string;
  doneTitle: string;
  doneBody: (n: number, album: string) => string;
};

type Internal = UploadTask & { src: UploadSource; opts: UploadOptions; texts: UploadTexts; ctrl?: AbortController; tick: number };

const MAX_BYTES = STUDIO_LIMITS.MAX_FILE_BYTES;
export const STALL_MS = 30_000;
const ABORT_MS = 120_000;
const ABORT_SERVER_MS = 180_000;
export const MAX_ATTEMPTS = 3;
/** Số ảnh tải cùng lúc */
const PARALLEL = 3;

let tasks: Internal[] = [];
let snapshot: UploadTask[] = [];
let offline = false;
let seq = 0;
let workers = 0;
const listeners = new Set<() => void>();
const albumDone = new Map<string, Set<() => void>>();

function emit() {
  snapshot = tasks.map((t) => ({
    id: t.id,
    albumId: t.albumId,
    albumTitle: t.albumTitle,
    name: t.name,
    status: t.status,
    pct: t.pct,
    error: t.error,
    phase: t.phase,
    stalled: t.stalled,
    attempt: t.attempt,
  }));
  listeners.forEach((l) => l());
}

export function subscribeUploads(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export const getUploads = () => snapshot;
const EMPTY: UploadTask[] = [];
export const getUploadsServer = () => EMPTY;
/** Đang mất mạng trong lúc có ảnh chờ tải */
export const getOffline = () => offline;
export const getOfflineServer = () => false;

/** Trang album đăng ký để tự làm mới danh sách ảnh khi một ảnh của album vừa lên xong */
export function onAlbumUploaded(albumId: string, cb: () => void) {
  const set = albumDone.get(albumId) ?? new Set();
  set.add(cb);
  albumDone.set(albumId, set);
  return () => set.delete(cb);
}

function patch(t: Internal, p: Partial<Internal>) {
  Object.assign(t, p);
  emit();
}

/** Có nhích (gửi thêm byte / đổi pha): ghi lại mốc để canh treo */
function progress(t: Internal, p: Partial<Internal>) {
  patch(t, { ...p, tick: Date.now(), stalled: false });
}

/** Xếp các file vào hàng đợi (ảnh đã lên trong lượt còn dở trước đó được bỏ qua) và chạy nếu đang rảnh */
export function enqueueUploads(albumId: string, albumTitle: string, sources: UploadSource[], opts: UploadOptions, texts: UploadTexts) {
  // Lượt mới của cùng album: bỏ các dòng đã xong của lượt trước cho gọn
  tasks = tasks.filter((t) => !(t.albumId === albumId && (t.status === "done" || t.status === "skip" || t.status === "error")));
  const files = sources.flatMap((s) => ("file" in s ? [s.file] : []));
  const batch = files.length ? beginBatch(albumId, files) : null;
  const queuedDrive = new Set(tasks.flatMap((t) => (t.albumId === albumId && "drive" in t.src ? [t.src.drive.id] : [])));
  for (const src of sources) {
    // Ảnh Drive đang nằm trong hàng đợi: bấm nhập lần nữa không nhập đôi
    if ("drive" in src && queuedDrive.has(src.drive.id)) continue;
    const skip = "file" in src && !!batch?.alreadyDone(src.file);
    tasks.push({ id: ++seq, albumId, albumTitle, name: "file" in src ? src.file.name : src.drive.name, src, opts, texts, status: skip ? "skip" : "wait", attempt: 1, tick: 0 });
  }
  emit();
  run();
}

/** Dừng: bỏ các ảnh chưa tới lượt (ảnh đang gửi dở vẫn gửi nốt) */
export function cancelWaiting(albumId?: string) {
  const dropped = tasks.filter((t) => t.status === "wait" && (!albumId || t.albumId === albumId));
  tasks = tasks.filter((t) => !dropped.includes(t));
  // Chủ động dừng thì lần sau không nhắc "còn ảnh chưa xong"
  for (const id of new Set(dropped.map((t) => t.albumId))) forgetPending(id);
  emit();
}

/** Thử lại các ảnh lỗi (của một album, hoặc tất cả) */
export function retryFailed(albumId?: string) {
  for (const t of tasks) {
    if (t.status === "error" && (!albumId || t.albumId === albumId)) Object.assign(t, { status: "wait", error: undefined, pct: undefined, attempt: 1 });
  }
  emit();
  run();
}

/** Ẩn các dòng đã xong / lỗi (nút "Đóng" của ô tiến độ) */
export function clearFinished() {
  tasks = tasks.filter((t) => t.status === "wait" || t.status === "up");
  emit();
}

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
  if (workers && document.visibilityState === "visible") void keepAwake();
};
const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();

let wakeUp: (() => void)[] = [];
const onOnline = () => {
  offline = false;
  emit();
  wakeUp.forEach((r) => r());
  wakeUp = [];
};
const onOffline = () => {
  offline = true;
  emit();
};

/** Canh treo: chạy mỗi 3 giây khi có ảnh đang tải */
function watchdog() {
  if (offline) return;
  for (const t of tasks) {
    if (t.status !== "up") continue;
    const idle = Date.now() - t.tick;
    if (idle > STALL_MS && !t.stalled) patch(t, { stalled: true });
    if (idle > (t.phase === "server" ? ABORT_SERVER_MS : ABORT_MS)) t.ctrl?.abort();
  }
}

type Finished = Map<string, { title: string; n: number; texts: UploadTexts }>;
let finished: Finished = new Map();
let dog: ReturnType<typeof setInterval> | undefined;

/** Mở thêm luồng tải cho tới PARALLEL, chừng nào còn ảnh chờ */
function run() {
  if (!workers && tasks.some((t) => t.status === "wait")) {
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    dog = setInterval(watchdog, 3000);
    void keepAwake();
  }
  while (workers < PARALLEL && tasks.some((t) => t.status === "wait")) {
    workers++;
    void worker().finally(() => {
      workers--;
      if (!workers) void stop();
    });
    // Mất mạng: một luồng đứng chờ là đủ, có mạng lại nó gọi thêm
    if (!navigator.onLine) break;
  }
}

async function stop() {
  clearInterval(dog);
  window.removeEventListener("beforeunload", onLeave);
  window.removeEventListener("online", onOnline);
  window.removeEventListener("offline", onOffline);
  document.removeEventListener("visibilitychange", onVisible);
  const lock = wakeLock;
  const result = finished;
  wakeLock = null;
  finished = new Map();
  await lock?.release().catch(() => {});
  await announce(result);
}

async function worker() {
  for (;;) {
    // Mất mạng: chờ có mạng lại rồi chạy tiếp (không tính là lỗi)
    if (!navigator.onLine) {
      onOffline();
      await new Promise<void>((r) => wakeUp.push(r));
      run();
    }
    const t = tasks.find((x) => x.status === "wait");
    if (!t) return;
    await send(t);
    // Hết ảnh chờ của album này: chốt lượt (quên tiến độ nếu đã lên hết), xếp ảnh mới vào đúng chỗ
    if (!tasks.some((x) => x.albumId === t.albumId && (x.status === "wait" || x.status === "up"))) {
      finishBatch(t.albumId);
      if (finished.has(t.albumId)) {
        await fetch(`/api/studio/albums/${t.albumId}/arrange`, { method: "POST" }).catch(() => undefined);
        albumDone.get(t.albumId)?.forEach((cb) => cb());
      }
    }
  }
}

async function send(t: Internal) {
  const ctrl = new AbortController();
  progress(t, { status: "up", phase: "send", pct: 0, error: undefined, ctrl });
  const end = { pct: undefined, phase: undefined, stalled: false, ctrl: undefined };
  try {
    let skipped = false;
    if ("drive" in t.src) skipped = await importDrive(t, t.src, ctrl.signal);
    else {
      const { file } = t.src;
      if (file.size > MAX_BYTES) throw new Error(t.texts.overMax);
      if (file.size > STUDIO_DIRECT_UPLOAD_BYTES) await uploadLarge(t, file, t.src.replaceId, ctrl.signal);
      else await uploadSmall(t, file, t.src.replaceId, ctrl.signal);
      markDone(t.albumId, file);
    }
    patch(t, { ...end, status: skipped ? "skip" : "done" });
    if (skipped) return;
    const f = finished.get(t.albumId) ?? { title: t.albumTitle, n: 0, texts: t.texts };
    f.n++;
    finished.set(t.albumId, f);
    albumDone.get(t.albumId)?.forEach((cb) => cb());
  } catch (e) {
    const stuck = ctrl.signal.aborted;
    const netFail = stuck || !navigator.onLine || (e instanceof Error && e.message === t.texts.network);
    // Đã gửi xong và máy chủ đang xử lý mà treo: có thể ảnh đã lên rồi, không tự gửi lại (tránh trùng); thợ bấm "Thử lại" nếu thiếu.
    // Ảnh Drive thì gửi lại được: máy chủ nhận ra ảnh đã nhập và bỏ qua.
    if (netFail && (t.phase !== "server" || "drive" in t.src) && t.attempt < MAX_ATTEMPTS) {
      patch(t, { ...end, status: "wait", attempt: t.attempt + 1 });
    } else {
      patch(t, { ...end, status: "error", error: stuck ? t.texts.stuck : e instanceof Error && !(e instanceof Aborted) ? e.message : t.texts.failed });
    }
  }
}

/** Tải xong lúc thợ đang ở app khác / tab khác: báo bằng thông báo (nếu đã cho phép) */
async function announce(result: Finished) {
  if (document.visibilityState !== "hidden" || !("Notification" in window) || Notification.permission !== "granted") return;
  for (const [albumId, f] of result) {
    const reg = await navigator.serviceWorker?.getRegistration("/").catch(() => undefined);
    const opts = { body: f.texts.doneBody(f.n, f.title), tag: `upload-${albumId}`, data: { url: `/dashboard/studio/${albumId}` }, icon: "/app/thiep-192.png", badge: "/app/badge-96.png" };
    if (reg) await reg.showNotification(f.texts.doneTitle, opts).catch(() => {});
    else new Notification(f.texts.doneTitle, opts);
  }
}

/** Ảnh Google Drive: máy chủ tải thẳng từ Google, không qua máy của thợ. Trả true khi ảnh đã có trong album */
async function importDrive(t: Internal, src: Extract<UploadSource, { drive: unknown }>, signal: AbortSignal) {
  progress(t, { phase: "server", pct: 50 });
  const res = await fetch(`/api/studio/albums/${t.albumId}/drive`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileId: src.drive.id, size: src.drive.size, resourceKey: src.drive.resourceKey, token: src.token, ...t.opts }),
    signal,
  }).catch((e) => {
    throw signal.aborted ? e : new Error(t.texts.network);
  });
  const data = (await res.json().catch(() => null)) as { error?: string; skipped?: boolean } | null;
  if (res.status === 401 && src.token) {
    // Phiên Google hết hạn: các ảnh còn lại dùng cùng phiên cũng sẽ lỗi, báo luôn một lần
    dropToken();
    for (const x of tasks) if (x.status === "wait" && "drive" in x.src && x.src.token === src.token) Object.assign(x, { status: "error", error: t.texts.driveExpired });
    throw new Error(t.texts.driveExpired);
  }
  if (!res.ok) throw new Error(data?.error ?? t.texts.failed);
  return !!data?.skipped;
}

function base(t: Internal) {
  return `/api/studio/albums/${t.albumId}/media`;
}

const pctOf = (sent: number, total: number) => Math.min(99, Math.round((sent / Math.max(1, total)) * 100));

/** Ảnh ≤ 4MB: một request (XHR để có phần trăm và hủy được khi treo) */
function uploadSmall(t: Internal, file: File, replaceId: string | undefined, signal: AbortSignal) {
  const body = new FormData();
  body.append("file", file);
  if (replaceId) body.append("replaceId", replaceId);
  if (replaceId && t.opts.keepBefore) body.append("keepBefore", "true");
  body.append("keepOriginal", t.opts.keepOriginal ? "true" : "false");
  body.append("showOnFeed", t.opts.showOnFeed ? "true" : "false");
  if (t.opts.caption) body.append("caption", t.opts.caption);
  for (const [k, v] of Object.entries(t.opts.artwork)) if (v) body.append(k, v);
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", base(t));
    xhr.upload.onprogress = (e) => progress(t, { pct: pctOf(e.loaded, e.total || file.size) });
    // Gửi xong phần thân: máy chủ đang đổi cỡ ảnh, đọc EXIF…
    xhr.upload.onload = () => progress(t, { pct: 99, phase: "server" });
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      if (xhr.status === 413) return reject(new Error(t.texts.tooBig));
      let msg = t.texts.failed;
      try {
        msg = (JSON.parse(xhr.responseText) as { error?: string }).error ?? msg;
      } catch {}
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error(t.texts.network));
    xhr.onabort = () => reject(new Aborted());
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

type PhotoStart =
  | { ticket: string; mode: "presigned"; uploadUrl: string; contentType: string }
  | { ticket: string; mode: "chunks"; chunkUrl: string; chunkSize: number };

/** Ảnh lớn: xin vé → đẩy thẳng file lên kho → máy chủ xử lý; lỗi giữa chừng thì xóa file tạm */
async function uploadLarge(t: Internal, file: File, replaceId: string | undefined, signal: AbortSignal) {
  const res = await fetch(`${base(t)}/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, type: file.type, size: file.size }), signal }).catch((e) => {
    throw signal.aborted ? e : new Error(t.texts.network);
  });
  const start = (await res.json().catch(() => null)) as (PhotoStart & { error?: string }) | null;
  if (!res.ok || !start?.ticket) throw new Error(start?.error ?? t.texts.failed);
  const tk = encodeURIComponent(start.ticket);
  const onSent = (sent: number) => progress(t, { pct: pctOf(sent, file.size) });
  try {
    if (start.mode === "presigned") {
      await putWithProgress(start.uploadUrl, file, start.contentType, onSent, signal).catch((e) => {
        throw e instanceof Aborted ? e : new Error(t.texts.network);
      });
    } else {
      await putChunks(`${start.chunkUrl}?t=${tk}`, start.chunkSize, file, onSent, signal);
    }
    progress(t, { pct: 99, phase: "server" });
    const fin = await fetch(`${base(t)}/finish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: start.ticket, ...t.opts, replaceId }),
      signal,
    }).catch((e) => {
      throw signal.aborted ? e : new Error(t.texts.network);
    });
    if (!fin.ok) throw new Error(((await fin.json().catch(() => null)) as { error?: string } | null)?.error ?? t.texts.failed);
  } catch (e) {
    await fetch(`${base(t)}/finish?t=${tk}`, { method: "DELETE" }).catch(() => undefined);
    throw e;
  }
}
