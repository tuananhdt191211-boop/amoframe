import { appRoute, appStudio } from "@/lib/app-api";
import { readOverview } from "@/lib/app-data";

export async function GET(request: Request) {
  return appRoute(request, async () => readOverview(await appStudio()));
}
