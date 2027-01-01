import { faceBounds, loadBitmap, loadEyeModel } from "@/lib/photo-qc";
import { studioMediaUrl } from "@/lib/studio-tags";

/**
 * Tìm khuôn mặt trong các ảnh sắp ghép, ngay trên trình duyệt (cùng mô hình với bộ lọc nhắm mắt, ảnh không gửi đi đâu),
 * để bố cục không cắt vào mặt. Kết quả nhớ trong trang; máy không chạy được thì trả những gì đã biết.
 */
type Face = [number, number, number, number];
const known = new Map<string, Face | undefined>();
let model: ReturnType<typeof loadEyeModel> | null = null;

export async function findFaces(ids: string[]): Promise<Map<string, Face>> {
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length) {
    try {
      model ??= loadEyeModel();
      const m = await model;
      for (const id of missing) {
        const img = await loadBitmap(studioMediaUrl(id), 640);
        known.set(id, faceBounds(m, img));
        img.close();
      }
    } catch {
      model = null;
    }
  }
  return facesKnown(ids);
}
export const facesKnown = (ids: string[]) => new Map(ids.flatMap((id) => (known.get(id) ? [[id, known.get(id)!] as const] : [])));
