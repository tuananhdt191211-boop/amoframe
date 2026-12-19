import "server-only";
import { getSettings } from "./settings";

/*
 * Trợ lý AI dùng chung (tìm Studio cưới bằng câu hỏi, Trợ lý viết blog, AI kiểm tra trước khi admin duyệt).
 * Không gắn với nhà cung cấp nào: admin nhập ở /admin/settings một endpoint "tương thích OpenAI"
 * (POST {AI_BASE_URL}/chat/completions, Authorization: Bearer {AI_API_KEY}, model {AI_MODEL}).
 * Google Gemini, Groq, OpenRouter, Ollama (chạy trên máy) đều nói chuẩn này. Thiếu AI_BASE_URL hoặc
 * AI_MODEL = tắt mọi tính năng AI (nút ẩn, tìm kiếm dùng bộ đọc từ khóa).
 * Chỉ chạy trên server: khóa không bao giờ ra trình duyệt.
 */

export type AiConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  /** AI dự phòng, thử lần lượt khi AI này hết lượt / sai khóa / model bị ngừng / lỗi máy chủ */
  fallbacks?: { baseUrl: string; apiKey: string; model: string }[];
};

/** Gợi ý điền sẵn trong trang cài đặt; tên model có thể đổi theo thời gian, admin bấm "Kiểm tra" để xem danh sách thật */
export const AI_PRESETS = [
  {
    id: "gemini",
    label: "Google Gemini (miễn phí)",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    // Bí danh luôn trỏ tới bản Flash mới nhất (tên cố định như gemini-2.5-flash bị Google ngừng theo thời gian)
    model: "gemini-flash-latest",
    keyUrl: "https://aistudio.google.com/apikey",
    note: "Gói miễn phí giới hạn số lượt mỗi phút/ngày; Google có thể dùng dữ liệu gói miễn phí để cải thiện sản phẩm.",
  },
  {
    id: "groq",
    label: "Groq (miễn phí, rất nhanh)",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    keyUrl: "https://console.groq.com/keys",
    note: "Gói miễn phí giới hạn lượt theo phút/ngày. Model Llama không xem được ảnh.",
  },
  {
    id: "openrouter",
    label: "OpenRouter (các model :free)",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "meta-llama/llama-3.3-70b-instruct:free",
    keyUrl: "https://openrouter.ai/keys",
    note: "Chọn model có đuôi :free để không mất tiền; số lượt miễn phí mỗi ngày có hạn.",
  },
  {
    id: "ollama",
    label: "Ollama (tự chạy trên máy chủ)",
    baseUrl: "http://localhost:11434/v1",
    model: "qwen2.5:7b",
    keyUrl: "https://ollama.com/download",
    note: "Miễn phí hoàn toàn, dữ liệu không rời máy chủ; cần máy đủ RAM. Không cần khóa (để trống).",
  },
] as const;

/** Địa chỉ hợp lệ: https, hoặc http chỉ cho máy chủ nội bộ (Ollama) */
export function validAiBaseUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol === "https:") return true;
    return u.protocol === "http:" && ["localhost", "127.0.0.1", "host.docker.internal", "ollama"].includes(u.hostname);
  } catch {
    return false;
  }
}

/** Tối đa số AI dự phòng sau AI chính */
export const MAX_AI_FALLBACKS = 3;

/** Đọc danh sách AI dự phòng (JSON trong Setting AI_FALLBACKS), bỏ dòng sai */
export function parseFallbacks(raw: string): AiConfig[] {
  let list: unknown;
  try {
    list = JSON.parse(raw || "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list
    .map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      return { baseUrl: String(o.baseUrl ?? "").trim().replace(/\/+$/, ""), apiKey: String(o.apiKey ?? "").trim(), model: String(o.model ?? "").trim() };
    })
    .filter((c) => c.baseUrl && c.model && validAiBaseUrl(c.baseUrl))
    .slice(0, MAX_AI_FALLBACKS);
}

/**
 * Cấu hình hiện hành: AI chính + các AI dự phòng (tự chuyển khi AI trước hết lượt / lỗi).
 * null = AI đang tắt (không có AI nào hợp lệ).
 */
export async function aiConfig(): Promise<AiConfig | null> {
  const s = await getSettings();
  const primary = { baseUrl: s.AI_BASE_URL.replace(/\/+$/, ""), apiKey: s.AI_API_KEY, model: s.AI_MODEL };
  const chain = [primary, ...parseFallbacks(s.AI_FALLBACKS)].filter((c) => c.baseUrl && c.model && validAiBaseUrl(c.baseUrl));
  if (!chain.length) return null;
  return { ...chain[0], fallbacks: chain.slice(1) };
}

export const aiEnabled = async () => (await aiConfig()) !== null;

export class AiError extends Error {
  constructor(
    message: string,
    readonly status = 0,
    /** Lời nhắn gốc của nhà cung cấp (tiếng Anh), chỉ hiện cho admin */
    readonly detail = "",
  ) {
    super(message);
  }
  /** Retry-After của nhà cung cấp khi hết lượt (429) */
  retryAfterMs?: number;
}

/** Lấy câu báo lỗi trong JSON của nhà cung cấp: {error:{message}} hoặc [{error:{message}}] (Gemini) */
function providerMessage(raw: string) {
  try {
    const j = JSON.parse(raw) as unknown;
    const o = (Array.isArray(j) ? j[0] : j) as { error?: { message?: unknown } | string; message?: unknown } | null;
    const m = typeof o?.error === "string" ? o.error : (o?.error?.message ?? o?.message);
    if (typeof m === "string") return m.slice(0, 200);
  } catch {
    // không phải JSON
  }
  return raw.replace(/\s+/g, " ").slice(0, 200);
}

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type AiMessage = { role: "system" | "user" | "assistant"; content: string | Part[] };

/** Số token chừa thêm cho phần "suy nghĩ" của model suy luận */
const THINKING_ROOM = 2048;

type ChatOpts = {
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  config?: AiConfig;
  /** Ghi lại model thực sự đã trả lời (có thể là AI dự phòng) */
  used?: { model?: string; baseUrl?: string };
  /** Chỉ gọi đúng cấu hình này, không chuyển AI dự phòng, không tự đổi model (trang Kiểm tra dùng) */
  single?: boolean;
};

/* ---------- Tự chuyển AI dự phòng ----------
 * Trạng thái giữ trong bộ nhớ của tiến trình (mỗi máy chủ một bản, mất khi khởi động lại; đủ cho 1 VM):
 * - cooldown: AI vừa lỗi được cho "nghỉ" một lúc, các lượt sau đi thẳng tới AI kế tiếp
 * - override: model bị nhà cung cấp ngừng (404) được thay bằng model hợp nhất trong /models của chính họ
 */
type Health = { until: number; reason: string; at: number; okAt?: number; override?: { model: string; until: number } };
// Để trên globalThis: route handler, server action và trang được đóng gói riêng nhưng chạy chung một tiến trình
const g = globalThis as typeof globalThis & { __aiHealth?: Map<string, Health>; __aiModels?: Map<string, { at: number; models: string[] }> };
const health = (g.__aiHealth ??= new Map<string, Health>());
const hKey = (c: { baseUrl: string; model: string }) => `${c.baseUrl}|${c.model}`;
const modelCache = (g.__aiModels ??= new Map<string, { at: number; models: string[] }>());

function coolDown(c: AiConfig, err: AiError, retryAfterMs?: number) {
  const ms =
    err.status === 429
      ? Math.min(Math.max(retryAfterMs ?? 60_000, 30_000), 15 * 60_000)
      : err.status === 401 || err.status === 403
        ? 30 * 60_000
        : err.status === 404
          ? 6 * 3_600_000
          : 30_000;
  const h = health.get(hKey(c)) ?? { until: 0, reason: "", at: 0 };
  health.set(hKey(c), { ...h, until: Date.now() + ms, reason: err.message + (err.detail ? ` (${err.detail.slice(0, 120)})` : ""), at: Date.now() });
}

/** Lỗi có nên chuyển sang AI khác không: hết lượt, sai/hết hạn khóa, model không còn, quá tải, quá thời gian, mất kết nối */
const shouldFailover = (err: unknown) => !(err instanceof AiError) || err.status !== 400;

/** Model thay thế khi model đang dùng bị ngừng: lấy từ /models của chính nhà cung cấp (nhớ 6 giờ) */
async function replacementModel(c: AiConfig): Promise<string | null> {
  let entry = modelCache.get(c.baseUrl);
  if (!entry || Date.now() - entry.at > 6 * 3_600_000) {
    try {
      const res = await fetch(`${c.baseUrl}/models`, {
        headers: c.apiKey ? { Authorization: `Bearer ${c.apiKey}` } : {},
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      const data = res.ok ? ((await res.json()) as { data?: { id?: string }[] }) : null;
      entry = { at: Date.now(), models: rankModels((data?.data ?? []).map((m) => String(m.id ?? "").replace(/^models\//, "")).filter(Boolean)) };
      modelCache.set(c.baseUrl, entry);
    } catch {
      return null;
    }
  }
  return entry.models.find((m) => m !== c.model) ?? null;
}

/** Trạng thái từng AI cho trang Cài đặt (chỉ của máy chủ đang chạy) */
export function aiHealth(chain: AiConfig[]) {
  const now = Date.now();
  return chain.map((c) => {
    const h = health.get(hKey(c));
    return {
      resting: h && h.until > now ? { until: new Date(h.until).toISOString(), reason: h.reason } : null,
      lastOk: h?.okAt ? new Date(h.okAt).toISOString() : null,
      override: h?.override && h.override.until > now ? h.override.model : null,
    };
  });
}

/**
 * Một lượt hỏi đáp. Thử AI chính rồi lần lượt các AI dự phòng: AI nào hết lượt / sai khóa / lỗi thì cho nghỉ
 * một lúc và chuyển ngay sang AI kế tiếp; model bị ngừng (404) thì tự đổi sang model hợp nhất của cùng nhà cung cấp.
 * Tất cả đều lỗi thì ném AiError (câu tiếng Việt dễ hiểu) của AI đầu tiên.
 */
export async function aiChat(messages: AiMessage[], opts: ChatOpts = {}): Promise<string> {
  const cfg = opts.config ?? (await aiConfig());
  if (!cfg) throw new AiError("Trợ lý AI chưa được bật");
  if (opts.single) return callOnce(cfg, messages, opts);

  const chain: AiConfig[] = [cfg, ...(cfg.fallbacks ?? [])].map((c) => ({ baseUrl: c.baseUrl, apiKey: c.apiKey, model: c.model }));
  const now = Date.now();
  // AI đang nghỉ xếp xuống cuối (vẫn thử nếu tất cả đều đang nghỉ)
  const order = [...chain.filter((c) => (health.get(hKey(c))?.until ?? 0) <= now), ...chain.filter((c) => (health.get(hKey(c))?.until ?? 0) > now)];
  let firstErr: unknown = null;
  for (const c of order) {
    const h = health.get(hKey(c));
    const model = h?.override && h.override.until > now ? h.override.model : c.model;
    try {
      const text = await callOnce({ ...c, model }, messages, opts);
      health.set(hKey(c), { ...(health.get(hKey(c)) ?? { until: 0, reason: "", at: 0 }), until: 0, okAt: Date.now() });
      return text;
    } catch (err) {
      firstErr ??= err;
      if (!shouldFailover(err)) throw err;
      // Model bị ngừng: thử model thay thế của cùng nhà cung cấp một lần
      if (err instanceof AiError && err.status === 404) {
        const alt = await replacementModel(c);
        if (alt) {
          try {
            const text = await callOnce({ ...c, model: alt }, messages, opts);
            console.warn(`AI: model ${c.model} không còn, tạm dùng ${alt} (admin nên cập nhật ở Cài đặt)`);
            health.set(hKey(c), { until: 0, reason: "", at: Date.now(), okAt: Date.now(), override: { model: alt, until: Date.now() + 24 * 3_600_000 } });
            return text;
          } catch {
            // vẫn lỗi: chuyển AI kế tiếp
          }
        }
      }
      const ae = err instanceof AiError ? err : new AiError("Không kết nối được tới dịch vụ AI");
      coolDown(c, ae, ae.retryAfterMs);
      if (chain.length > 1) console.warn(`AI ${c.baseUrl} (${model}) lỗi: ${ae.message}; chuyển AI kế tiếp`);
    }
  }
  throw firstErr instanceof AiError ? firstErr : new AiError("Không gọi được AI");
}

/** Gọi đúng một nhà cung cấp, một model */
async function callOnce(cfg: AiConfig, messages: AiMessage[], opts: ChatOpts): Promise<string> {
  // Model "suy nghĩ" (Gemini 2.5/3, Qwen3, DeepSeek R1…) tính cả phần suy nghĩ vào max_tokens: chừa thêm chỗ,
  // không thì hết lượt token trước khi kịp trả lời và câu trả lời rỗng. Gemini được bảo nghĩ ít cho nhanh.
  const gemini = /generativelanguage\.googleapis\.com/.test(cfg.baseUrl);
  const body = (effort: boolean) =>
    JSON.stringify({
      model: cfg.model,
      messages,
      temperature: opts.temperature ?? 0.4,
      max_tokens: (opts.maxTokens ?? 1500) + THINKING_ROOM,
      ...(effort && { reasoning_effort: "low" }),
    });
  let res: Response;
  try {
    const send = (effort: boolean) =>
      fetch(`${cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(cfg.apiKey && { Authorization: `Bearer ${cfg.apiKey}` }) },
        body: body(effort),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 45_000),
        cache: "no-store",
      });
    res = await send(gemini);
    // Model không nhận reasoning_effort (vd. Gemma, Gemini cũ): gửi lại không có nó
    if (gemini && res.status === 400) {
      const t = await res.clone().text().catch(() => "");
      if (/reasoning|thinking/i.test(t)) res = await send(false);
    }
  } catch (err) {
    const timeout = err instanceof Error && err.name === "TimeoutError";
    throw new AiError(timeout ? "AI trả lời quá lâu, thử lại sau nhé" : "Không kết nối được tới dịch vụ AI");
  }
  if (!res.ok) {
    const raw = (await res.text().catch(() => "")).slice(0, 1000);
    const detail = providerMessage(raw);
    console.error(`AI ${res.status}: ${detail}`);
    const msg =
      res.status === 429
        ? "Dịch vụ AI miễn phí đang hết lượt, thử lại sau ít phút"
        : res.status === 401 || res.status === 403
          ? "Khóa AI không hợp lệ (admin kiểm tra lại ở Cài đặt)"
          : res.status === 404
            ? "Không tìm thấy model AI (admin kiểm tra lại tên model)"
            : "Dịch vụ AI đang lỗi, thử lại sau";
    // Một số nhà cung cấp báo model không có bằng 400 thay vì 404
    const missingModel = res.status === 400 && /model/i.test(detail) && /not (found|supported|exist)|invalid|unknown|decommission|deprecat/i.test(detail);
    const e = new AiError(missingModel ? "Không tìm thấy model AI (admin kiểm tra lại tên model)" : msg, missingModel ? 404 : res.status, detail);
    const ra = Number(res.headers.get("retry-after"));
    if (ra > 0) e.retryAfterMs = ra * 1000;
    throw e;
  }
  const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: unknown }; finish_reason?: string }[] } | null;
  const content = data?.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => (typeof p?.text === "string" ? p.text : "")).join("") : "";
  // Một số model "suy nghĩ" trả kèm <think>…</think>
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (!clean) {
    const cut = data?.choices?.[0]?.finish_reason === "length";
    throw new AiError("AI không trả lời, thử lại sau", 0, cut ? "Hết giới hạn token trước khi trả lời (model suy nghĩ quá dài)" : "Câu trả lời rỗng");
  }
  if (opts.used) Object.assign(opts.used, { model: cfg.model, baseUrl: cfg.baseUrl });
  return clean;
}

/** Lấy object JSON đầu tiên trong câu trả lời (model miễn phí hay bọc trong ```json … ``` hoặc thêm lời dẫn) */
export function parseJsonLoose(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1] ?? text;
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(fenced.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** Hỏi và nhận JSON; lỗi định dạng thì hỏi lại một lần */
export async function aiJson(messages: AiMessage[], opts: Parameters<typeof aiChat>[1] = {}): Promise<unknown> {
  const first = await aiChat(messages, { temperature: 0.1, ...opts });
  const parsed = parseJsonLoose(first);
  if (parsed) return parsed;
  const retry = await aiChat([...messages, { role: "assistant", content: first }, { role: "user", content: "Chỉ trả về đúng một object JSON hợp lệ, không thêm chữ nào khác." }], {
    temperature: 0,
    ...opts,
  });
  const again = parseJsonLoose(retry);
  if (!again) throw new AiError("AI trả lời sai định dạng, thử lại sau");
  return again;
}

/** Bỏ model không dùng để trò chuyện (nhúng vector, tạo ảnh/video, giọng nói…) */
const NOT_CHAT = /embed|imagen|veo|tts|aqa|image|audio|speech|live|native|whisper|guard|transcri|moderation|computer-use|robotics|learnlm|vision-only|rerank/i;

/** Xếp model nên dùng lên trước: bản nhanh (flash/versatile, :free), ổn định, phiên bản mới */
export function rankModels(ids: string[]) {
  const score = (id: string) => {
    const v = Number(/(\d+(?:\.\d+)?)/.exec(id.replace(/^.*\//, ""))?.[1] ?? 0);
    let s = Math.min(v, 50);
    if (/latest/i.test(id)) s += 30;
    if (/flash|versatile|instant/i.test(id)) s += 8;
    if (/:free/i.test(id)) s += 4;
    if (/lite|mini|nano|8b|1b|3b/i.test(id)) s -= 3;
    if (/preview|exp|beta/i.test(id)) s -= 5;
    if (/gemma|thinking/i.test(id)) s -= 6;
    return s;
  };
  return [...new Set(ids)].filter((id) => !NOT_CHAT.test(id)).sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}

const PING: AiMessage[] = [{ role: "user", content: "Trả lời đúng một từ: OK" }];

/**
 * Kiểm tra kết nối cho trang cài đặt: lấy danh sách model (nếu có) + hỏi thử một câu.
 * Model đã bị ngừng (404) thì thử lần lượt tối đa 3 model hợp nhất trong danh sách và trả về model chạy được để điền sẵn.
 */
export async function aiTest(cfg: AiConfig): Promise<{ ok: boolean; message: string; models: string[]; model?: string }> {
  let models: string[] = [];
  try {
    const res = await fetch(`${cfg.baseUrl}/models`, {
      headers: cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {},
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { data?: { id?: string }[] };
      models = rankModels((data.data ?? []).map((m) => String(m.id ?? "").replace(/^models\//, "")).filter(Boolean)).slice(0, 80);
    }
  } catch {
    // Không phải nhà cung cấp nào cũng có /models; vẫn thử câu hỏi bên dưới
  }
  const tryModel = (model: string) => aiChat(PING, { config: { ...cfg, model }, maxTokens: 20, timeoutMs: 30_000, single: true });

  if (cfg.model) {
    try {
      const reply = await tryModel(cfg.model);
      return { ok: true, message: `Kết nối được. Model ${cfg.model} trả lời: “${reply.slice(0, 60)}”`, models };
    } catch (err) {
      if (!(err instanceof AiError) || err.status !== 404 || !models.length) {
        const msg = err instanceof AiError ? err.message + (err.detail ? ` — ${err.detail}` : "") : "Không gọi được AI";
        return { ok: false, message: msg, models };
      }
    }
  }
  // Model trống hoặc không còn: thử các model đứng đầu danh sách
  for (const m of models.filter((m) => m !== cfg.model).slice(0, 3)) {
    try {
      const reply = await tryModel(m);
      const why = cfg.model ? `Model “${cfg.model}” không còn dùng được. ` : "";
      return { ok: true, model: m, message: `${why}Đã thử “${m}”: chạy tốt (trả lời “${reply.slice(0, 30)}”). Đã điền sẵn, bấm Lưu cấu hình AI.`, models };
    } catch (err) {
      if (err instanceof AiError && (err.status === 401 || err.status === 403 || err.status === 429)) {
        return { ok: false, message: err.message + (err.detail ? ` — ${err.detail}` : ""), models };
      }
    }
  }
  return {
    ok: false,
    message: cfg.model ? `Không tìm thấy model “${cfg.model}”. Chọn một model trong danh sách bên dưới rồi bấm Kiểm tra lại.` : "Chưa chọn model",
    models,
  };
}

/** Kết quả AI kiểm tra nội dung chờ duyệt (lưu ở BlogPost.aiReview / VendorClaim.aiReview) */
export type AiReview = {
  verdict: "ok" | "review" | "reject";
  reasons: string[];
  suggestion: string;
  model: string;
  at: string;
  note?: string;
};

export function asAiReview(v: unknown): AiReview | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Partial<AiReview>;
  if (r.verdict !== "ok" && r.verdict !== "review" && r.verdict !== "reject") return null;
  return {
    verdict: r.verdict,
    reasons: Array.isArray(r.reasons) ? r.reasons.map(String).slice(0, 6) : [],
    suggestion: typeof r.suggestion === "string" ? r.suggestion : "",
    model: String(r.model ?? ""),
    at: String(r.at ?? ""),
    ...(r.note && { note: String(r.note) }),
  };
}

/** Chuẩn hóa câu trả lời kiểm duyệt của model thành AiReview */
export function toAiReview(raw: unknown, model: string, note?: string): AiReview {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const v = String(o.verdict ?? "").toLowerCase();
  const verdict: AiReview["verdict"] = v === "ok" || v === "reject" ? v : "review";
  const reasons = (Array.isArray(o.reasons) ? o.reasons : [])
    .map((x) => String(x).trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((x) => x.slice(0, 240));
  const suggestion = String(o.suggestion ?? "").trim().slice(0, 300);
  return { verdict, reasons, suggestion, model, at: new Date().toISOString(), ...(note && { note }) };
}
