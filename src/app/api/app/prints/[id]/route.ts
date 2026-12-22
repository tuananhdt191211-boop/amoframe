import { ApiError, appRoute, appStudio, readBody } from "@/lib/app-api";
import { readPrint } from "@/lib/app-shop";
import { setPrintPaidFor, setPrintStatusFor } from "@/lib/print-save";

type Ctx = RouteContext<"/api/app/prints/[id]">;

async function read(profile: Awaited<ReturnType<typeof appStudio>>, id: string) {
  const order = await readPrint(profile, id);
  if (!order) throw new ApiError("Không tìm thấy đơn in", 404);
  return order;
}

export async function GET(request: Request, { params }: Ctx) {
  return appRoute(request, async () => read(await appStudio(), (await params).id));
}

/** { status } chuyển bước | { paid: true / false } */
export async function PATCH(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const { id } = await params;
    const { status, paid } = await readBody(request);
    if (typeof status === "string") await setPrintStatusFor(profile, id, status);
    if (typeof paid === "boolean") await setPrintPaidFor(profile, id, paid);
    return read(profile, id);
  });
}
