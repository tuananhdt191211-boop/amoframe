import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/RedirectIfSignedIn";
import { SocialLogin } from "@/components/SocialLogin";
import { langAlternates } from "@/lib/site-lang";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Đăng nhập", description: "Đăng nhập Amoframe để sửa thiệp cưới, xem khách xác nhận tham dự và đọc lời chúc.", alternates: langAlternates("/login", "vi") };

export default function Page({ searchParams }: PageProps<"/login">) {
  return (
    <>
      {/* Đã đăng nhập thì chuyển đi ngay (?next= hoặc trang chủ); form vẫn được prerender tĩnh */}
      <Suspense>
        <RedirectIfSignedIn area="user" searchParams={searchParams} />
      </Suspense>
      <LoginForm
        social={
          <Suspense fallback={null}>
            <SocialLogin mode="login" />
          </Suspense>
        }
      />
    </>
  );
}
