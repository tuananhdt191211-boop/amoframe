import { ApiError, appRoute, appStudio } from "@/lib/app-api";
import type { AppContractForm } from "@/lib/app-types";
import { contractToEdit, newContractDraft, readPackages } from "@/lib/contract-draft";
import { db } from "@/lib/db";

/** Nội dung điền sẵn cho màn soạn hợp đồng: ?id= (sửa) | ?booking= (từ lịch) | ?client= (từ hồ sơ khách) | trống */
export async function GET(request: Request) {
  return appRoute(request, async (): Promise<AppContractForm> => {
    const studio = await appStudio();
    const q = new URL(request.url).searchParams;
    const id = q.get("id");
    const [settings, packages, saved] = await Promise.all([
      db.creatorProfile.findUniqueOrThrow({ where: { id: studio.id }, select: { contractTerms: true, bankAccountNo: true } }),
      readPackages(studio),
      id ? contractToEdit(studio, id) : null,
    ]);
    if (id && !saved) throw new ApiError("Không tìm thấy hợp đồng", 404);
    const base = { hasBank: !!settings.bankAccountNo, packages };
    if (saved) return { ...base, ...saved };
    const draft = await newContractDraft({ ...studio, contractTerms: settings.contractTerms }, { bookingId: q.get("booking") ?? undefined, clientId: q.get("client") ?? undefined });
    return "existingId" in draft ? draft : { ...base, number: null, cancelled: false, initial: draft.initial };
  });
}
