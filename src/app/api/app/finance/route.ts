import { appRoute, appStudio, formError, readBody } from "@/lib/app-api";
import { readFinance } from "@/lib/app-data";
import { dayKey, isMonthKey } from "@/lib/booking";
import { db } from "@/lib/db";
import { saveLedgerFor } from "@/lib/ledger-save";

/** Thu chi của ?month=YYYY-MM (mặc định tháng này) và 5 tháng trước đó */
export async function GET(request: Request) {
  return appRoute(request, async () => {
    const month = new URL(request.url).searchParams.get("month");
    return readFinance(await appStudio(), isMonthKey(month) ? month : dayKey(new Date()).slice(0, 7));
  });
}

/** Ghi một khoản: { kind, amountVnd, category, day, note?, clientId? } */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const input = Object.fromEntries(Object.entries(await readBody(request)).map(([k, v]) => [k, typeof v === "string" ? v : ""]));
    const res = await saveLedgerFor(profile, input);
    if (!res?.ok) throw formError(res, lang);
    return { ok: true };
  });
}

/** Xóa một khoản tự ghi: ?id= */
export async function DELETE(request: Request) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const id = new URL(request.url).searchParams.get("id") ?? "";
    await db.studioLedger.deleteMany({ where: { id: id.replace(/^l:/, ""), profileId: profile.id } });
    return { ok: true };
  });
}
