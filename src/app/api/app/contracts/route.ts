import { appRoute, appStudio, formError, readBody, textFields } from "@/lib/app-api";
import { readContracts } from "@/lib/app-data";
import { saveContractFor } from "@/lib/contract-save";

export async function GET(request: Request) {
  return appRoute(request, async () => readContracts(await appStudio()));
}

/** Lưu hợp đồng, sửa khi có `id`. Các ô giống form trên web, `items` và `payments` là mảng. Trả { contractId, resign, existed? } */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const { items, payments, ...body } = await readBody(request);
    const res = await saveContractFor(profile, { ...textFields(body), items: JSON.stringify(items ?? []), payments: JSON.stringify(payments ?? []) });
    if ("state" in res) throw formError(res.state, lang);
    return res;
  });
}
