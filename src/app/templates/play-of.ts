import type { Template } from "@/templates";
import { PHOTO_OPENINGS, type PhotoOpeningSpec } from "@/templates/photo-openings";
import { isScene } from "@/templates/shot-kinds";

/** Cách thẻ mở ra khi rê chuột / cuộn tới (CardPlayer đọc): phim mở thật của mẫu, hoặc màn mở rẽ đôi để lộ mặt trong */
export function playOf(t: Template): { "data-film"?: string; "data-inside"?: string } {
  const film = t.photoOpening && (PHOTO_OPENINGS[t.photoOpening] as PhotoOpeningSpec).video;
  if (film) return { "data-film": film };
  return isScene(t.opening) ? { "data-inside": `/thiep-mau/${t.id}-trong.webp` } : {};
}
