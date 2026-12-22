import { appRoute, appStudio, formError, readBody, textFields } from "@/lib/app-api";
import { readClient, readClients } from "@/lib/app-data";
import { saveClientFor } from "@/lib/client-save";

export async function GET(request: Request) {
  return appRoute(request, async () => readClients(await appStudio()));
}

/** Thêm khách, sửa khi có `id`: { name, phone, email, address, source, note } */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const res = await saveClientFor(profile, textFields(await readBody(request)));
    if ("state" in res) throw formError(res.state, lang);
    return readClient(profile, res.savedId);
  });
}
