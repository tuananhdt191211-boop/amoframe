import { ApiError, appRoute, appStudio } from "@/lib/app-api";
import { readClient } from "@/lib/app-data";

export async function GET(request: Request, { params }: RouteContext<"/api/app/clients/[id]">) {
  return appRoute(request, async () => {
    const client = await readClient(await appStudio(), (await params).id);
    if (!client) throw new ApiError("Không tìm thấy khách này", 404);
    return client;
  });
}
