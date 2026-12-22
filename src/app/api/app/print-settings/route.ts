import { appRoute, appStudio, checkState, readBody, toForm } from "@/lib/app-api";
import { readPrints } from "@/lib/app-shop";
import { savePrintSettingsFor } from "@/lib/print-save";

/** Cách giao ảnh in: { ship: "none" | "free" | "fee", shipFee, pickup, note } */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    checkState(await savePrintSettingsFor(profile, toForm(await readBody(request))), lang);
    return readPrints(profile);
  });
}
