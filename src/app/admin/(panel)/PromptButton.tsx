"use client";

import { useTransition, type ReactNode } from "react";

/**
 * Nút hỏi một dòng ghi chú (window.prompt) rồi gọi server action với ghi chú đó.
 * `required`: bỏ trống thì không gọi. Bấm Hủy ở hộp thoại thì không làm gì.
 */
export function PromptButton({
  action,
  question,
  children,
  tone = "default",
  required = false,
  defaultValue = "",
}: {
  action: (note: string) => Promise<unknown>;
  question: string;
  children: ReactNode;
  tone?: "default" | "danger" | "primary";
  required?: boolean;
  defaultValue?: string;
}) {
  const [pending, start] = useTransition();
  const cls = {
    default: "border-stone-300 text-stone-700 hover:border-stone-500",
    danger: "border-rose-300 text-rose-700 hover:bg-rose-50",
    primary: "border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700",
  }[tone];
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        const note = window.prompt(question, defaultValue);
        if (note === null) return;
        if (required && !note.trim()) {
          window.alert("Vui lòng nhập nội dung");
          return;
        }
        start(async () => {
          await action(note);
        });
      }}
      className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${cls}`}
    >
      {pending ? "…" : children}
    </button>
  );
}
