"use client";

import { Icon } from "@/components/MenuIcon";
import { useActionState, useState } from "react";
import { updateAiSettings } from "@/app/actions/admin";

type Preset = { id: string; label: string; baseUrl: string; model: string; keyUrl: string; note: string };
type Provider = { baseUrl: string; apiKey: string; model: string };
type Health = { resting: { until: string; reason: string } | null; lastOk: string | null; override: string | null };

const EMPTY: Provider = { baseUrl: "", apiKey: "", model: "" };
const time = (iso: string) => new Date(iso).toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });

function parseProviders(raw: string | undefined): Provider[] | null {
  try {
    const v = JSON.parse(raw ?? "") as unknown;
    return Array.isArray(v) ? (v as Provider[]) : null;
  } catch {
    return null;
  }
}

/**
 * Cấu hình Trợ lý AI: AI chính + tối đa `maxFallbacks` AI dự phòng.
 * Khi AI trước hết lượt / sai khóa / model bị ngừng / lỗi, máy chủ tự chuyển sang AI kế tiếp theo thứ tự này.
 */
export function AiSettingsForm({
  initial,
  presets,
  health,
  maxFallbacks,
}: {
  initial: Provider[];
  presets: readonly Preset[];
  health: Health[];
  maxFallbacks: number;
}) {
  const [state, action, pending] = useActionState(updateAiSettings, {});
  const [list, setList] = useState<Provider[]>(initial.length ? initial : [EMPTY]);
  const [busy, setBusy] = useState(-1);

  // Kết quả Kiểm tra / Lưu trả lại danh sách (có thể đã điền sẵn model mới khi model cũ bị ngừng)
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    const next = parseProviders(state.values?.providers);
    if (next?.length) setList(next);
  }
  const tested = state.values?.tested !== undefined ? Number(state.values.tested) : -1;
  const [message, ...rest] = (state.message ?? "").split("\n");
  const models = rest.join("").replace(/^Model có sẵn: /, "").split(", ").filter(Boolean);

  const patch = (i: number, p: Partial<Provider>) => setList((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) =>
    setList((l) => {
      const n = [...l];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });

  return (
    <form action={action} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <input type="hidden" name="providers" value={JSON.stringify(list)} />
      <div className="space-y-2 text-sm text-stone-500">
        <p>
          Dùng cho: <b>tìm Studio cưới bằng câu hỏi</b>, <b>Trợ lý viết blog</b> và <b>AI kiểm tra</b> bài blog / yêu cầu nhận trang trước khi bạn duyệt. AI chỉ
          gợi ý, không tự đăng hay tự duyệt gì.
        </p>
        <p>
          Chọn nhanh một nhà cung cấp miễn phí, lấy khóa ở trang của họ, dán vào rồi bấm <b>Kiểm tra</b>. Nên thêm 1–2 <b>AI dự phòng</b> ở nhà cung cấp khác: khi AI
          chính hết lượt miễn phí, hết hạn khóa, model bị ngừng hay máy chủ lỗi, hệ thống tự chuyển sang AI kế tiếp (AI lỗi được cho nghỉ vài phút rồi thử lại).
          Model bị ngừng còn được tự thay bằng model mới của cùng nhà cung cấp. Để trống AI chính là tắt AI.
        </p>
      </div>

      {list.map((p, i) => {
        const preset = presets.find((x) => p.baseUrl && x.baseUrl === p.baseUrl);
        const h = health[i] && initial[i] && initial[i].baseUrl === p.baseUrl && initial[i].model === p.model ? health[i] : null;
        const err = state.errors?.[`p${i}`]?.[0];
        return (
          <fieldset key={i} className={`space-y-3 rounded-2xl p-4 ring-1 ${i === 0 ? "ring-stone-300" : "bg-stone-50/60 ring-stone-200"}`}>
            <legend className="sr-only">{i === 0 ? "AI chính" : `AI dự phòng ${i}`}</legend>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${i === 0 ? "bg-stone-900 text-white" : "bg-white text-stone-700 ring-1 ring-stone-300"}`}>
                {i === 0 ? "AI chính" : `Dự phòng ${i}`}
              </span>
              {h?.resting ? (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800" title={h.resting.reason}>
                  <Icon name="pause" /> Đang nghỉ tới {time(h.resting.until)}: {h.resting.reason.split(" (")[0]}
                </span>
              ) : h?.lastOk ? (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">● Trả lời tốt lúc {time(h.lastOk)}</span>
              ) : null}
              {h?.override && (
                <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">
                  Model cũ bị ngừng, đang tạm dùng {h.override}{" "}
                  <button type="button" className="underline" onClick={() => patch(i, { model: h.override! })}>
                    Dùng luôn
                  </button>
                </span>
              )}
              <span className="ml-auto flex gap-1">
                {i > 0 && (
                  <>
                    <button type="button" onClick={() => move(i, -1)} className="rounded-full px-2 py-1 text-xs text-stone-500 hover:bg-stone-200" aria-label="Lên trước">
                      <Icon name="arrowUp" />
                    </button>
                    {i < list.length - 1 && (
                      <button type="button" onClick={() => move(i, 1)} className="rounded-full px-2 py-1 text-xs text-stone-500 hover:bg-stone-200" aria-label="Xuống sau">
                        <Icon name="arrowDown" />
                      </button>
                    )}
                    <button type="button" onClick={() => setList((l) => l.filter((_, k) => k !== i))} className="rounded-full px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50">
                      Xóa
                    </button>
                  </>
                )}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {presets.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => patch(i, { baseUrl: x.baseUrl, model: x.model, ...(preset?.id !== x.id && { apiKey: "" }) })}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${preset?.id === x.id ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"}`}
                >
                  {x.label}
                </button>
              ))}
            </div>
            {preset && (
              <p className="rounded-xl bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
                {preset.note}{" "}
                <a href={preset.keyUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                  Lấy khóa <Icon name="external" />
                </a>
              </p>
            )}

            <label className="block">
              <span className="field-label">Địa chỉ API (tương thích OpenAI)</span>
              <input value={p.baseUrl} onChange={(e) => patch(i, { baseUrl: e.target.value })} spellCheck={false} autoComplete="off" placeholder="https://…/v1" className="field-input font-mono text-sm" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Khóa API</span>
                <input
                  value={p.apiKey}
                  onChange={(e) => patch(i, { apiKey: e.target.value })}
                  type="password"
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="(Ollama để trống)"
                  className="field-input font-mono text-sm"
                />
              </label>
              <label className="block">
                <span className="field-label">Model</span>
                <input value={p.model} onChange={(e) => patch(i, { model: e.target.value })} list={`ai-models-${i}`} spellCheck={false} autoComplete="off" className="field-input font-mono text-sm" />
                <datalist id={`ai-models-${i}`}>{tested === i && models.map((m) => <option key={m} value={m} />)}</datalist>
              </label>
            </div>
            {err && <p className="text-xs text-red-600">{err}</p>}

            <button
              type="submit"
              disabled={pending || !p.baseUrl}
              name="test"
              value={i}
              onClick={() => setBusy(i)}
              className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:border-stone-500 disabled:opacity-50"
            >
              {pending && busy === i ? "Đang kiểm tra…" : "Kiểm tra AI này (chưa lưu)"}
            </button>
            {tested === i && message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{message}</p>}
            {tested === i && models.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-stone-500">Có {models.length} model (nên dùng xếp trước). Bấm để chọn, rồi Kiểm tra lại hoặc Lưu:</p>
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {models.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => patch(i, { model: m })}
                      className={`rounded-full px-2.5 py-1 font-mono text-[11px] ring-1 transition ${m === p.model ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-700 ring-stone-200 hover:ring-stone-400"}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </fieldset>
        );
      })}

      {list.length < 1 + maxFallbacks && (
        <button
          type="button"
          onClick={() => setList((l) => [...l, EMPTY])}
          className="w-full rounded-2xl border-2 border-dashed border-stone-300 py-3 text-sm font-semibold text-stone-600 transition hover:border-rose-300 hover:text-rose-600"
        >
          <Icon name="plus" /> Thêm AI dự phòng (tự chuyển khi AI trên hết lượt hoặc lỗi)
        </button>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} name="test" value="-1" onClick={() => setBusy(-1)} className="btn-primary disabled:opacity-50">
          {pending && busy < 0 ? "Đang lưu…" : "Lưu cấu hình AI"}
        </button>
        {tested < 0 && message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{message}</p>}
      </div>
      <p className="text-xs text-stone-400">Trạng thái “đang nghỉ / trả lời tốt” là của máy chủ đang chạy, mất khi khởi động lại.</p>
    </form>
  );
}
