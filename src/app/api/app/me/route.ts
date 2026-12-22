import { appRoute, appUser } from "@/lib/app-api";
import { readMe } from "@/lib/app-data";

/** Hồ sơ của người đang đăng nhập, kèm khóa phiên mới */
export async function GET(request: Request) {
  return appRoute(request, async () => readMe(await appUser()));
}
