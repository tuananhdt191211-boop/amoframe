"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";

/**
 * Thao tác hàng loạt: bọc một danh sách có các ô <BulkCheck value={id} />. Khi chọn ít nhất một ô,
 * một thanh nổi ở đáy màn hình hiện số đã chọn và các nút; bấm nút thì gọi server action với danh sách id
 * (và ghi chú nếu nút có `ask`). Action phải tự kiểm tra quyền như mọi action quản trị.
 */
export type BulkAction = {
  label: string;
  action: (ids: string[], note: string) => Promise<unknown>;
  tone?: "default" | "danger" | "primary";
  /** Hỏi xác nhận; {n} = số mục */
  confirm?: string;
  /** Hỏi một dòng ghi chú (vd lý do từ chối) */
  ask?: string;
};

export function BulkForm({ actions, children, enabled = true }: { actions: BulkAction[]; children: ReactNode; /** false = chỉ hiện danh sách (tab không có thao tác hàng loạt) */ enabled?: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  const [count, setCount] = useState(0);
  const [pending, start] = useTransition();

  const boxes = () => [...(ref.current?.querySelectorAll<HTMLInputElement>('input[name="ids"]') ?? [])];
  const sync = () => setCount(boxes().filter((b) => b.checked).length);
  const setAll = (on: boolean) => {
    for (const b of boxes()) b.checked = on;
    sync();
  };

  function run(a: BulkAction) {
    const ids = boxes()
      .filter((b) => b.checked)
      .map((b) => b.value);
    if (!ids.length) return;
    if (a.confirm && !window.confirm(a.confirm.replace("{n}", String(ids.length)))) return;
    let note = "";
    if (a.ask) {
      const v = window.prompt(a.ask, "");
      if (v === null) return;
      note = v;
    }
    start(async () => {
      await a.action(ids, note);
      setAll(false);
    });
  }

  if (!enabled) return <>{children}</>;

  const tone = {
    default: "border-stone-500 text-white hover:bg-stone-800",
    danger: "border-rose-400 bg-rose-600 text-white hover:bg-rose-700",
    primary: "border-emerald-400 bg-emerald-600 text-white hover:bg-emerald-700",
  };

  return (
    <form ref={ref} onChange={sync} onSubmit={(e) => e.preventDefault()}>
      <div className="mb-3 flex gap-3 text-sm">
        <button type="button" onClick={() => setAll(true)} className="font-semibold text-brand hover:underline">
          Chọn tất cả
        </button>
        {count > 0 && (
          <button type="button" onClick={() => setAll(false)} className="text-stone-500 hover:underline">
            Bỏ chọn
          </button>
        )}
      </div>
      {children}
      {count > 0 && (
        <div className="sticky bottom-4 z-20 mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-sm text-white shadow-xl">
          <span className="mr-auto font-semibold">Đã chọn {count}</span>
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              disabled={pending}
              onClick={() => run(a)}
              className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${tone[a.tone ?? "default"]}`}
            >
              {pending ? "Đang xử lý…" : a.label}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

/** Ô chọn một mục trong BulkForm */
export function BulkCheck({ value, label = "Chọn" }: { value: string; label?: string }) {
  return <input type="checkbox" name="ids" value={value} aria-label={label} className="h-4 w-4 shrink-0 cursor-pointer rounded border-stone-300 accent-stone-900" />;
}
