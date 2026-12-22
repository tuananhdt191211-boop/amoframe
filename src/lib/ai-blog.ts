import "server-only";
import type { Plan } from "@/generated/prisma/enums";
import { db } from "./db";
import { currentPlanPrices } from "./plan-prices";
import { PLANS } from "./plans";
import { SITE_NAME } from "./site";
import { FOCUS, PROVINCES, formatPrice } from "./vendors";
import { PUBLIC_VENDOR } from "./vendors-public";

/*
 * Prompt cho Trợ lý viết blog (/api/ai/blog). AI chỉ trả văn bản để người viết xem rồi tự chèn vào bài;
 * bài vẫn qua hàng chờ duyệt như mọi bài khác (admin đăng ngay như trước).
 */

export const BLOG_AI_TASKS = ["outline", "draft", "continue", "polish", "meta"] as const;
export type BlogAiTask = (typeof BLOG_AI_TASKS)[number];

export const BLOG_AI_LIMITS = { perDayUser: 30, perDayAdmin: 300, input: 12_000, notes: 1500 } as const;

export const BLOG_SYSTEM = `Bạn là biên tập viên blog về cưới hỏi của ${SITE_NAME}, một trang làm thiệp cưới online và tìm studio cưới ở Việt Nam.
Viết tiếng Việt có dấu, tự nhiên, thân thiện, cụ thể, có ví dụ thực tế; câu ngắn; không sáo rỗng, không quảng cáo lộ liễu.
Chỉ dùng định dạng markdown đơn giản sau: "## Tiêu đề mục", "### Tiêu đề nhỏ", **đậm**, *nghiêng*, dòng bắt đầu bằng "- " hoặc "1. " cho danh sách, "> " cho trích dẫn, [chữ](https://link). Không dùng HTML, bảng, ảnh, khối code, emoji dày đặc.
Không bịa số liệu, giá tiền, tên thương hiệu hay trích dẫn của người thật. Chỉ dùng số liệu được cung cấp trong yêu cầu; nếu cần số mà không có thì viết chung chung hoặc để [cần bổ sung số liệu].
Chỉ trả về đúng nội dung được yêu cầu, không lời chào, không giải thích thêm.`;

type Input = { task: BlogAiTask; title: string; excerpt: string; body: string; selection: string; notes: string; facts: string | null };

/** Tin nhắn gửi model cho từng việc; maxTokens theo độ dài kết quả mong muốn */
export function blogPrompt(i: Input): { prompt: string; maxTokens: number } {
  const ctx = [
    i.title && `Tiêu đề: ${i.title}`,
    i.excerpt && `Tóm tắt: ${i.excerpt}`,
    i.notes && `Ý của người viết:\n${i.notes}`,
    i.facts && `Số liệu thật của ${SITE_NAME} (chỉ dùng khi phù hợp, ghi rõ là số liệu trên ${SITE_NAME}):\n${i.facts}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  switch (i.task) {
    case "outline":
      return {
        prompt: `${ctx}\n\nLập dàn ý chi tiết cho bài blog này: 4–7 mục "## …", mỗi mục 2–4 gạch đầu dòng nêu ý chính cần viết. Chỉ trả về dàn ý.`,
        maxTokens: 1200,
      };
    case "draft":
      return {
        prompt: `${ctx}${i.body ? `\n\nDàn ý / nội dung đã có:\n${i.body}` : ""}\n\nViết thành bài hoàn chỉnh khoảng 800–1200 từ, giữ cấu trúc dàn ý nếu có (mục "## …", đoạn văn, danh sách khi hợp lý), mở bài ngắn gọn, kết bài có lời khuyên cụ thể. Không lặp lại tiêu đề ở đầu bài.`,
        maxTokens: 3500,
      };
    case "continue":
      return {
        prompt: `${ctx}\n\nPhần cuối bài đang viết:\n${i.body.slice(-4000)}\n\nViết tiếp 2–3 đoạn nối liền mạch với phần trên, cùng giọng văn. Chỉ trả về phần viết thêm.`,
        maxTokens: 1200,
      };
    case "polish":
      return {
        prompt: `Sửa lỗi chính tả, dấu câu, ngữ pháp và làm câu văn mượt hơn cho đoạn dưới đây. Giữ nguyên ý, giữ giọng văn của người viết, giữ nguyên định dạng markdown và các liên kết/ảnh. Chỉ trả về đoạn đã sửa.\n\n${i.selection || i.body}`,
        maxTokens: 3500,
      };
    case "meta":
      return {
        prompt: `${ctx}${i.body ? `\n\nNội dung bài:\n${i.body.slice(0, 6000)}` : ""}\n\nĐề xuất 3 tiêu đề hấp dẫn, rõ ràng (tối đa 100 ký tự, không giật tít) và 1 đoạn tóm tắt 1–2 câu (tối đa 250 ký tự) cho bài này. Trả về JSON: {"titles": ["…","…","…"], "excerpt": "…"}`,
        maxTokens: 600,
      };
  }
}

/** Số liệu thật của site cho admin viết bài nền (giá khởi điểm theo mảng, số studio theo tỉnh, giá gói thiệp) */
export async function siteFacts(): Promise<string> {
  const vendors = await db.vendor.findMany({ where: PUBLIC_VENDOR, select: { category: true, province: true, priceFrom: true } });
  const lines: string[] = [];
  for (const f of FOCUS) {
    const rows = vendors.filter((v) => (f.categories as readonly string[]).includes(v.category));
    if (!rows.length) continue;
    const prices = rows.map((v) => v.priceFrom).filter((p): p is number => !!p && p > 0).sort((a, b) => a - b);
    const byProvince = new Map<string, number>();
    for (const r of rows) byProvince.set(r.province, (byProvince.get(r.province) ?? 0) + 1);
    const top = [...byProvince]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([code, n]) => `${PROVINCES.find((p) => p.value === code)?.name ?? code} ${n}`)
      .join(", ");
    const price = prices.length >= 3 ? `; giá khởi điểm từ ${formatPrice(prices[0])}, trung vị ${formatPrice(prices[Math.floor(prices.length / 2)])}, cao nhất ${formatPrice(prices.at(-1)!)} (${prices.length} nơi có ghi giá)` : "";
    lines.push(`- ${f.label}: ${rows.length} nơi trên danh bạ (nhiều nhất: ${top})${price}`);
  }
  const planPrices = await currentPlanPrices();
  lines.push(`- Thiệp cưới online ${SITE_NAME}: ${(Object.keys(PLANS) as Plan[]).map((p) => `${PLANS[p].label} ${planPrices[p] ? formatPrice(planPrices[p]) : "miễn phí"}`).join(", ")} (trả một lần cho mỗi đám cưới)`);
  return lines.join("\n");
}
