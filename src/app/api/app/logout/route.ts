import { appRoute } from "@/lib/app-api";
import { deleteSession } from "@/lib/session";

/** Đăng xuất bản web của app (/studio-app): xóa cookie phiên. App iOS / Android tự xóa khóa trong máy */
export async function POST(request: Request) {
  return appRoute(request, async () => {
    await deleteSession();
    return { ok: true };
  });
}
