import { NextResponse, type NextRequest } from "next/server";
import { isIP } from "node:net";
import { SITE_PATHS, mainHost, usernameForHost } from "@/lib/custom-domain";
import { legacyPath } from "@/lib/legacy-routes";
import { siteUrl } from "@/lib/site";
import { SITE_LANG_COOKIE, hasEnglish, hrefIn } from "@/lib/site-lang";

/**
 * 1. Tên miền riêng của Studio (vd album.maystudio.vn, src/lib/custom-domain.ts): "/" là trang Studio, "/{album}" là album,
 *    tài nguyên (/_next, /api, /media, file tĩnh) và trang của chính Studio đó đi qua; mọi đường dẫn khác chuyển về web chính.
 * 2. Trang chủ "/": có cookie phiên thì đổi sang trang chủ cá nhân /home (src/app/home), "/about" = trang giới thiệu.
 * 0. Đường dẫn tiếng Việt cũ: 308 sang đường dẫn tiếng Anh (src/lib/legacy-routes.ts).
 * 3. Trên web chính: kiểm tra lạc quan, không có cookie phiên thì chuyển về trang đăng nhập ngay (HTTP 307).
 *    Đây KHÔNG phải lớp bảo mật chính: quyền truy cập thật được kiểm tra trong src/lib/dal.ts.
 */
export async function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  if (isCustomHost(host)) return customDomain(request, host);

  const { pathname } = request.nextUrl;
  // Đường dẫn tiếng Việt cũ (thiệp đã gửi, link đã chia sẻ, Google): chuyển hẳn sang đường dẫn tiếng Anh
  const moved = legacyPath(pathname);
  if (moved) {
    const url = request.nextUrl.clone();
    url.pathname = moved;
    return NextResponse.redirect(url, 308);
  }
  // Trang chủ: người đã đăng nhập thấy trang chủ cá nhân (/home), khách thấy trang giới thiệu tĩnh.
  // /about luôn là trang giới thiệu (link "Bảng giá" cho cả người đã đăng nhập).
  if (pathname === "/" && request.cookies.has("session")) return NextResponse.rewrite(new URL(`/home${request.nextUrl.search}`, request.url));
  // Khách đã chọn English (nút VI / EN): trang tiếng Việt có bản dịch thì sang thẳng bản /en
  if (request.cookies.get(SITE_LANG_COOKIE)?.value === "en" && hasEnglish(pathname)) {
    return NextResponse.redirect(new URL(hrefIn("en", pathname) + request.nextUrl.search, request.url));
  }
  if (pathname === "/home") return NextResponse.redirect(new URL(`/${request.nextUrl.search}`, request.url));
  if (pathname === "/about") return NextResponse.rewrite(new URL(`/${request.nextUrl.search}`, request.url));
  if (!/^\/(dashboard|admin)(\/|$)|^\/preview$/.test(pathname)) return NextResponse.next();
  if (pathname === "/admin/login") return NextResponse.next();
  if (!request.cookies.has("session")) {
    const url = new URL(pathname.startsWith("/admin") ? "/admin/login" : "/login", request.url);
    // Đăng nhập xong quay lại đúng trang đang định vào (VD /dashboard/new?mau=...)
    url.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

/** Tên miền lạ có dấu chấm, không phải IP, không phải web chính / bản xem trước Vercel / máy nội bộ */
function isCustomHost(host: string) {
  if (!host.includes(".") || isIP(host)) return false;
  const main = mainHost();
  return host !== main && !host.endsWith(`.${main}`) && !/(^|\.)(vercel\.app|localhost|local|internal)$/.test(host);
}

async function customDomain(request: NextRequest, host: string) {
  const username = await usernameForHost(host).catch(() => null);
  if (!username) {
    return new NextResponse("<!doctype html><meta charset=utf-8><title>Chưa kết nối</title><p style='font:16px system-ui;padding:2rem'>Tên miền này chưa được kết nối với Studio nào.", {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  const { pathname } = request.nextUrl;
  const own = `/studio/${username}`;
  // Tài nguyên, API, ảnh và trang của chính Studio này: giữ nguyên
  if (/^\/(_next|api|media)\//.test(pathname) || /\.[a-z0-9]{2,5}$/i.test(pathname) || pathname === own || pathname.startsWith(`${own}/`)) {
    return NextResponse.next();
  }
  const url = request.nextUrl.clone();
  if (pathname === "/") {
    url.pathname = own;
    return NextResponse.rewrite(url);
  }
  const album = pathname.match(/^\/([a-z0-9][a-z0-9-]{0,80})(\/unlock|\/mo-khoa|\/print|\/dat-in)?\/?$/);
  if (album && !SITE_PATHS.has(album[1])) {
    url.pathname = `${own}/${album[1]}${album[2] === "/print" || album[2] === "/dat-in" ? "/print" : album[2] ? "/unlock" : ""}`;
    return NextResponse.rewrite(url);
  }
  // Phần còn lại của web (đăng nhập, Khám phá, Studio khác…) mở ở tên miền chính
  return NextResponse.redirect(new URL(pathname + request.nextUrl.search, siteUrl()));
}

export const config = {
  // Chạy cho mọi trang (để nhận tên miền riêng), trừ file tĩnh build sẵn của Next
  matcher: ["/((?!_next/static|_next/image).*)"],
};
