import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TXT_PREFIX, domainConfig, isApex } from "@/lib/custom-domain";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { CopyButton } from "@/templates/CopyButton";
import { DomainActions, DomainForm } from "./DomainForms";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Tên miền riêng" };

export default async function StudioDomainPage() {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const profile = await db.creatorProfile.findUnique({
    where: { userId: user.id },
    select: { id: true, role: true, username: true, domain: true },
  });
  if (!profile) redirect("/dashboard/studio");
  if (profile.role === "CLIENT") notFound();
  const cfg = await domainConfig();
  const d = profile.domain;

  const records = d && cfg
    ? [
        isApex(d.host)
          ? { type: "A", name: d.host, value: cfg.ip ?? t(`(IP của ${cfg.target})`, `(IP of ${cfg.target})`) }
          : { type: "CNAME", name: d.host, value: cfg.target },
        { type: "TXT", name: `${TXT_PREFIX}.${d.host}`, value: d.token },
      ]
    : [];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/dashboard/studio" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          <Icon name="arrowLeft" /> {t("Studio của tôi", "My Studio")}
        </Link>
        <h1 className="mt-2 text-3xl font-normal">
          <Icon name="domain" /> {t("Tên miền riêng", "Custom domain")}
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          {t("Khách mở", "Clients open")} <b>album.tenstudio.vn</b> {t("là thấy trang Studio của bạn, album nằm ở", "and see your Studio page; albums live at")}{" "}
          <b>album.tenstudio.vn/ten-album</b>. {t("Có HTTPS tự động, miễn phí.", "Automatic HTTPS, free.")}
        </p>
      </div>

      {!cfg ? (
        <section className="card text-sm text-stone-600">{t("Tính năng đang chờ quản trị viên bật. Bạn quay lại sau nhé.", "This feature is waiting for the admin to turn it on. Check back later.")}</section>
      ) : (
        <>
          <section className="card">
            <h2 className="font-bold">1. {t("Tên miền của bạn", "Your domain")}</h2>
            <p className="mb-3 mt-1 text-xs text-stone-500">
              {t("Nên dùng một tên miền con như", "Use a subdomain such as")} <b>album.</b>tenstudio.vn{" "}
              {t("để giữ nguyên website và email đang chạy trên tên miền chính.", "so the website and email on your main domain keep working.")}
            </p>
            <DomainForm current={d?.host ?? ""} />
          </section>

          {d && (
            <section className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">2. {t("Thêm bản ghi DNS", "Add DNS records")}</h2>
                {d.verifiedAt ? (
                  <span className="whitespace-nowrap rounded-md bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700"><Icon name="check" /> {t("Đang hoạt động", "Active")}</span>
                ) : (
                  <span className="whitespace-nowrap rounded-md bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">{t("Chờ xác minh", "Awaiting verification")}</span>
                )}
              </div>
              <p className="mb-3 mt-1 text-xs text-stone-500">
                {t(
                  "Vào trang quản lý tên miền (Mắt Bão, PA Việt Nam, Tenten, Cloudflare…), thêm hai bản ghi dưới đây. Dùng Cloudflare thì để đám mây",
                  "In your domain provider's DNS settings (Mat Bao, PA Vietnam, Tenten, Cloudflare…), add the two records below. On Cloudflare keep the cloud",
                )}{" "}
                <b>{t("màu xám (DNS only)", "grey (DNS only)")}</b>, {t("không bật proxy.", "with the proxy off.")}
              </p>
              <div className="space-y-2">
                {records.map((r) => (
                  <div key={r.type} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-stone-900 px-2 py-0.5 text-xs font-bold text-white">{r.type}</span>
                      <span className="min-w-0 break-all font-mono text-xs">{r.name}</span>
                      <CopyButton text={r.name} label={t("Chép tên", "Copy name")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 text-stone-600" />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-stone-500">{t("Giá trị:", "Value:")}</span>
                      <span className="min-w-0 break-all font-mono text-xs font-semibold">{r.value}</span>
                      <CopyButton text={r.value} label={t("Chép giá trị", "Copy value")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 text-stone-600" />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-stone-500">
                {t("Nhiều nơi chỉ cần nhập phần đầu của tên (vd", "Many providers only want the first part of the name (e.g.")} <b>{records[0]?.name.split(".")[0]}</b>{" "}
                {t("thay vì cả tên miền).", "instead of the full domain).")}
              </p>
              {d.lastError && !d.verifiedAt && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{d.lastError}</p>}
              <DomainActions verified={!!d.verifiedAt} />
              {d.verifiedAt && (
                <p className="mt-4 text-sm">
                  {t("Trang của bạn:", "Your page:")}{" "}
                  <a href={`https://${d.host}`} target="_blank" rel="noopener" className="font-semibold text-rose-600 underline">
                    https://{d.host}
                  </a>{" "}
                  <span className="text-xs text-stone-500">
                    {t("(lần mở đầu tiên có thể chậm vài giây để cấp chứng chỉ HTTPS)", "(the first visit may take a few seconds while the HTTPS certificate is issued)")}
                  </span>
                </p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
