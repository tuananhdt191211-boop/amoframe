import type { Template } from "./index";
import { lightness } from "./palette";

/**
 * Ảnh bìa minh họa của một mẫu (ảnh trong public/mau, nguồn ở CREDITS.md), dùng chung cho ảnh thu nhỏ
 * (TemplateThumb) và trang xem thử, để thẻ trong bộ sưu tập và thiệp mở ra khớp nhau.
 * Mỗi mẫu cố định một ảnh (chọn theo id), các mẫu cạnh nhau ra ảnh khác nhau nên lưới không lặp một tấm.
 * Mẫu truyền thống luôn dùng ảnh áo dài đỏ; mẫu nền tối có ảnh nhẫn cưới, mẫu nền sáng có hoa cưới, thư tay.
 * Thêm ảnh: bỏ `{tên}-sm.webp` + `{tên}-lg.webp` vào public/mau, khai báo ở SAMPLE_PHOTOS (src/app/templates/TemplateFrame.tsx) rồi thêm vào nhóm dưới.
 */
export type SamplePhotoId = "red" | "bouquet" | "letter" | "rings" | "roses" | "tea" | "aodai" | "hoa" | "quat" | "thu" | "nhanhoa";

const TRADITIONAL = new Set<Template["layout"]>(["oriental", "songhy", "hyred", "kham"]);
// Ảnh có người (áo dài trắng, đỏ) lặp lại để xuất hiện nhiều hơn ảnh chi tiết. Chỉ dùng ảnh dọc: ảnh ngang để lộ hai dải mờ trong khung vòm
const LIGHT: SamplePhotoId[] = ["aodai", "bouquet", "red", "letter", "aodai", "nhanhoa", "hoa"];
const DARK: SamplePhotoId[] = ["aodai", "rings", "red", "quat", "aodai"];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function samplePhotoOf(t: Pick<Template, "id" | "layout" | "colors" | "sample">): SamplePhotoId {
  if (t.sample) return t.sample;
  if (TRADITIONAL.has(t.layout)) return "red";
  const pool = lightness(t.colors.bg) < 0.4 ? DARK : LIGHT;
  return pool[hash(t.id) % pool.length];
}
