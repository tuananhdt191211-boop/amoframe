import { appRoute, appStudio, formError, readBody, refreshTags } from "@/lib/app-api";
import { readReviews } from "@/lib/app-shop";
import { deleteReviewInviteFor, replyReviewFor, setReviewHiddenFor } from "@/lib/review-save";
import { studioProfileTag } from "@/lib/studio-tags";

type Ctx = RouteContext<"/api/app/reviews/[id]">;

/** { hidden: true / false } | { reply: "…" } (trống = xóa câu trả lời) */
export async function PATCH(request: Request, { params }: Ctx) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const { id } = await params;
    const { hidden, reply } = await readBody(request);
    if (typeof hidden === "boolean") await setReviewHiddenFor(profile, id, hidden);
    if (typeof reply === "string") {
      const state = await replyReviewFor(profile, id, reply);
      if (!state?.ok) throw formError(state, lang);
    }
    refreshTags(studioProfileTag(profile.username));
    return readReviews(profile);
  });
}

/** Xóa lời mời chưa trả lời */
export async function DELETE(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    await deleteReviewInviteFor(profile, (await params).id);
    return readReviews(profile);
  });
}
