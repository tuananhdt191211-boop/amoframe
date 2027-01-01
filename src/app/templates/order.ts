import { categoryOf, type Category, type Template } from "@/templates";
import { samplePhotoOf } from "@/templates/sample-photo";

/** Mẫu đứng đầu thư viện: mỗi mẫu một màn mở, một bảng màu khác nhau để khách thấy ngay bộ sưu tập phong phú. Sửa danh sách ở đây. */
export const FRONT: readonly string[] = [
  "hong-nhung",
  "vuon-hoa",
  "long-phung",
  "chuyen-bay-do-ruou",
  "amalfi",
  "sen-trang",
  "cuachop-voi-vang",
  "dia-than-tinh-ca",
  "nhung-do",
  "thu-nga",
  "song-hy-dao",
  "nang-ly-champagne",
  "polaroid",
  "denlong-do-son",
  "qua-cau-tuyet",
  "huong-duong",
];

/**
 * Thứ tự trưng bày: nhóm đầu chọn tay, rồi lần lượt mỗi phong cách một mẫu, tránh để hai mẫu cùng màn mở hoặc cùng ảnh cưới
 * đứng gần nhau. Danh mục gốc xếp theo lúc làm nên cả chục mẫu chỉ khác màu nằm liền nhau.
 */
export function showOrder(templates: readonly Template[], front: readonly string[] = FRONT): Template[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const out = front.flatMap((id) => byId.get(id) ?? []);
  const used = new Set(out.map((t) => t.id));
  const groups = new Map<Category, Template[]>();
  for (const t of templates) {
    if (used.has(t.id)) continue;
    const c = categoryOf(t);
    groups.set(c, [...(groups.get(c) ?? []), t]);
  }
  const look = (t: Template) => t.opening;
  while (out.length < templates.length) {
    for (const [c, list] of groups) {
      if (!list.length) {
        groups.delete(c);
        continue;
      }
      const near = out.slice(-5);
      const clash = (t: Template) => near.filter((n) => look(n) === look(t)).length * 2 + near.slice(-2).filter((n) => samplePhotoOf(n) === samplePhotoOf(t)).length;
      let best = 0;
      for (let i = 1; i < list.length && clash(list[best]) > 0; i++) if (clash(list[i]) < clash(list[best])) best = i;
      out.push(...list.splice(best, 1));
    }
  }
  return out;
}
