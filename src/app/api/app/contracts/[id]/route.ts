import { ApiError, appRoute, appStudio, readBody } from "@/lib/app-api";
import { readContract } from "@/lib/app-data";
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

/** { sent: true }: đã gửi link cho khách, nháp thành chờ ký */
export async function PATCH(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const { id } = await params;
    if ((await readBody(request)).sent === true) {
      await db.studioContract.updateMany({ where: { id, profileId: profile.id, status: "DRAFT" }, data: { status: "SENT", sentAt: new Date() } });
    }
    return read(profile, id);
  });
}
