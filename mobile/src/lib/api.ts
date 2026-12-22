import type { AppError } from "@web/app-types";
import { Platform } from "react-native";

/**
 * Gọi API của Amoframe (src/app/api/app trên web). Mặc định là web thật; EXPO_PUBLIC_API_URL để trỏ sang máy chủ khác khi thử.
 * Bản web (/studio-app) đăng nhập bằng cookie, gọi cùng địa chỉ với trang (web không mở CORS).
 */
const SITE = "https://thiepxinh.vercel.app";
export const BASE = (process.env.EXPO_PUBLIC_API_URL || (Platform.OS === "web" ? "" : SITE)).replace(/\/$/, "");

let token: string | null = null;
let lang = "vi";
let onExpired: () => void = () => {};
export const setApiToken = (t: string | null) => void (token = t);
export const setApiLang = (l: string) => void (lang = l);
export const setOnExpired = (fn: () => void) => void (onExpired = fn);

export const authHeaders = (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});
/** Ảnh Studio cần khóa đăng nhập: truyền thẳng vào expo-image */
export const photoSource = (id: string, variant: "thumb" | "preview" = "thumb") => ({ uri: `${BASE}/api/studio/media/${id}?variant=${variant}`, ...(token && { headers: authHeaders() }) });
/** Ảnh hồ sơ Studio; hồ sơ đang ẩn và logo đóng dấu chỉ chủ mới xem được */
export const fileSource = (path: string) => ({ uri: BASE + path, ...(token && { headers: authHeaders() }) });

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
    readonly conflict = false,
  ) {
    super(message);
  }
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

const say = (vi: string, en: string) => (lang === "en" ? en : vi);

/** Body là object thì gửi JSON, là byte / Blob thì gửi thẳng */
export async function request<T>(method: string, path: string, body?: object, timeout = 20_000): Promise<T> {
  const raw = body instanceof Uint8Array || (typeof Blob !== "undefined" && body instanceof Blob);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  let status = 0;
  let data: unknown = null;
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: { "Accept-Language": lang, ...authHeaders(), ...(body && { "Content-Type": raw ? "application/octet-stream" : "application/json" }) },
      signal: abort.signal,
      ...(body && { body: raw ? (body as BodyInit) : JSON.stringify(body) }),
    });
    status = res.status;
    data = await res.json().catch(() => null);
  } catch {
    throw new ApiError(say("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.", "Cannot reach the server. Check your connection and try again."), 0);
  } finally {
    clearTimeout(timer);
  }
  if (status >= 200 && status < 300 && data !== null) return data as T;
  if (status === 401 && (token || (Platform.OS === "web" && !/\/(login|logout|me)$/.test(path)))) onExpired();
  const err = data as AppError | null;
  throw new ApiError(err?.error ?? say("Máy chủ gặp lỗi. Hãy thử lại sau.", "The server had a problem. Please try again later."), status, err?.fields, err?.conflict);
}
