"use client";

import { useSyncExternalStore } from "react";

/**
 * Số thẻ đang hiện trong thư viện mẫu. Cả hơn 700 thẻ đã có sẵn trong HTML (Google đọc được mọi link);
 * TemplateFilters ẩn phần sau bằng CSS, nút "Xem thêm" (TemplatesMore) tăng dần. Hai nơi dùng chung kho này.
 */
export const PAGE_SIZE = 24;
type State = { shown: number; matches: number | null };
let state: State = { shown: PAGE_SIZE, matches: null };
const INITIAL = state;
const listeners = new Set<() => void>();

export function setPaging(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const usePaging = () => useSyncExternalStore(subscribe, () => state, () => INITIAL);
