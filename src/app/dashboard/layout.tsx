import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { Suspense } from "react";
import { AppBack } from "@/components/app/AppBack";
import { AccountMenu } from "@/components/AccountMenu";
import { Logo } from "@/components/site/Brand";
import { userAvatarUrl } from "@/lib/avatar";
import { getMenuUser, requireUser } from "@/lib/dal";
import { DashMenu, DashNav } from "./DashNav";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { needsAvatarSync } from "@/lib/avatar-sync";
import { AvatarSync } from "./AvatarSync";
import { SiteLangSwitch } from "@/components/site/SiteLangSwitch";
import { PushPrompt } from "@/components/pwa/PushPrompt";
import { vapidKeys } from "@/lib/push";

// Trang trong khu quản lý tự đọc dữ liệu theo người dùng (không validate instant ở dev);
// riêng layout không chờ dữ liệu nào: phần theo người dùng nằm trong <Suspense>, nên chạm vào là khung trang + loading.tsx hiện ngay.
export const instant = false;

/** Ảnh đại diện + menu tài khoản: đọc theo người đang đăng nhập, stream sau khung trang */
async function Account() {
  const me = await getMenuUser();
  return me ? <AccountMenu user={{ ...me, avatarUrl: userAvatarUrl(me.avatarKey) }} /> : null;
}

/**
 * Chặn người chưa đăng nhập (proxy.ts đã chuyển hướng theo cookie; mỗi trang cũng tự kiểm tra qua DAL),
 * đồng bộ ảnh đại diện một lần nếu đang lệch, và mời bật thông báo (PushPrompt: tự bật lại nếu máy đã cho phép).
 */
async function SessionCheck() {
  const user = await requireUser();
  const [sync, keys] = await Promise.all([needsAvatarSync(user.id), vapidKeys().catch(() => null)]);
  return (
    <>
      {sync && <AvatarSync />}
      {keys && <PushPrompt publicKey={keys.publicKey} />}
    </>
  );
}

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-1 flex-col">
      <header className="ui-header sticky top-0 z-40">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-3 px-3.5 sm:px-5 lg:gap-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-1">
            <AppBack />
            <Logo href="/" />
          </div>
          <DashNav />
          {/* Bản app: nút ＋ và tài khoản đã có trên thanh tab dưới đáy */}
          <div className="web-only flex items-center gap-2 text-sm">
            <SiteLangSwitch className="max-lg:hidden" />
            {/* Nút tròn cho gọn chỗ: menu tiếng Anh dài hơn, chữ "Tạo thiệp" đè lên logo */}
            <Link href="/dashboard/new" title="Tạo thiệp mới / New invitation" aria-label="Tạo thiệp mới / New invitation" className="btn-primary flex h-9 w-9 items-center justify-center !p-0 text-lg">
              <Icon name="plus" />
            </Link>
            <Suspense fallback={<span className="block h-9 w-9 rounded-full bg-stone-200/70" aria-hidden />}>
              <Account />
            </Suspense>
            <DashMenu />
          </div>
        </div>
      </header>
      <main className="ui-page mx-auto w-full max-w-6xl flex-1 px-5 py-10">
        <InstallBanner />
        <Suspense fallback={null}>
          <SessionCheck />
        </Suspense>
        {children}
      </main>
    </div>
  );
}
