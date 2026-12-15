/** Kiểu dữ liệu bài nhạc dùng được ở cả server lẫn client (Trạm phát nhạc, form chọn nhạc). */

/** Bài trong danh sách phát của thiệp */
export type PlayerTrack = { id: string; title: string; artist: string | null; src: string };

/** Bài trong form chọn nhạc: từ kho chung hoặc nhạc riêng (own) của thiệp; jamendoId = bài phát thẳng từ Jamendo */
export type PickerTrack = PlayerTrack & { category: string | null; own: boolean; jamendoId?: string };

/** Kết quả tìm nhạc Jamendo gửi về trình duyệt (GET /api/nhac/jamendo) */
export type JamendoResult = {
  jamendoId: string;
  title: string;
  artist: string;
  duration: number;
  audioUrl: string;
  coverUrl: string | null;
  licenseUrl: string | null;
};

/** 185 -> "3:05" */
export function formatDuration(sec: number) {
  if (!sec) return "";
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export const MUSIC_ACCEPT = "audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,.mp3,.m4a,.aac,.ogg,.wav";
export const MAX_MUSIC_MB = 25;

/** "01. Ten-bai_hat (Official).mp3" -> "Ten bai hat (Official)" */
export function titleFromFilename(name: string) {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replace(/^\s*\d{1,3}[\s.\-_]+/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (base || "Bài nhạc").slice(0, 120);
}
