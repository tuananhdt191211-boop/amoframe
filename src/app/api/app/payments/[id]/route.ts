import { ApiError, appRoute, appStudio, readBody } from "@/lib/app-api";
import { setPaymentPaidFor } from "@/lib/contract-payments";

/** { paid }: đợt thanh toán hợp đồng đã nhận / chưa nhận tiền */
export async function PATCH(request: Request, { params }: RouteContext<"/api/app/payments/[id]">) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const { paid } = await readBody(request);
    if (typeof paid !== "boolean") throw new ApiError("Yêu cầu không hợp lệ");
    if (!(await setPaymentPaidFor(profile, (await params).id, paid))) throw new ApiError("Không tìm thấy đợt thanh toán", 404);
    return { ok: true };
  });
}
