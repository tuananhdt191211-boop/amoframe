import { ApiError, appRoute, appStudio } from "@/lib/app-api";
import { readClient } from "@/lib/app-data";
import { deleteClientFor } from "@/lib/client-save";

export async function GET(request: Request, { params }: RouteContext<"/api/app/clients/[id]">) {
  return appRoute(request, async () => {
    const client = await readClient(await appStudio(), (await params).id);
    if (!client) throw new ApiError("Không tìm thấy khách này", 404);
    return client;
  });
}

/** Chỉ xóa được khách chưa có lịch và hợp đồng */
export async function DELETE(request: Request, { params }: RouteContext<"/api/app/clients/[id]">) {
  return appRoute(request, async () => {
    if (!(await deleteClientFor(await appStudio(), (await params).id))) throw new ApiError("Khách đã có lịch hoặc hợp đồng nên không xóa được");
    return { ok: true };
  });
}
