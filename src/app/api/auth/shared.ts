import { NextResponse, type NextRequest } from "next/server";

/** Quay về trang đăng nhập kèm mã lỗi (?loi=) mà LoginForm hiển thị thành câu thông báo; giữ ?next= */
export function loginError(req: NextRequest, code: string, next?: string) {
  const url = new URL("/login", req.nextUrl.origin);
  url.searchParams.set("loi", code);
  if (next) url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}
