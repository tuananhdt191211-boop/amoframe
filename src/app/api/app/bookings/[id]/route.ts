import { ApiError, appRoute, appStudio, readBody, refreshBookings } from "@/lib/app-api";
import { readBookings } from "@/lib/app-data";
import { setBookingStatusFor, setDepositPaidFor } from "@/lib/booking-save";
import { db } from "@/lib/db";
import { stateIn } from "@/lib/site-messages";

type Ctx = RouteContext<"/api/app/bookings/[id]">;
const STATUSES = ["CONFIRMED", "DONE", "CANCELLED"] as const;

export async function GET(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const [b] = await readBookings(await appStudio(), { id: (await params).id });
    if (!b) throw new ApiError("Không tìm thấy lịch này.", 404);
    return b;
  });
}

/** { status, force?, reason? } hoặc { depositPaid } */
export async function PATCH(request: Request, { params }: Ctx) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const { id } = await params;
    const body = await readBody(request);
    if (typeof body.depositPaid === "boolean") await setDepositPaidFor(profile, id, body.depositPaid);
    const status = STATUSES.find((s) => s === body.status);
    if (status) {
      const res = stateIn(lang, await setBookingStatusFor(profile, id, status, { force: body.force === true, reason: typeof body.reason === "string" ? body.reason : undefined }));
      if (!res.ok) throw new ApiError(res.message ?? "Có lỗi xảy ra, vui lòng thử lại", res.conflict ? 409 : 404, res.conflict ? { conflict: true } : {});
      refreshBookings(profile);
    }
    const [b] = await readBookings(profile, { id });
    if (!b) throw new ApiError("Không tìm thấy lịch này.", 404);
    return b;
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    await db.studioBooking.deleteMany({ where: { id: (await params).id, profileId: profile.id } });
    refreshBookings(profile);
    return { ok: true };
  });
}
