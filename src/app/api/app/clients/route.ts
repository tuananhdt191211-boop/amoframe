import { appRoute, appStudio } from "@/lib/app-api";
import { readClients } from "@/lib/app-data";

export async function GET(request: Request) {
  return appRoute(request, async () => readClients(await appStudio()));
}
