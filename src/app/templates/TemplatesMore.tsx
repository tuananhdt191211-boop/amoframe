"use client";

import { PAGE_SIZE, setPaging, usePaging } from "./paging";

/** Nút "Xem thêm mẫu" dưới lưới thẻ; hết mẫu thì ẩn */
export function TemplatesMore({ lang, total }: { lang: "vi" | "en"; total: number }) {
  const { shown, matches } = usePaging();
  const all = matches ?? total;
  if (shown >= all) return null;
  return (
    <div className="mt-12 flex flex-col items-center gap-3 text-center">
      <p className="text-sm text-[var(--lx-dim)]">{lang === "en" ? `Showing ${shown} of ${all} templates` : `Đang xem ${shown} trên ${all} mẫu`}</p>
      <button type="button" className="btn-secondary min-h-12 min-w-56" onClick={() => setPaging({ shown: shown + PAGE_SIZE * 2 })}>
        {lang === "en" ? "Show more templates" : "Xem thêm mẫu"}
      </button>
    </div>
  );
}
