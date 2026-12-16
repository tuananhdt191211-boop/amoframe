import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { getCustomPrompts, saveCustomPrompt } from "@/lib/game-sprites";
import {
  MASTER_CHIBI_STYLE,
  MASTER_ISO_STYLE,
  buildLocalResearchConcepts,
  type PromptResearchConcept,
  type PromptResearchInput,
} from "@/lib/game-sprites-shared";
import { getSettings } from "@/lib/settings";

type AiEndpoint = { baseUrl: string; apiKey: string; model: string };

async function assertAdmin() {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user, "decor:manage")) return null;
  return user;
}

function collectEndpoints(s: Awaited<ReturnType<typeof getSettings>>): AiEndpoint[] {
  const list: AiEndpoint[] = [];
  if (s.AI_BASE_URL && s.AI_API_KEY && s.AI_MODEL) {
    list.push({ baseUrl: s.AI_BASE_URL, apiKey: s.AI_API_KEY, model: s.AI_MODEL });
  }
  if (s.AI_FALLBACKS) {
    try {
      const parsed = JSON.parse(s.AI_FALLBACKS) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object") {
            const o = item as Record<string, unknown>;
            if (typeof o.baseUrl === "string" && typeof o.apiKey === "string" && typeof o.model === "string" && o.baseUrl && o.apiKey && o.model) {
              list.push({ baseUrl: o.baseUrl.trim(), apiKey: o.apiKey.trim(), model: o.model.trim() });
            }
          }
        }
      }
    } catch {
      // Bỏ qua JSON dự phòng lỗi định dạng
    }
  }
  return list;
}

function extractJsonObject(text: string): unknown {
  const stripped = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("AI không trả về JSON hợp lệ");
  return JSON.parse(stripped.slice(start, end + 1));
}

function normalizeConcepts(raw: unknown, fallbackAspect: string): PromptResearchConcept[] {
  if (!raw || typeof raw !== "object") return [];
  const arr = (raw as { concepts?: unknown }).concepts;
  if (!Array.isArray(arr)) return [];
  const out: PromptResearchConcept[] = [];
  for (const c of arr) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim() : "";
    const summaryVi = typeof o.summaryVi === "string" ? o.summaryVi.trim() : "";
    const prompt = typeof o.prompt === "string" ? o.prompt.trim() : "";
    const aspect = typeof o.aspect === "string" && o.aspect.trim() ? o.aspect.trim() : fallbackAspect;
    const avoid = typeof o.avoid === "string" ? o.avoid.trim() : "";
    if (title && prompt) {
      out.push({ title, summaryVi, aspect, prompt, avoid });
    }
  }
  return out.slice(0, 4);
}

async function callAiEndpoint(ep: AiEndpoint, systemPrompt: string, userPrompt: string): Promise<string> {
  const cleanBase = ep.baseUrl.replace(/\/+$/, "");
  const url = cleanBase.endsWith("/chat/completions") ? cleanBase : `${cleanBase}/chat/completions`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ep.apiKey}`,
    },
    body: JSON.stringify({
      model: ep.model,
      temperature: 0.75,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Phản hồi AI trống");
  return content;
}

export async function GET() {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  const prompts = await getCustomPrompts();
  return NextResponse.json({ prompts }, { headers: { "Cache-Control": "private, no-store" } });
}

/** Tự động research 3 phương án Form & Prompt tối ưu cho 1 món đồ / mặt tiền / trang phục */
export async function POST(request: Request) {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  try {
    const body = (await request.json()) as Partial<PromptResearchInput>;
    const input: PromptResearchInput = {
      itemId: String(body.itemId ?? "").trim(),
      category: (body.category ?? "furniture") as PromptResearchInput["category"],
      name: String(body.name ?? "").trim() || "Game Asset",
      description: String(body.description ?? "").trim(),
      functionLabel: String(body.functionLabel ?? "").trim(),
      sizeLabel: String(body.sizeLabel ?? "").trim(),
      needTwo: Boolean(body.needTwo),
      mount: body.mount === "wall" ? "wall" : "floor",
      colors: String(body.colors ?? "").trim(),
      idea: String(body.idea ?? "").trim(),
      styleHint: String(body.styleHint ?? "").trim(),
      basePrompt: String(body.basePrompt ?? "").trim(),
    };

    const fallbackAspect = input.category === "character" ? "1:1 Chibi" : input.needTwo ? "16:9 (Trước + Sau)" : "1:1";
    const settings = await getSettings();
    const endpoints = collectEndpoints(settings);

    if (endpoints.length === 0) {
      return NextResponse.json({
        ok: true,
        source: "template",
        note: "Chưa cấu hình AI Key ở mục Cài đặt — đang dùng bộ Research 3 phương án tích hợp sẵn.",
        concepts: buildLocalResearchConcepts(input),
      });
    }

    const masterStyle = input.category === "character" ? MASTER_CHIBI_STYLE : MASTER_ISO_STYLE;
    const systemPrompt =
      "You are a senior 2D game art director specializing in cozy 2:1 dimetric isometric restaurant tycoon games (Restaurant City / Cafe Land) and paper-doll chibi character sprites. " +
      "Your job is to research and propose 3 DISTINCT visual form concepts (different silhouettes, proportions, or motifs) that strictly match the item's REAL gameplay function and grid footprint. " +
      "Critical gameplay rules:\n" +
      "- If a character stands ON the item (like entertainer mat, floor rug, floor tile), keep the surface completely flat/open with NO tall obstructing pole or microphone in the center.\n" +
      "- If mount is 'wall', it MUST be a flat wall-mounted object slanted along an isometric wall plane (NO floor stands, NO rugs).\n" +
      "- If size is 2x1, specify that the long side aligns along the top-left to bottom-right isometric diagonal axis.\n" +
      "- If needTwo is true (2 rotation angles), write a 1x2 horizontal turnaround sprite pair prompt (16:9): LEFT HALF = FRONT 3/4 view facing bottom-left, RIGHT HALF = REAR/BACK 3/4 view facing top-left of the EXACT SAME object.\n" +
      "- If category is 'character', output ONLY the isolated part (outfit torso only / hair+hat only / single shoe only / face only) with NO extra body parts.\n" +
      `- Every English prompt MUST incorporate this exact house art style: "${masterStyle}".\n` +
      'Return STRICT JSON ONLY (no markdown outside JSON) with shape: {"concepts":[{"title":"Form 1: ... (Vietnamese)","summaryVi":"1-2 câu tiếng Việt mô tả hình dáng & ưu điểm","aspect":"1:1 hoặc 16:9","prompt":"Full ready-to-paste English image prompt","avoid":"1 câu tiếng Việt về lỗi AI hay gặp cần tránh"}]}';

    const userPrompt = JSON.stringify(
      {
        itemId: input.itemId,
        category: input.category,
        name: input.name,
        description: input.description,
        gameplayFunction: input.functionLabel,
        gridSize: input.sizeLabel,
        mount: input.mount,
        needTwoAnglesFrontAndBack: input.needTwo,
        palette: input.colors,
        userCustomFormIdeaVi: input.idea || "(Tự đề xuất 3 form đa dạng, sáng tạo và đúng công năng nhất)",
        desiredStyleTheme: input.styleHint || "Đồng bộ phong cách game",
        currentPrompt: input.basePrompt,
      },
      null,
      2,
    );

    let lastErr = "";
    for (const ep of endpoints) {
      try {
        const rawText = await callAiEndpoint(ep, systemPrompt, userPrompt);
        const parsed = extractJsonObject(rawText);
        const concepts = normalizeConcepts(parsed, fallbackAspect);
        if (concepts.length > 0) {
          return NextResponse.json({
            ok: true,
            source: "ai",
            model: ep.model,
            concepts,
          });
        }
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
        console.error("prompt-research endpoint failed:", ep.model, lastErr);
      }
    }

    return NextResponse.json({
      ok: true,
      source: "template",
      note: `AI tạm thời không phản hồi (${lastErr || "lỗi kết nối"}) — đã tự chuyển sang bộ Research 3 phương án dự phòng.`,
      concepts: buildLocalResearchConcepts(input),
    });
  } catch (e) {
    console.error("prompt-research POST:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Lỗi research prompt" }, { status: 500 });
  }
}

/** Lưu (hoặc xóa về mặc định) prompt tùy chỉnh của 1 món vào DB */
export async function PUT(request: Request) {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  try {
    const body = (await request.json()) as { itemId?: string; prompt?: string | null };
    const itemId = String(body.itemId ?? "").trim();
    if (!itemId) return NextResponse.json({ error: "Thiếu mã vật phẩm" }, { status: 400 });
    const prompts = await saveCustomPrompt(itemId, typeof body.prompt === "string" ? body.prompt : null);
    return NextResponse.json({ ok: true, prompts });
  } catch (e) {
    console.error("prompt-research PUT:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Lỗi lưu prompt" }, { status: 500 });
  }
}
