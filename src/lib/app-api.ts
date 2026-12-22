import "server-only";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import type { AppError } from "./app-types";
import { bookingTag } from "./booking";
import { getCurrentUser } from "./dal";
import { db } from "./db";
import type { SiteLang } from "./site-lang";
import { stateIn } from "./site-messages";
import { isCreatorRole, studioProfileTag } from "./studio-tags";
import type { FormState } from "./validation";

/**
 * Khung chung cho API của app điện thoại (src/app/api/app): đăng nhập bằng `Authorization: Bearer <khóa phiên>`
 * (đọc trong getSession), trả JSON, lỗi theo ngôn ngữ app gửi trong Accept-Language, không cho cache.
 */

const NO_STORE = { "Cache-Control": "private, no-store" };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly extra: Omit<AppError, "error"> = {},
  ) {
    super(message);
  }
}

export const appLang = (request: Request): SiteLang => (request.headers.get("accept-language")?.toLowerCase().startsWith("en") ? "en" : "vi");

export const readBody = async (request: Request) => {
  const body: unknown = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
};

/** Chạy một route: ApiError thành JSON lỗi đã dịch, lỗi lạ thành 500 không lộ chi tiết */
export async function appRoute<T>(request: Request, run: (lang: SiteLang) => Promise<T>) {
  const lang = appLang(request);
  try {
    return NextResponse.json(await run(lang), { headers: NO_STORE });
  } catch (e) {
    const known = e instanceof ApiError;
    if (!known) console.error("app api:", e);
    const { error } = stateIn(lang, { error: known ? e.message : "Có lỗi xảy ra, vui lòng thử lại" });
    return NextResponse.json({ error, ...(known ? e.extra : {}) } satisfies AppError, { status: known ? e.status : 500, headers: NO_STORE });
  }
}

export async function appUser() {
  const user = await getCurrentUser();
  if (!user) throw new ApiError("Vui lòng đăng nhập lại", 401);
  return user;
}

/** Studio của người đang đăng nhập; chỉ thợ ảnh / họa sĩ mới dùng được các màn làm việc */
export async function appStudio() {
  const user = await appUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true, username: true, displayName: true } });
  if (!profile || !isCreatorRole(profile.role)) throw new ApiError("Vui lòng tạo hồ sơ Studio trước", 403);
  return { ...profile, userId: user.id };
}

/** Lỗi form của các hàm dùng chung với web → lỗi API */
export function formError(state: FormState, lang: SiteLang): ApiError {
  const s = stateIn(lang, state);
  const fields = Object.fromEntries(Object.entries(s?.errors ?? {}).flatMap(([k, v]) => (v?.[0] ? [[k, v[0]]] : [])));
  const conflict = s?.values?.conflict === "1";
  // Câu "tích Vẫn lưu dù trùng lịch" chỉ đúng với form web; app hỏi lại bằng hộp thoại riêng
  const message = conflict ? s?.message?.replace(/ (Nếu bạn|If you can) .*$/, "") : s?.message;
  return new ApiError(Object.values(fields)[0] ?? message ?? "Có lỗi xảy ra, vui lòng thử lại", conflict ? 409 : 400, { fields, ...(conflict && { conflict }) });
}

/** Các ô dạng chữ của body, như form trên web gửi lên */
export const textFields = (body: Record<string, unknown>) => Object.fromEntries(Object.entries(body).filter((e): e is [string, string] => typeof e[1] === "string"));

/** Body JSON → FormData cho các hàm lưu dùng chung với form web: true → "on", mảng → nhiều giá trị cùng tên */
export function toForm(body: Record<string, unknown>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(body)) {
    for (const x of Array.isArray(v) ? v : [v]) {
      if (typeof x === "string" || typeof x === "number") form.append(k, String(x));
      else if (x === true) form.append(k, "on");
    }
  }
  return form;
}

/** Lỗi dạng { error, fieldErrors } của các hàm Studio → lỗi API */
export function checkState(state: { error?: string; fieldErrors?: Record<string, string[] | undefined> }, lang: SiteLang) {
  if (!state.error) return;
  const s = stateIn(lang, state);
  throw new ApiError(s.error!, 400, { fields: Object.fromEntries(Object.entries(s.fieldErrors ?? {}).flatMap(([k, v]) => (v?.[0] ? [[k, v[0]]] : []))) });
}

export const refreshTags = (...tags: string[]) => tags.forEach((tag) => revalidateTag(tag, { expire: 0 }));

/** Lịch đổi: làm mới lịch trống và trang Studio công khai (route handler không dùng được updateTag) */
export function refreshBookings(profile: { id: string; username: string }) {
  revalidateTag(bookingTag(profile.id), { expire: 0 });
  revalidateTag(studioProfileTag(profile.username), { expire: 0 });
}
