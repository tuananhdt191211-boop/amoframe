import { appRoute, appStudio, formError, readBody, textFields } from "@/lib/app-api";
import type { AppContractSettings } from "@/lib/app-types";
import { saveContractSettingsFor } from "@/lib/contract-save";
import { defaultTerms } from "@/lib/contracts";
import { db } from "@/lib/db";

async function read({ id, role }: Awaited<ReturnType<typeof appStudio>>): Promise<AppContractSettings> {
  const p = await db.creatorProfile.findUniqueOrThrow({ where: { id }, select: { bankBin: true, bankAccountNo: true, bankAccountName: true, contractPhone: true, contractAddress: true, contractTerms: true, contactZalo: true } });
  return {
    bankBin: p.bankBin ?? "",
    bankAccountNo: p.bankAccountNo ?? "",
    bankAccountName: p.bankAccountName ?? "",
    contractPhone: p.contractPhone ?? p.contactZalo ?? "",
    contractAddress: p.contractAddress ?? "",
    contractTerms: p.contractTerms ?? "",
    defaultTerms: defaultTerms(role),
  };
}

export async function GET(request: Request) {
  return appRoute(request, async () => read(await appStudio()));
}

export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const state = await saveContractSettingsFor(profile, textFields(await readBody(request)));
    if (!state?.ok) throw formError(state, lang);
    return read(profile);
  });
}
