import { appRoute, appStudio } from "@/lib/app-api";
import { readPrints } from "@/lib/app-shop";

/** Đơn in, bảng giá và cách giao */
export async function GET(request: Request) {
  return appRoute(request, async () => readPrints(await appStudio()));
}
