import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { T, TL } from "@/components/T";
import { SiteLangSwitch } from "@/components/site/SiteLangSwitch";
import { menuGroups } from "@/components/menu-items";
import { MenuIcon, type MenuIconName } from "@/components/MenuIcon";
import { UserAvatar } from "@/components/UserAvatar";
import { userAvatarUrl } from "@/lib/avatar";
import { getMenuUser, requireUser } from "@/lib/dal";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Tôi · Me" };

/**
 * Tab "Tôi" của bản app (như tab Menu của Facebook): hồ sơ + mọi chức năng cá nhân.
 * Trên web cùng nội dung nằm trong menu ảnh đại diện; trang này vẫn mở được bằng đường dẫn.
 */
export default async function MePage() {
  await requireUser();
  const me = (await getMenuUser())!;
  const user = { ...me, avatarUrl: userAvatarUrl(me.avatarKey) };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-normal text-stone-900"><T vi="Tôi" en="Me" /></h1>

      <Link href="/dashboard/account" className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70 active:bg-stone-50">
        <UserAvatar url={user.avatarUrl} name={user.name} size={60} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-lg font-bold text-stone-900">{user.name}</span>
          <span className="block truncate text-sm text-stone-500">{user.email}</span>
          <span className="mt-1 block text-xs font-semibold text-rose-600"><T vi="Sửa tên & ảnh đại diện ›" en="Edit name & photo ›" /></span>
        </span>
      </Link>

      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-stone-200/70">
        <span className="flex items-center gap-3 font-semibold text-stone-900">
          <MenuIcon name="translate" />
          <T vi="Ngôn ngữ" en="Language" />
        </span>
        <SiteLangSwitch className="text-xs" />
      </div>

      {user.isAdmin && (
        <Link href="/admin" className="flex items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 font-semibold text-rose-700 ring-1 ring-rose-100">
          <MenuIcon name="shield" />
          <T vi="Trang quản trị" en="Admin panel" />
        </Link>
      )}

      {menuGroups(user).map((g) => (
        <section key={g.title.vi}>
          <h2 className="px-1 pb-2 text-xs font-semibold text-stone-400"><TL t={g.title} /></h2>
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200/70">
            {g.items.map((it) => (
              <li key={it.href} className={it.studioWork ? "web-only" : undefined}>
                <Link href={it.href} className="flex items-center gap-3 px-4 py-3 active:bg-stone-50">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-600" aria-hidden>
                    <MenuIcon name={it.icon} />
                  </span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block font-semibold text-stone-900"><TL t={it.label} /></span>
                    {it.note && <span className="block truncate text-xs text-stone-500"><TL t={it.note} /></span>}
                  </span>
                  <span className="text-stone-300" aria-hidden>
                    <Icon name="next" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section>
        <h2 className="px-1 pb-2 text-xs font-semibold text-stone-400"><T vi="Khác" en="More" /></h2>
        <ul className="divide-y divide-stone-100 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200/70">
          {(
            [
              ["/blog", "book", { vi: "Blog cưới", en: "Wedding blog" }],
              ["/moments", "image", { vi: "Khoảnh khắc cưới", en: "Wedding moments" }],
              ["/about#bang-gia", "tag", { vi: "Bảng giá gói thiệp", en: "Pricing" }],
              ["/terms", "clipboard", { vi: "Điều khoản sử dụng", en: "Terms of use" }],
              ["/refund-policy", "wallet", { vi: "Chính sách hoàn tiền", en: "Refund policy" }],
              ["/privacy", "lock", { vi: "Chính sách quyền riêng tư", en: "Privacy policy" }],
            ] as [string, MenuIconName, { vi: string; en: string }][]
          ).map(([href, icon, label]) => (
            <li key={href}>
              <Link href={href} className="flex items-center gap-3 px-4 py-3 active:bg-stone-50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-600" aria-hidden>
                  <MenuIcon name={icon} />
                </span>
                <span className="flex-1 font-semibold text-stone-900"><TL t={label} /></span>
                <span className="text-stone-300" aria-hidden>
                  <Icon name="next" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <form action={logout}>
        <button className="w-full rounded-3xl bg-white py-3.5 font-semibold text-red-600 shadow-sm ring-1 ring-stone-200/70 active:bg-red-50"><T vi="Đăng xuất" en="Log out" /></button>
      </form>
      <p className="pb-2 text-center text-xs text-stone-400">{SITE_NAME}</p>
    </div>
  );
}
