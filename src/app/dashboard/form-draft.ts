"use client";

import { useCallback, useSyncExternalStore } from "react";
import { WEDDING_FORM_FIELDS, type WeddingFormValues } from "@/lib/wedding-form";

/**
 * Bản nháp form tạo/sửa thiệp lưu trong localStorage của trình duyệt (không lên server):
 * thoát trang, tải lại, đăng xuất rồi vào lại vẫn còn thông tin đang điền dở.
 * `base` = giá trị form lúc bắt đầu sửa; thiệp đã được lưu khác đi (sửa ở máy khác) thì bản nháp cũ bị bỏ qua.
 */
export type FormDraft = { v: WeddingFormValues; base: string; at: number };

/** Đọc localStorage một lần cho mỗi khóa: lưu nháp liên tục không làm form dựng lại */
const snapshot = new Map<string, string>();

function read(key: string) {
  if (!snapshot.has(key)) {
    let raw = "";
    try {
      raw = localStorage.getItem(key) ?? "";
    } catch {
      // Trình duyệt chặn localStorage: coi như không có nháp
    }
    snapshot.set(key, raw);
  }
  return snapshot.get(key)!;
}

const noSubscribe = () => () => {};

export function parseDraft(raw: string): FormDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<FormDraft>;
    if (!d || typeof d.at !== "number" || typeof d.base !== "string" || !d.v || typeof d.v !== "object") return null;
    // Chỉ nhận đúng các trường của form, đều là chuỗi
    const v = {} as WeddingFormValues;
    for (const k of WEDDING_FORM_FIELDS) {
      const val = (d.v as Record<string, unknown>)[k];
      if (typeof val === "string") v[k] = val;
    }
    return { v, base: d.base, at: d.at };
  } catch {
    return null;
  }
}

/**
 * `raw`: null = chưa đọc được (đang render ở server / lúc hydrate), "" = không có nháp, còn lại = JSON bản nháp.
 * Đọc sau hydrate để HTML server và trình duyệt khớp nhau.
 */
export function useFormDraft(key: string) {
  const raw = useSyncExternalStore<string | null>(noSubscribe, () => read(key), () => null);

  const save = useCallback(
    (v: WeddingFormValues, base: string) => {
      try {
        localStorage.setItem(key, JSON.stringify({ v, base, at: Date.now() } satisfies FormDraft));
      } catch {
        // Hết chỗ hoặc bị chặn: bỏ qua, form vẫn dùng bình thường
      }
    },
    [key],
  );

  const clear = useCallback(() => {
    try {
      localStorage.removeItem(key);
    } catch {}
  }, [key]);

  return { raw, save, clear };
}
