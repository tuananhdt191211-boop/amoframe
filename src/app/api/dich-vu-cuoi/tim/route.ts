import { AiError, aiConfig } from "@/lib/ai";
import { aiSearchIntent, heuristicSearch, normalizeQuery, type SearchIntent } from "@/lib/ai-search";
import { clientIp, hit } from "@/lib/rate-limit";
import { inVietnam } from "@/lib/vendors";

/**
 * Ô "Tìm bằng câu hỏi" ở /vendors (form GET). Đọc câu hỏi thành bộ lọc rồi chuyển hướng về trang
 * danh sách với các tham số đó + ?hoi= để trang hiện lại câu hỏi. Bộ đọc từ khóa luôn chạy; AI (nếu admin bật)
 * bổ sung/ghi đè. Giới hạn 20 lượt AI / 10 phút mỗi IP, vượt thì chỉ dùng bộ đọc từ khóa.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const raw = (url.searchParams.get("q") ?? "").slice(0, 200).trim();
  const target = new URL("/vendors", url);
  if (!raw) return Response.redirect(target, 303);

  const q = normalizeQuery(raw);
  let intent: SearchIntent = heuristicSearch(q);
  let via: "ai" | "tu-khoa" = "tu-khoa";
  const cfg = await aiConfig();
  // Lý do không dùng được AI (hiện dưới ô tìm kiếm): gioi-han = vượt lượt/IP, het-luot = nhà cung cấp hết lượt, loi = lỗi khác
  let aiFail: "gioi-han" | "het-luot" | "loi" | null = null;
  if (cfg && !hit(`ai-search:${await clientIp()}`, 20, 10 * 60_000)) aiFail = "gioi-han";
  else if (cfg) {
    try {
      const ai = await aiSearchIntent(q, cfg);
      // Khóa AI không nhắc tới thì giữ kết quả từ khóa; "kieu" chỉ hợp lệ khi cùng "muc"
      const muc = ai.muc ?? intent.muc;
      const kieu = ai.muc && ai.muc !== intent.muc ? ai.kieu : (ai.kieu ?? intent.kieu);
      intent = { ...intent, ...ai, muc, kieu };
      via = "ai";
    } catch (err) {
      console.error("AI search:", err instanceof Error ? err.message : err, err instanceof AiError ? err.detail : "");
      aiFail = err instanceof AiError && err.status === 429 ? "het-luot" : "loi";
    }
  }

  const p = target.searchParams;
  if (intent.muc) p.set("muc", intent.muc);
  if (intent.kieu) p.set("kieu", intent.kieu);
  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));
  const hasCoords = url.searchParams.get("lat") && url.searchParams.get("lng") && Number.isFinite(lat) && Number.isFinite(lng) && inVietnam(lat, lng);
  if (intent.tinh) p.set("tinh", intent.tinh);
  else if (hasCoords) {
    // Đang xem "Gần tôi" và câu hỏi không nêu tỉnh: giữ vị trí cũ
    p.set("lat", lat.toFixed(2));
    p.set("lng", lng.toFixed(2));
  } else if (intent.near) p.set("gan", "1");
  if (intent.sx && !(intent.sx === "gan" && !hasCoords)) p.set("sx", intent.sx);
  if (intent.sao) p.set("sao", String(intent.sao));
  if (intent.mo) p.set("mo", "1");
  p.set("hoi", raw);
  p.set("qua", via);
  if (aiFail) p.set("ai", aiFail);
  return Response.redirect(target, 303);
}
