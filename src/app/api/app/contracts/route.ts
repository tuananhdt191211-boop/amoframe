import { appRoute, appStudio } from "@/lib/app-api";
import { readContracts } from "@/lib/app-data";

export async function GET(request: Request) {
  return appRoute(request, async () => readContracts(await appStudio()));
}
