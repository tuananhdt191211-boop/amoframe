/**
 * Chia thông báo giữa hai app: Amoframe Studio (PushSubscription.app = "studio") chỉ nhận tin công việc của Studio,
 * bấm vào mở đúng màn trong app. File thuần, không import gì của server.
 */
import type { PushType } from "./push-types";

/** Loại tin hiện trong cài đặt của app Studio. "plan" chung với hạn thiệp nên lọc thêm theo đường dẫn */
export const STUDIO_PUSH_TYPES = ["booking", "proof", "film", "contract", "print", "review", "albumView", "follow", "plan"] as const satisfies readonly PushType[];

export const isStudioPush = (type: PushType, url = "") => (type === "plan" ? url.startsWith("/dashboard/studio") : (STUDIO_PUSH_TYPES as readonly string[]).includes(type));

type Sub = { userId: string; app: string | null; device: string | null };

/**
 * Máy nào nhận tin này. Một điện thoại cài cả hai app có hai địa chỉ nhận: tin của Studio chỉ hiện ở app Studio,
 * không hiện hai lần. Máy khác (vd máy tính chỉ mở web) vẫn nhận như cũ.
 */
export function routePush<S extends Sub>(subs: S[], type: PushType, url?: string): S[] {
  if (!isStudioPush(type, url)) return subs.filter((s) => s.app !== "studio");
  const key = (s: Sub) => `${s.userId}|${s.device}`;
  const inStudio = new Set(subs.filter((s) => s.app === "studio").map(key));
  return subs.filter((s) => s.app === "studio" || !inStudio.has(key(s)));
}

const APP = "/studio-app";

/** Trang quản lý trên web → màn tương ứng trong app Studio. Trang app chưa có thì giữ nguyên, mở bằng trình duyệt */
export function studioAppUrl(url = "/dashboard/studio"): string {
  const u = new URL(url, "https://x");
  const m = /^\/dashboard\/studio(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(u.pathname);
  if (!m) return url;
  const [, a, b] = m;
  if (!a) return APP;
  if (a === "calendar") {
    if (b) return `${APP}/booking/${b}`;
    const day = u.searchParams.get("ngay");
    return `${APP}/calendar${day ? `?day=${day}` : ""}`;
  }
  if (a === "contracts") return b ? `${APP}/contract/${b}` : `${APP}/contracts`;
  if (a === "clients") return b ? `${APP}/client/${b}` : `${APP}/clients`;
  if (a === "prints") return b ? `${APP}/print/${b}` : `${APP}/prints`;
  if (a === "finance") return `${APP}/money`;
  if (a === "reviews") return `${APP}/reviews`;
  // Duyệt phim, mua dung lượng, tên miền và mục đã lưu nằm trên web
  if (a === "films" || a === "plan" || a === "domain" || a === "saved") return url;
  return `${APP}/album/${a}${u.hash === "#anh-khach-chon" ? "?tab=picks" : ""}`;
}
