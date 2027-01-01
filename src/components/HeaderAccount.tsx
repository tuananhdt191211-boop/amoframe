import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { userAvatarUrl } from "@/lib/avatar";
import { getMenuUser } from "@/lib/dal";
import { createHrefIn, hrefIn, type SiteLang } from "@/lib/site-lang";
import { S } from "@/components/T";

function GuestLinks({ lang }: { lang?: SiteLang }) {
  return (
    <>
      <Link href={hrefIn(lang ?? "vi", "/login")} className="whitespace-nowrap text-[13px] font-medium text-stone-600 transition-colors hover:text-stone-900 max-[479px]:hidden sm:text-sm">
        <S k="login" lang={lang} />
      </Link>
      <Link href={createHrefIn(lang ?? "vi")} className="btn-primary whitespace-nowrap px-3.5 py-2 text-[13px] sm:px-4 sm:text-sm">
        <S k="create" lang={lang} />
      </Link>
    </>
  );
}

async function AccountLinks({ lang }: { lang?: SiteLang }) {
  const me = await getMenuUser();
  if (!me) return <GuestLinks lang={lang} />;
  return (
    <>
      <span className="hidden lg:block">
        <Link href="/dashboard" className="btn-secondary whitespace-nowrap px-4 py-2 text-[13px]">
          <S k="myInvitations" lang={lang} />
        </Link>
      </span>
      <AccountMenu user={{ ...me, avatarUrl: userAvatarUrl(me.avatarKey) }} />
    </>
  );
}

/** Phần tài khoản ở cuối menu điện thoại (SiteMenu): khách thấy Đăng nhập và Tạo thiệp, người đã đăng nhập thấy Thiệp của tôi */
export function MenuAccount({ lang }: { lang?: SiteLang }) {
  const guest = (
    <>
      <Link href={createHrefIn(lang ?? "vi")} className="btn-primary min-h-12">
        <S k="createFree" lang={lang} />
      </Link>
      <Link href={hrefIn(lang ?? "vi", "/login")} className="btn-secondary min-h-12">
        <S k="login" lang={lang} />
      </Link>
    </>
  );
  return (
    <Suspense fallback={guest}>
      <MenuAccountLinks guest={guest} lang={lang} />
    </Suspense>
  );
}

async function MenuAccountLinks({ guest, lang }: { guest: ReactNode; lang?: SiteLang }) {
  if (!(await getMenuUser())) return guest;
  return (
    <Link href="/dashboard" className="btn-primary min-h-12">
      <S k="myInvitations" lang={lang} />
    </Link>
  );
}

/**
 * Nút tài khoản trên header các trang công khai. Phần đọc cookie nằm trong Suspense
 * nên trang vẫn prerender tĩnh; khách chưa đăng nhập thấy ngay nút Đăng nhập / Tạo thiệp.
 */
/** `lang`: trang /en cố định ngôn ngữ; bỏ trống = theo nút VI / EN */
export function HeaderAccount({ lang }: { lang?: SiteLang }) {
  return (
    <div className="web-only flex items-center gap-2.5 text-sm sm:gap-3">
      <Suspense fallback={<GuestLinks lang={lang} />}>
        <AccountLinks lang={lang} />
      </Suspense>
    </div>
  );
}
