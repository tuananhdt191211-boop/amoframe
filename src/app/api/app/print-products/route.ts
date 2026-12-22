import { appRoute, appStudio, checkState, readBody, toForm } from "@/lib/app-api";
import { readPrints } from "@/lib/app-shop";
import { db } from "@/lib/db";
import { movePrintProductFor, savePrintProductFor } from "@/lib/print-save";

/** Thêm sản phẩm in, sửa khi có `id`. Trả lại cả bảng giá */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    checkState(await savePrintProductFor(profile, toForm(await readBody(request))), lang);
    return readPrints(profile);
  });
}

/** { id, move: -1 | 1 }: lên / xuống một bậc */
export async function PATCH(request: Request) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const { id, move } = await readBody(request);
    if (typeof id === "string" && (move === -1 || move === 1)) await movePrintProductFor(profile, id, move);
    return readPrints(profile);
  });
}

/** Xóa ?id= khỏi bảng giá, đơn cũ giữ nguyên */
export async function DELETE(request: Request) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    await db.studioPrintProduct.deleteMany({ where: { id: new URL(request.url).searchParams.get("id") ?? "", profileId: profile.id } });
    return readPrints(profile);
  });
}
