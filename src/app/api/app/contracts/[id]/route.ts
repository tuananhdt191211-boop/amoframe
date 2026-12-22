import { ApiError, appRoute, appStudio, readBody } from "@/lib/app-api";
import { readContract } from "@/lib/app-data";
import { deleteContractFor, setContractCancelledFor } from "@/lib/contract-save";
import { db } from "@/lib/db";

type Ctx = RouteContext<"/api/app/contracts/[id]">;

async function read(profile: Awaited<ReturnType<typeof appStudio>>, id: string) {
  const contract = await readContract(profile, id);
  if (!contract) throw new ApiError("Không tìm thấy hợp đồng", 404);
  return contract;
}

export async function GET(request: Request, { params }: Ctx) {
  return appRoute(request, async () => read(await appStudio(), (await params).id));
}

/** { sent: true }: đã gửi link cho khách, nháp thành chờ ký | { cancelled: true / false }: hủy hoặc mở lại */
export async function PATCH(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const { id } = await params;
    const body = await readBody(request);
    if (body.sent === true) {
      await db.studioContract.updateMany({ where: { id, profileId: profile.id, status: "DRAFT" }, data: { status: "SENT", sentAt: new Date() } });
    }
    if (typeof body.cancelled === "boolean") await setContractCancelledFor(profile, id, body.cancelled);
    return read(profile, id);
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    if (!(await deleteContractFor(await appStudio(), (await params).id))) throw new ApiError("Không tìm thấy hợp đồng", 404);
    return { ok: true };
  });
}
