import { ApiError, appRoute, appStudio, formError, readBody, refreshBookings } from "@/lib/app-api";
import { bookingsBetween, readBookings } from "@/lib/app-data";
import { isDayKey } from "@/lib/booking";
import { saveBookingFor } from "@/lib/booking-save";

/** Lịch trong khoảng ?from=YYYY-MM-DD&to=YYYY-MM-DD (tối đa 500 lịch) */
export async function GET(request: Request) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const q = new URL(request.url).searchParams;
    const [from, to] = [q.get("from"), q.get("to")];
    if (!isDayKey(from) || !isDayKey(to) || to < from) throw new ApiError("Yêu cầu không hợp lệ");
    return bookingsBetween(profile, from, to);
  });
}

/** Thêm lịch, hoặc sửa khi có `id`. Các ô giống form Lịch trên web; `force: "on"` để lưu dù trùng */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const input = Object.fromEntries(Object.entries(await readBody(request)).filter((e): e is [string, string] => typeof e[1] === "string"));
    const res = await saveBookingFor(profile, input);
    if ("error" in res) throw formError(res.error, lang);
    refreshBookings(profile);
    return (await readBookings(profile, { id: res.savedId }))[0];
  });
}
