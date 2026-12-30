import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createLoginCode, isAppRedirect, isChallenge } from "@/lib/app-login";
import { requireUser } from "@/lib/dal";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Đăng nhập app Studio", robots: { index: false, follow: false } };

/** App Amoframe Studio mở trang này trong trình duyệt của máy: đăng nhập xong thì cấp mã cho app (src/lib/app-login.ts) */
export default async function AppLoginPage({ searchParams }: PageProps<"/dashboard/app-login">) {
  const [user, { challenge, redirect: back }, t] = await Promise.all([requireUser(), searchParams, getTr()]);

  if (!isChallenge(challenge) || !isAppRedirect(back)) {
    return <p className="card mx-auto max-w-md text-center">{t("Link đăng nhập không hợp lệ. Hãy mở lại từ app Amoframe Studio.", "This login link is not valid. Please open it again from the Amoframe Studio app.")}</p>;
  }

  // Phải bấm đồng ý: chỉ mở một link lạ thì không app nào lấy được phiên
  async function allow() {
    "use server";
    const me = await requireUser();
    if (!isChallenge(challenge) || !isAppRedirect(back)) return;
    redirect(`${back}?code=${encodeURIComponent(await createLoginCode(me.id, challenge))}`);
  }

  return (
    <form action={allow} className="card mx-auto max-w-md space-y-4 text-center">
      <h1 className="text-xl font-normal">{t("Đăng nhập app Amoframe Studio", "Log in to the Amoframe Studio app")}</h1>
      <p className="text-stone-600">
        {t("App sẽ dùng tài khoản", "The app will use the account")} <strong className="break-all text-stone-900">{user.email}</strong>.{" "}
        {t("Chỉ tiếp tục nếu bạn vừa bấm đăng nhập trong app.", "Only continue if you just tapped log in inside the app.")}
      </p>
      <button className="btn-primary w-full">{t("Tiếp tục vào app", "Continue to the app")}</button>
    </form>
  );
}
