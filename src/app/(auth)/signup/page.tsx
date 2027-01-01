import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/RedirectIfSignedIn";
import { SocialLogin } from "@/components/SocialLogin";
import { langAlternates } from "@/lib/site-lang";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "Đăng ký tạo thiệp cưới miễn phí", description: "Tạo tài khoản Amoframe và làm thiệp cưới online trong vài phút. Dùng thử miễn phí 7 ngày, không cần thẻ thanh toán.", alternates: langAlternates("/signup", "vi") };

export default function Page({ searchParams }: PageProps<"/signup">) {
  return (
    <>
      {/* Đã đăng nhập thì chuyển đi ngay (?next= hoặc trang chủ); form vẫn được prerender tĩnh */}
      <Suspense>
        <RedirectIfSignedIn area="user" searchParams={searchParams} />
      </Suspense>
      <SignupForm
        social={
          <Suspense fallback={null}>
            <SocialLogin mode="signup" />
          </Suspense>
        }
      />
    </>
  );
}
