import { describe, expect, it } from "vitest";
import { isInAppBrowser } from "@/components/pwa/install";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko)";

describe("isInAppBrowser", () => {
  it.each([
    `${IPHONE} Mobile/15E148 Zalo iOS/650 ZaloTheme/light ZaloLanguage/vi`,
    `${ANDROID} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Zalo android/12100700 ZaloTheme/light`,
    `${IPHONE} Mobile/22F76 [FBAN/FBIOS;FBAV/520.0.0.38.101;FBDV/iPhone17,1]`,
    `${ANDROID} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/520.0.0.44.99;]`,
    `${IPHONE} Mobile/22F76 Instagram 390.0.0.28.85`,
  ])("nhận ra trình duyệt trong app: %s", (ua) => expect(isInAppBrowser(ua)).toBe(true));

  it.each([
    `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`,
    `${IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
    `${ANDROID} Chrome/140.0.0.0 Mobile Safari/537.36`,
    `${ANDROID} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`,
  ])("trình duyệt thật thì không: %s", (ua) => expect(isInAppBrowser(ua)).toBe(false));
});
