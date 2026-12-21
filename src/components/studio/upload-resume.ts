"use client";

/**
 * Nhớ tiến độ tải ảnh lên album (localStorage, theo album): tải lại trang / mất mạng giữa chừng thì
 * chọn lại đúng các ảnh cũ, ảnh nào đã lên rồi được bỏ qua, chỉ tải tiếp phần còn lại.
 * Trình duyệt không cho trang tự mở lại file trên máy sau khi tải lại, nên người dùng vẫn phải chọn lại ảnh.
 * Dấu nhận diện một file: tên + dung lượng + ngày sửa (đủ phân biệt mà không phải đọc nội dung file).
 */

const PREFIX = "studio-upload:";
/** Lượt tải bỏ dở quá lâu thì quên đi */
const TTL = 3 * 86_400_000;

type Saved = {
  /** dấu các file đã tải xong */
  done: string[];
  /** dấu + tên các file của lượt đang tải (để báo còn bao nhiêu ảnh) */
  queue: { k: string; name: string }[];
  at: number;
};

export const fileKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

function read(albumId: string): Saved | null {
  try {
    const raw = localStorage.getItem(PREFIX + albumId);
    if (!raw) return null;
    const s = JSON.parse(raw) as Saved;
    if (!Array.isArray(s.done) || !Array.isArray(s.queue) || Date.now() - s.at > TTL) {
      localStorage.removeItem(PREFIX + albumId);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function write(albumId: string, s: Saved) {
  try {
    // Giới hạn kích thước: chỉ giữ 5.000 dấu gần nhất
    localStorage.setItem(PREFIX + albumId, JSON.stringify({ ...s, done: s.done.slice(-5000), at: Date.now() }));
  } catch {
    // hết chỗ / chế độ ẩn danh: bỏ qua, chỉ mất khả năng tải tiếp
  }
}

/** Ảnh còn dở từ lần trước (chưa tải xong), để hiện thông báo; null nếu không có */
export function pendingFromLastTime(albumId: string) {
  const s = read(albumId);
  if (!s) return null;
  const done = new Set(s.done);
  const left = s.queue.filter((q) => !done.has(q.k));
  return left.length ? { left: left.length, total: s.queue.length, names: left.slice(0, 5).map((q) => q.name) } : null;
}

/**
 * Bắt đầu một lượt: tách các file đã tải xong trong lượt còn dở trước đó (bỏ qua) và ghi lại hàng đợi.
 * Chỉ bỏ qua khi đang tải tiếp một lượt dở: lượt trước đã xong hết thì không nhớ gì (xóa ảnh rồi tải lại vẫn được).
 */
export function beginBatch(albumId: string, files: File[]) {
  const s = read(albumId);
  const done = new Set(s?.done ?? []);
  // Lượt mới gộp với hàng đợi cũ còn dở: người dùng có thể chọn lại từng phần
  const old = (s?.queue ?? []).filter((q) => !done.has(q.k));
  const keys = new Set(old.map((q) => q.k));
  const queue = [...old, ...files.filter((f) => !keys.has(fileKey(f))).map((f) => ({ k: fileKey(f), name: f.name }))];
  write(albumId, { done: [...done], queue, at: Date.now() });
  return { alreadyDone: (f: File) => done.has(fileKey(f)) };
}

/** Ghi nhận một file vừa tải xong */
export function markDone(albumId: string, file: File) {
  const s = read(albumId) ?? { done: [], queue: [], at: Date.now() };
  const k = fileKey(file);
  if (!s.done.includes(k)) s.done.push(k);
  write(albumId, s);
}

/** Hết lượt: mọi file đã lên thì quên hẳn; còn file lỗi thì giữ lại để lần sau chọn lại là tải tiếp */
export function finishBatch(albumId: string) {
  const s = read(albumId);
  if (!s) return;
  const done = new Set(s.done);
  if (s.queue.every((q) => done.has(q.k))) localStorage.removeItem(PREFIX + albumId);
}

/** Bỏ ghi nhớ lượt dở (nút "Bỏ qua" trên thông báo) */
export function forgetPending(albumId: string) {
  try {
    localStorage.removeItem(PREFIX + albumId);
  } catch {}
}
