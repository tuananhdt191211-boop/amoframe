import "server-only";
import { cacheTag } from "next/cache";
import { getSettings } from "./settings";

export const SITE_VERIFICATION_TAG = "site-verification";

/** Mã xác minh chủ web với Google Search Console và Meta (admin nhập ở /admin/settings?tab=tich-hop); có cache để trang chủ vẫn là trang tĩnh */
export async function getSiteVerification() {
  "use cache";
  cacheTag(SITE_VERIFICATION_TAG);
  const s = await getSettings();
  return { google: s.GOOGLE_SITE_VERIFICATION, facebook: s.FACEBOOK_DOMAIN_VERIFICATION };
}
