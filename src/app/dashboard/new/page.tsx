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
  const [{ mau, lang }, user, library, t, latest, prices] = await Promise.all([searchParams, requireUser(), getLibraryTracks(), getTr(), getMyLatestWedding(), getPlanPrices()]);
  // Người dùng thường bắt đầu ở FREE, admin ở PREMIUM
  const plan = initialPlan(user.role);
  const blank = emptyWeddingForm();
  // ?mau=<id> từ trang xem trước mẫu: chọn sẵn mẫu đó nếu gói được phép dùng (cả khi khôi phục bản nháp)
  const picked = typeof mau === "string" && isTemplateId(mau) && (!getTemplate(mau).premium || PLANS[plan].premiumTemplates);
  if (picked) blank.templateId = mau;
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
      <h1 className="mb-2 text-2xl font-normal">{t("Tạo thiệp mới", "New invitation")}</h1>
      <p className="mb-8 text-sm text-stone-500">
        {t(
          "Điền lần lượt từng bước, thiệp bên cạnh cập nhật ngay khi bạn gõ. Chỉ cần tên, ngày giờ và địa điểm là tạo được thiệp, phần còn lại bổ sung sau cũng được.",
          "Go step by step; the invitation beside the form updates as you type. Names, date and venue are enough to create it, the rest can be added later.",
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
