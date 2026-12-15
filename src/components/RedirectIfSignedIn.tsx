import { redirect } from "next/navigation";
import { afterLogin } from "@/lib/auth-redirect";
import { getCurrentUser } from "@/lib/dal";

/**
 * Đặt trong <Suspense> ở trang đăng nhập/đăng ký: ai đã đăng nhập thì chuyển đi ngay,
 * tới ?next= nếu hợp lệ (vd. bấm "Tạo thiệp" khi đã đăng nhập), không thì trang chính theo quyền.
 * - area="user": mọi tài khoản đã đăng nhập (USER -> /, ADMIN -> /admin)
 * - area="admin": chỉ admin bị chuyển; tài khoản thường vẫn thấy form để đăng nhập bằng tài khoản admin
 */
export async function RedirectIfSignedIn({ area, searchParams }: { area: "user" | "admin"; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (user && (area === "user" || user.role === "ADMIN" || user.role === "STAFF")) {
    const next = (await searchParams)?.next;
    redirect(afterLogin(user.role, Array.isArray(next) ? next[0] : next));
  }
  return null;
}
