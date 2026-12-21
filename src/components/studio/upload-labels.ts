"use client";

import { MAX_ATTEMPTS, type UploadTask } from "./upload-queue";

type Tr = (vi: string, en: string) => string;
type Row = Pick<UploadTask, "status" | "pct" | "phase" | "stalled"> & { attempt?: number };

/** Chữ trạng thái của một ảnh trong hàng đợi (màn tải ảnh và ô tiến độ nổi dùng chung) */
export function taskLabel(t: Row, tr: Tr) {
  if (t.status === "done") return tr("Xong", "Done");
  if (t.status === "skip") return tr("Đã có trong album", "Already in album");
  if (t.status === "error") return tr("Lỗi", "Error");
  if (t.status === "wait") return (t.attempt ?? 1) > 1 ? tr(`Chờ thử lại (lần ${t.attempt}/${MAX_ATTEMPTS})`, `Retrying (${t.attempt}/${MAX_ATTEMPTS})`) : tr("Đang chờ", "Waiting");
  const again = (t.attempt ?? 1) > 1 ? tr(` · lần ${t.attempt}/${MAX_ATTEMPTS}`, ` · try ${t.attempt}/${MAX_ATTEMPTS}`) : "";
  if (t.stalled) return tr("Mạng chậm, đang chờ…", "Slow network, waiting…") + again;
  if (t.phase === "server") return tr("Máy chủ đang xử lý…", "Processing…") + again;
  return tr(`Đang gửi ${t.pct ?? 0}%`, `Sending ${t.pct ?? 0}%`) + again;
}

/** Màu chữ trạng thái */
export function taskTone(t: Row) {
  if (t.status === "done") return "text-emerald-700";
  if (t.status === "error") return "text-red-600";
  if (t.status === "skip") return "text-stone-400";
  if (t.stalled) return "text-amber-600";
  if (t.status === "up") return "text-rose-600";
  return "text-stone-500";
}
