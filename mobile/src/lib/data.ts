import { useFocusEffect } from "expo-router";
import { useCallback, useState, useSyncExternalStore } from "react";
import { errorText, request } from "./api";

/**
 * Bộ nhớ đệm nhỏ cho các màn đọc dữ liệu: mở lại màn thì hiện ngay bản cũ rồi tải bản mới.
 * Chỉ nằm trong RAM, không ghi dữ liệu khách ra máy; đăng xuất là xóa.
 */
const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function setCached(path: string, value: unknown) {
  cache.set(path, value);
  emit();
}
export function clearCache() {
  cache.clear();
  emit();
}

/** Đọc `/api/app/<path>`; tải lại mỗi lần màn được mở tới. path null = chưa đọc */
export function useData<T>(path: string | null) {
  const data = useSyncExternalStore(subscribe, () => (path ? (cache.get(path) as T | undefined) : undefined), () => undefined);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!path) return;
    try {
      setCached(path, await request<T>("GET", `/api/app/${path}`));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [path]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };
  return { data, error, refreshing, refresh, load };
}
