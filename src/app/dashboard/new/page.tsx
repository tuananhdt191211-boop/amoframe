import { getPlanPrices } from "@/lib/plan-prices";
import { createWedding } from "@/app/actions/wedding";
import { getMyLatestWedding, requireUser } from "@/lib/dal";
import { getLibraryTracks, getOwnTracks } from "@/lib/music";
import { initialPlan, PLANS } from "@/lib/plans";
import { emptyWeddingForm, prefillFromWedding } from "@/lib/wedding-form";
import { getTemplate, isTemplateId } from "@/templates";
import { WeddingForm } from "../WeddingForm";
import { getTr } from "@/lib/site-lang-server";

export const instant = false;
export const metadata = { title: "Tạo thiệp mới · New invitation" };

export default async function NewWeddingPage({ searchParams }: PageProps<"/dashboard/new">) {
  const [{ mau, lang, chure, codau }, user, library, t, latest, prices] = await Promise.all([searchParams, requireUser(), getLibraryTracks(), getTr(), getMyLatestWedding(), getPlanPrices()]);
  // Người dùng thường bắt đầu ở FREE, admin ở PREMIUM
  const plan = initialPlan(user.role);
  const blank = emptyWeddingForm();
  // ?mau=<id> từ trang xem trước mẫu: chọn sẵn mẫu đó nếu gói được phép dùng (cả khi khôi phục bản nháp)
  const picked = typeof mau === "string" && isTemplateId(mau) && (!getTemplate(mau).premium || PLANS[plan].premiumTemplates);
  if (picked) blank.templateId = mau;
  // ?chure= & codau=: tên khách đã gõ thử ở trang chủ (TryOpening)
  if (typeof chure === "string") blank.groomName = chure.slice(0, 60);
  if (typeof codau === "string") blank.brideName = codau.slice(0, 60);
  // ?lang=en|both từ bản tiếng Anh của website: chọn sẵn ngôn ngữ thiệp
  if (lang === "en" || lang === "both") blank.lang = lang;
  // Giao diện đang là tiếng Anh: thiệp mặc định tiếng Anh (vẫn đổi được ở bước đầu)
  else if (t.lang === "en") blank.lang = "en";
  // Đã có thiệp: điền sẵn mọi thông tin đã nhập ở thiệp sửa gần nhất (bấm "Điền mới từ đầu" để bỏ)
  const defaults = latest ? { ...prefillFromWedding(latest, user.id), templateId: blank.templateId } : blank;
  if (latest && (lang === "en" || lang === "both")) defaults.lang = lang;
  const ownTracks = await getOwnTracks(null, user.id);

  return (
    <>
      <h1 className="mb-3 font-display text-3xl font-normal tracking-tight sm:text-4xl">{t("Tạo thiệp mới", "New invitation")}</h1>
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-stone-600">
        {t(
          "Bắt đầu với tên hai bạn, ngày giờ và địa điểm. Bạn có thể xem thử ngay khi nhập và bổ sung ảnh, nhạc sau.",
          "Start with your names, date, time and venue. Preview as you type and add photos and music later.",
        )}
      </p>
      <div className="card">
        <WeddingForm
          action={createWedding}
          plan={plan}
          prices={prices}
          submitLabel={t("Tạo thiệp", "Create invitation")}
          defaults={defaults}
          library={library}
          ownTracks={ownTracks}
          draftKey={`wedding-draft:${user.id}:new`}
          pickedTemplate={picked}
          prefill={latest ? { from: `${latest.groomName} & ${latest.brideName}`, blank } : undefined}
        />
      </div>
    </>
  );
}
