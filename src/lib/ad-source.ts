/*
 * Nguồn quảng cáo của người xem: "nguồn" hoặc "nguồn/chiến-dịch", vd "facebook/tet-2027". Dùng chung trình duyệt và máy chủ.
 *
 * Link quảng cáo gắn ?utm_source=facebook&utm_campaign=tet-2027. PageBeacon đọc thẻ trên địa chỉ rồi gửi nhãn (không gửi mã
 * fbclid / gclid) về /api/thong-ke: máy chủ cộng một lượt bấm và đặt cookie AD_COOKIE. Người đó đăng ký trong AD_DAYS ngày
 * thì nhãn được ghi vào User.adSource, từ đó tính được ai đăng ký, ai mua ở /admin/analytics.
 */

export const AD_COOKIE = "nguon";
export const AD_DAYS = 30;
/** Tham số mang nguồn sang trình duyệt khác (link "mở bằng Safari / Chrome"): nhớ nguồn nhưng không tính thêm lượt bấm */
export const AD_CARRY = "nguon";

const ALIAS: Record<string, string> = { fb: "facebook", "facebook-com": "facebook", ig: "instagram", "google-ads": "google", adwords: "google" };
const LABEL_RE = /^[a-z0-9-]{1,30}(?:\/[a-z0-9-]{1,40})?$/;

/** Mã mà nền tảng tự gắn vào link khi link không có utm_source. Facebook gắn fbclid cho cả bài đăng thường, không riêng quảng cáo. */
const CLICK_IDS: [string, string][] = [
  ["gclid", "google"],
  ["gbraid", "google"],
  ["wbraid", "google"],
  ["ttclid", "tiktok"],
  ["fbclid", "facebook"],
];

/** "Tết 2027" → "tet-2027" (không dùng slugify: slug.ts kéo node:crypto vào trình duyệt) */
const part = (v: string | null, max: number) =>
  (v ?? "")
    .slice(0, 200)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, max)
    .replace(/-+$/, "");

/** Nhãn hợp lệ thì trả nguyên, còn lại null (giá trị từ trình duyệt gửi lên hoặc từ cookie) */
export const cleanAdSource = (v: unknown): string | null => (typeof v === "string" && LABEL_RE.test(v) ? v : null);

/** Trang của cặp đôi / Studio gửi cho khách của họ: khách tới đây không phải do quảng cáo của trang web */
const GUEST_PAGES = new Set(["invite", "slideshow", "contract", "studio", "admin"]);

/** Nguồn trên địa chỉ đang mở; carried = mang từ trình duyệt khác sang, không tính lượt bấm. null nếu không có thẻ nào */
export function adSourceFrom(path: string, search: string): { label: string; carried: boolean } | null {
  const seg = path.split("/").filter(Boolean);
  if (GUEST_PAGES.has(seg[0] === "en" ? seg[1] : seg[0])) return null;
  const q = new URLSearchParams(search);
  const carried = cleanAdSource(q.get(AD_CARRY));
  if (carried) return { label: carried, carried: true };
  const raw = part(q.get("utm_source"), 30);
  const source = raw ? (ALIAS[raw] ?? raw) : CLICK_IDS.find(([k]) => q.has(k))?.[1];
  if (!source) return null;
  const campaign = part(q.get("utm_campaign"), 40);
  return { label: campaign ? `${source}/${campaign}` : source, carried: false };
}

/** Tách nhãn để hiển thị */
export function splitAdSource(label: string) {
  const [source, campaign = null] = label.split("/");
  return { source, campaign };
}
