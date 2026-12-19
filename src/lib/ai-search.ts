import "server-only";
import { aiJson, type AiConfig } from "./ai";
import { FOCUS, PROVINCES, plainText, provinceInText } from "./vendors";

/*
 * Tìm Studio cưới bằng câu hỏi ("studio chụp ngoại cảnh ở Đà Lạt, đánh giá cao").
 * AI chỉ DỊCH câu hỏi thành bộ lọc sẵn có của /vendors (muc, kieu, tinh, sx, sao, mo), không tự bịa kết quả.
 * Luôn có bộ đọc từ khóa (heuristicSearch) làm nền: AI tắt, hết lượt hay lỗi thì trang vẫn lọc được.
 */

export type SearchIntent = {
  muc?: string;
  kieu?: string;
  tinh?: string;
  sx?: "sao" | "nhieu" | "gan";
  sao?: 4 | 4.5;
  mo?: boolean;
  /** Khách muốn "gần tôi" (cần định vị trình duyệt) */
  near?: boolean;
};

const has = (t: string, ...words: string[]) => words.some((w) => t.includes(` ${w} `));

/** Đọc từ khóa (không dấu); đủ cho phần lớn câu hỏi ngắn */
export function heuristicSearch(q: string): SearchIntent {
  const t = plainText(q);
  const out: SearchIntent = {};

  if (has(t, "vest", "com le", "comle", "chu re", "suit", "tuxedo")) out.muc = "vest";
  else if (has(t, "vay", "dam cuoi", "co dau", "ao dai", "dress", "vay cuoi")) out.muc = "vay-cuoi";
  else if (has(t, "chup", "anh", "studio", "quay", "phim", "video", "phong su", "ngoai canh", "pre wedding", "prewedding", "album", "nhiep anh", "photographer"))
    out.muc = "studio";

  if (out.muc === "studio") {
    if (has(t, "phim truong", "trong studio", "album")) out.kieu = "album";
    else if (has(t, "quay", "quay phim", "video", "film", "phim cuoi", "clip")) out.kieu = "quay-phim";
    else if (has(t, "phong su", "tiec cuoi", "ngay cuoi", "le cuoi")) out.kieu = "phong-su";
    else if (has(t, "ngoai canh", "pre wedding", "prewedding", "da ngoai", "bien", "ngoai troi")) out.kieu = "ngoai-canh";
  } else if (out.muc === "vay-cuoi") {
    if (has(t, "ao dai")) out.kieu = "ao-dai";
    else if (has(t, "may", "thiet ke", "dat may", "may do")) out.kieu = "may";
    else if (has(t, "thue", "cho thue")) out.kieu = "thue";
  } else if (out.muc === "vest") {
    if (has(t, "may", "may do", "dat may")) out.kieu = "may";
    else if (has(t, "thue", "cho thue")) out.kieu = "thue";
  }

  const tinh = provinceInText(q);
  if (tinh) out.tinh = tinh;
  if (has(t, "gan", "gan day", "gan toi", "gan nha", "quanh day", "xung quanh")) out.near = true;

  if (/4[.,]5/.test(q)) out.sao = 4.5;
  else if (has(t, "4 sao", "tren 4", "4 sao tro len")) out.sao = 4;
  if (has(t, "nhieu danh gia", "dong khach", "noi tieng", "nhieu nguoi")) out.sx = "nhieu";
  else if (has(t, "danh gia cao", "uy tin", "tot nhat", "xin", "chat luong", "review tot")) out.sx = "sao";
  if (has(t, "dang mo", "mo cua", "bay gio", "luc nay", "hom nay")) out.mo = true;
  return out;
}

/** Giữ lại đúng các giá trị bộ lọc hợp lệ (model miễn phí đôi khi trả giá trị lạ) */
export function sanitizeIntent(raw: unknown): SearchIntent {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: SearchIntent = {};
  const focus = FOCUS.find((f) => f.value === o.muc);
  if (focus) {
    out.muc = focus.value;
    const kind = focus.kinds.find((k) => k.value && k.value === o.kieu);
    if (kind) out.kieu = kind.value;
  }
  if (PROVINCES.some((p) => p.value === o.tinh)) out.tinh = String(o.tinh);
  if (o.sx === "sao" || o.sx === "nhieu" || o.sx === "gan") out.sx = o.sx;
  const sao = Number(o.sao);
  if (sao === 4 || sao === 4.5) out.sao = sao;
  if (o.mo === true) out.mo = true;
  if (o.near === true) out.near = true;
  return out;
}

const SYSTEM = `Bạn chuyển câu tìm kiếm tiếng Việt của khách thành bộ lọc cho trang tìm studio cưới, tiệm váy cưới, tiệm vest chú rể ở Việt Nam.
Chỉ trả về một object JSON với các khóa sau (bỏ khóa nào không chắc chắn):
- "muc": một trong ${FOCUS.map((f) => `"${f.value}" (${f.label})`).join(", ")}
- "kieu": loại dịch vụ thuộc đúng "muc" đã chọn: ${FOCUS.map((f) => `${f.value} → ${f.kinds.filter((k) => k.value).map((k) => `"${k.value}" (${k.label})`).join(", ")}`).join("; ")}
- "tinh": mã tỉnh/thành (34 tỉnh sau sáp nhập 1/7/2025; địa danh cũ như Đà Lạt → "lam-dong", Hội An → "da-nang", Nha Trang → "khanh-hoa", Sài Gòn → "ho-chi-minh", Phú Quốc → "an-giang", Hạ Long → "quang-ninh", Sa Pa → "lao-cai", Quy Nhơn → "gia-lai"): ${PROVINCES.map((p) => `"${p.value}"`).join(", ")}
- "near": true nếu khách muốn tìm gần vị trí của họ ("gần đây", "gần tôi", "quanh nhà")
- "sx": "sao" (khách muốn đánh giá cao, uy tín, tốt nhất), "nhieu" (nhiều đánh giá, nổi tiếng, đông khách)
- "sao": 4 hoặc 4.5 nếu khách đòi số sao tối thiểu
- "mo": true nếu khách muốn chỗ đang mở cửa lúc này
Không thêm khóa khác, không giải thích.`;

/*
 * Nhớ câu trả lời theo câu hỏi đã chuẩn hóa + AI chính (1 tuần, tối đa 2000 câu, trong bộ nhớ tiến trình):
 * câu lặp lại không tốn thêm lượt gọi. Không dùng "use cache" vì lỗi ném ra trong đó bị Next bọc lại
 * (mất mã lỗi như 429 "hết lượt") và chỉ câu trả lời thành công mới được nhớ.
 */
const MEMO_MS = 7 * 86_400_000;
const g = globalThis as typeof globalThis & { __aiSearchMemo?: Map<string, { at: number; intent: SearchIntent }> };
const memo = (g.__aiSearchMemo ??= new Map());

/** Hỏi AI đọc câu tìm kiếm thành bộ lọc. Lỗi (AiError) ném ra cho route chọn câu báo phù hợp. */
export async function aiSearchIntent(q: string, cfg: AiConfig): Promise<SearchIntent> {
  const key = `${cfg.baseUrl}|${cfg.model}|${q}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < MEMO_MS) return hit.intent;
  const intent = await askAi(q, cfg);
  if (memo.size >= 2000) memo.delete(memo.keys().next().value!);
  memo.set(key, { at: Date.now(), intent });
  return intent;
}

async function askAi(q: string, cfg: AiConfig): Promise<SearchIntent> {
  const raw = await aiJson(
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: "studio chụp ngoại cảnh đà lạt uy tín" },
      { role: "assistant", content: '{"muc":"studio","kieu":"ngoai-canh","tinh":"lam-dong","sx":"sao"}' },
      { role: "user", content: "thuê vest cưới gần đây đang mở cửa" },
      { role: "assistant", content: '{"muc":"vest","kieu":"thue","near":true,"mo":true}' },
      { role: "user", content: q },
    ],
    { config: cfg, maxTokens: 200, timeoutMs: 20_000 },
  );
  return sanitizeIntent(raw);
}

/** Chuẩn hóa câu hỏi làm khóa cache: bỏ khoảng trắng thừa, chữ thường */
export const normalizeQuery = (q: string) => q.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 200);
