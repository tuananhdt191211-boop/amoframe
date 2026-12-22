import { appRoute, appStudio, formError, readBody, refreshTags, textFields } from "@/lib/app-api";
import { readPackages } from "@/lib/contract-draft";
import { savePackageFor } from "@/lib/contract-save";
import { db } from "@/lib/db";
import { studioProfileTag } from "@/lib/studio-tags";

export async function GET(request: Request) {
  return appRoute(request, async () => readPackages(await appStudio()));
}

/** Thêm gói, sửa khi có `id`: { name, priceVnd, details, showPublic: "on" }. Trả cả danh sách */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const state = await savePackageFor(profile, textFields(await readBody(request)));
    if (!state?.ok) throw formError(state, lang);
    refreshTags(studioProfileTag(profile.username));
    return readPackages(profile);
  });
}

/** Xóa gói ?id= (hợp đồng đã lập giữ nguyên hạng mục) */
export async function DELETE(request: Request) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    await db.studioPackage.deleteMany({ where: { id: new URL(request.url).searchParams.get("id") ?? "", profileId: profile.id } });
    refreshTags(studioProfileTag(profile.username));
    return readPackages(profile);
  });
}
