import { adminSearch } from "@/lib/admin-search";
import { getCurrentUser } from "@/lib/dal";
import { canAccessAdminPanel } from "@/lib/permissions";

/** Tìm nhanh cho bảng Ctrl+K của khu quản trị. Mỗi nhóm kết quả tự lọc theo quyền của người gọi. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!canAccessAdminPanel(user)) return Response.json({ error: "Không có quyền" }, { status: 403 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  try {
    return Response.json({ groups: await adminSearch(user!, q) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Tìm kiếm lỗi, thử lại" }, { status: 500 });
  }
}
