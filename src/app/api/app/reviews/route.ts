import { appRoute, appStudio, checkState, readBody, toForm } from "@/lib/app-api";
import { readReviews } from "@/lib/app-shop";
import { createReviewInviteFor } from "@/lib/review-save";
import { siteUrl } from "@/lib/site";
import { reviewPath } from "@/lib/studio-review-rules";

export async function GET(request: Request) {
  return appRoute(request, async () => readReviews(await appStudio()));
}

/** Tạo link mời đánh giá: { clientName, albumId?, clientId? }. Trả { link } */
export async function POST(request: Request) {
  return appRoute(request, async (lang) => {
    const res = await createReviewInviteFor(await appStudio(), toForm(await readBody(request)));
    checkState(res, lang);
    return { link: `${siteUrl()}${reviewPath(res.token!)}` };
  });
}
