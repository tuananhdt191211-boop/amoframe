/**
 * Website song ngữ (giao diện site, không phải thiệp cưới: thiệp có i18n riêng trong src/templates/i18n.ts).
 * Bản tiếng Anh nằm dưới tiền tố /en (src/app/en/**): cùng component với bản tiếng Việt, nhận `lang`, nên vẫn là trang tĩnh
 * và được Google lập chỉ mục riêng. Trang chưa dịch thì link tiếng Anh trỏ về bản tiếng Việt.
 * Lựa chọn của khách lưu ở cookie SITE_LANG_COOKIE (nút VI / EN, `SiteLangSwitch`); src/proxy.ts đưa khách đã chọn English
 * từ trang tiếng Việt sang bản /en tương ứng.
 */

import { CREATE_HREF } from "./auth-redirect";

export type SiteLang = "vi" | "en";
export const SITE_LANG_COOKIE = "site_lang";

/**
 * Chạy trong <head> trước khi vẽ: đặt <html data-lang lang> theo trang /en hoặc cookie, để <T> chỉ hiện đúng một bản ngay từ đầu.
 * Thiệp cưới (/invite, /preview) có ngôn ngữ riêng của thiệp nên không theo cookie.
 */
export const SITE_LANG_SCRIPT = `(function(){try{var p=location.pathname,d=document.documentElement;
var en=/^\\/en(\\/|$)/.test(p)||(!/^\\/(invite|preview|slideshow)(\\/|$)/.test(p)&&/(^|; )${"site_lang"}=en(;|$)/.test(document.cookie));
d.setAttribute("data-lang",en?"en":"vi");if(en)d.lang="en";}catch(e){}})();`;

/** Các trang đã có bản tiếng Anh (đường dẫn tiếng Việt). Thêm trang mới: tạo src/app/en/<đường dẫn> rồi thêm vào đây. */
export const EN_PATHS = ["/", "/templates", "/login", "/signup", "/forgot-password", "/reset-password"] as const;
const EN_SET = new Set<string>(EN_PATHS);
/** Trang động đã dịch (mọi id): /templates/{id} */
const EN_PATTERNS = [/^\/templates\/[a-z0-9-]+$/];
const translated = (path: string) => EN_SET.has(path) || EN_PATTERNS.some((re) => re.test(path));

/** "/about" là trang chủ giới thiệu (cho người đã đăng nhập) */
const ALIAS: Record<string, string> = { "/about": "/" };

/** Đường dẫn tiếng Việt có bản tiếng Anh không */
export const hasEnglish = (path: string) => translated(ALIAS[path] ?? path);

/** Link nội bộ theo ngôn ngữ: trang đã dịch thì thêm /en (giữ ?query và #hash), trang chưa dịch giữ nguyên */
export function hrefIn(lang: SiteLang, href: string): string {
  if (lang === "vi" || !href.startsWith("/") || href.startsWith("/en/") || href === "/en") return href;
  const m = /^([^?#]*)(.*)$/.exec(href)!;
  const path = ALIAS[m[1]] ?? m[1];
  if (!translated(path)) return href;
  return (path === "/" ? "/en" : `/en${path}`) + m[2];
}

/**
 * Nút "Tạo thiệp" theo ngôn ngữ: bản tiếng Anh đăng ký ở /en/signup rồi vào form tạo thiệp với ngôn ngữ thiệp chọn sẵn là English.
 * `template`: mẫu chọn sẵn (trang xem thử mẫu).
 */
export function createHrefIn(lang: SiteLang, template?: string) {
  if (lang === "vi") return template ? `/dashboard/new?mau=${template}` : CREATE_HREF;
  const next = `/dashboard/new?lang=en${template ? `&mau=${template}` : ""}`;
  return `/en/signup?next=${encodeURIComponent(next)}`;
}

/** Đường dẫn tiếng Việt của một trang /en/... */
export function viPath(path: string) {
  if (path === "/en") return "/";
  return path.startsWith("/en/") ? path.slice(3) : path;
}

/** Bản ngôn ngữ kia của trang hiện tại (cho nút VI / EN) */
export function switchHref(path: string, to: SiteLang) {
  const vi = viPath(path);
  return to === "vi" ? vi : hrefIn("en", vi);
}

/** Thẻ hreflang cho metadata của một trang có hai bản */
export function langAlternates(viHref: string, lang: SiteLang) {
  const en = hrefIn("en", viHref);
  return { canonical: lang === "en" ? en : viHref, languages: { vi: viHref, en, "x-default": viHref } };
}

/** Tiền: tiếng Việt "89.000đ", tiếng Anh "89,000 VND" */
export function moneyIn(lang: SiteLang, vnd: number) {
  return lang === "en" ? `${vnd.toLocaleString("en-US")} VND` : `${vnd.toLocaleString("vi-VN")}đ`;
}

/** Chữ dùng chung trên các trang công khai */
export const SITE_TEXT = {
  vi: {
    login: "Đăng nhập",
    signup: "Đăng ký",
    create: "Tạo thiệp",
    createFree: "Tạo thiệp miễn phí",
    myInvitations: "Thiệp của tôi",
    templates: "Mẫu thiệp",
    letters: "Thiệp thư tay",
    photobook: "Photobook",
    vendors: "Studio cưới",
    moments: "Khoảnh khắc",
    explore: "Khám phá",
    community: "Cộng đồng",
    blog: "Blog",
    pricing: "Bảng giá",
    features: "Tính năng",
    privacy: "Chính sách quyền riêng tư",
    privacyShort: "Quyền riêng tư",
    terms: "Điều khoản sử dụng",
    termsShort: "Điều khoản",
    refund: "Chính sách hoàn tiền",
    refundShort: "Hoàn tiền",
    and: "và",
    preview: "Xem thử",
    free: "Miễn phí",
    language: "Ngôn ngữ",
  },
  en: {
    login: "Log in",
    signup: "Sign up",
    create: "Get started",
    createFree: "Create a free invitation",
    myInvitations: "My invitations",
    templates: "Templates",
    letters: "Letters",
    photobook: "Photobook",
    vendors: "Wedding studios",
    moments: "Moments",
    explore: "Explore",
    community: "Community",
    blog: "Blog",
    pricing: "Pricing",
    features: "Features",
    privacy: "Privacy policy",
    privacyShort: "Privacy",
    terms: "Terms of use",
    termsShort: "Terms",
    refund: "Refund policy",
    refundShort: "Refunds",
    and: "and",
    preview: "Preview",
    free: "Free",
    language: "Language",
  },
} satisfies Record<SiteLang, Record<string, string>>;
