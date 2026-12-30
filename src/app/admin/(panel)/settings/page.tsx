import { AI_PRESETS, MAX_AI_FALLBACKS, aiHealth, parseFallbacks } from "@/lib/ai";
import { requirePermission } from "@/lib/dal";
import { LinkTabs, PageHeader, strParam } from "../ui";
import { getSettings } from "@/lib/settings";
import { siteUrl } from "@/lib/site";
import { AiSettingsForm } from "./AiSettingsForm";
import { LoginSettingsForm } from "./LoginSettingsForm";
import { DomainSettingsForm } from "./DomainSettingsForm";
import { DriveSettingsForm } from "./DriveSettingsForm";
import { EmailSettingsForm } from "./EmailSettingsForm";
import { JamendoSettingsForm } from "./JamendoSettingsForm";
import { MapsSettingsForm } from "./MapsSettingsForm";
import { PaymentSettingsForm } from "./PaymentSettingsForm";
import { VerificationSettingsForm } from "./VerificationSettingsForm";
import { HashTab } from "./HashTab";

export const metadata = { title: "Cài đặt" };

const TABS = [
  { key: "thanh-toan", label: "Thanh toán" },
  { key: "dang-nhap", label: "Đăng nhập & hỗ trợ" },
  { key: "tich-hop", label: "Tích hợp" },
  { key: "ai", label: "Trợ lý AI" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function AdminSettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  await requirePermission("settings:manage");
  const want = strParam((await searchParams).tab);
  const tab: TabKey = TABS.find((t) => t.key === want)?.key ?? "thanh-toan";
  const settings = await getSettings();

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Cài đặt" sub="Lưu là có hiệu lực ngay, không cần khởi động lại máy chủ." />
      <HashTab current={tab} />
      <LinkTabs active={tab} tabs={TABS.map((t) => ({ key: t.key, label: t.label, href: `/admin/settings?tab=${t.key}` }))} />

      {tab === "thanh-toan" && (
        <Section title="Thanh toán" hint="Tài khoản nhận tiền nâng gói thiệp và bán ảnh Studio, khóa SePay để tự đối soát, Zalo hỗ trợ khách.">
          <PaymentSettingsForm initial={settings} webhookUrl={`${siteUrl()}/api/thanh-toan/sepay`} />
        </Section>
      )}

      {tab === "dang-nhap" && (
        <Section title="Đăng nhập bằng Google / Facebook" hint="Khách bấm một nút là vào, không cần tạo mật khẩu. Để trống thì nút tương ứng không hiện ở trang đăng nhập.">
          <LoginSettingsForm
            site={siteUrl()}
            initial={{
              GOOGLE_CLIENT_ID: settings.GOOGLE_CLIENT_ID,
              GOOGLE_CLIENT_SECRET: settings.GOOGLE_CLIENT_SECRET,
              FACEBOOK_APP_ID: settings.FACEBOOK_APP_ID,
              FACEBOOK_APP_SECRET: settings.FACEBOOK_APP_SECRET,
              SUPPORT_EMAIL: settings.SUPPORT_EMAIL,
              BUSINESS_NAME: settings.BUSINESS_NAME,
              BUSINESS_ADDRESS: settings.BUSINESS_ADDRESS,
              BUSINESS_TAX_ID: settings.BUSINESS_TAX_ID,
            }}
          />
        </Section>
      )}
      {tab === "dang-nhap" && (
        <Section id="email" title="Gửi email (quên mật khẩu, tin cho chủ thiệp)" hint="Gửi link đặt lại mật khẩu, email tóm tắt khách xác nhận / lời chúc mỗi tối và nhắc chốt số khách trước ngày cưới cho chủ thiệp. Để trống thì không gửi email nào, trang Quên mật khẩu báo khách liên hệ hỗ trợ.">
          <EmailSettingsForm initial={{ RESEND_API_KEY: settings.RESEND_API_KEY, EMAIL_FROM: settings.EMAIL_FROM }} />
        </Section>
      )}

      {tab === "tich-hop" && (
        <>
          <nav className="flex flex-wrap gap-2 text-sm">
            {[
              ["#xac-minh", "Google Search Console"],
              ["#google-maps", "Google Maps"],
              ["#jamendo", "Jamendo"],
              ["#google-drive", "Google Drive"],
              ["#ten-mien", "Tên miền riêng"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="rounded-full bg-white px-3 py-1 text-stone-600 hover:text-stone-900">
                {label}
              </a>
            ))}
          </nav>
          <Section id="xac-minh" title="Xác minh web với Google và Meta" hint="Chứng minh bạn là chủ web để gửi sơ đồ trang cho Google, xem từ khóa khách tìm và chạy quảng cáo Facebook với tên miền này.">
            <VerificationSettingsForm
              site={siteUrl()}
              initial={{ GOOGLE_SITE_VERIFICATION: settings.GOOGLE_SITE_VERIFICATION, FACEBOOK_DOMAIN_VERIFICATION: settings.FACEBOOK_DOMAIN_VERIFICATION }}
            />
          </Section>
          <Section id="google-maps" title="Google Maps (Dịch vụ cưới)" hint="Hiện sao và số đánh giá Google của các nhà cung cấp, và gợi ý thêm địa điểm từ Google Maps quanh khu vực khách chọn.">
            <MapsSettingsForm initial={settings.GOOGLE_MAPS_API_KEY} />
          </Section>
          <Section
            id="jamendo"
            title="Kho nhạc Jamendo"
            hint="Cho admin và cô dâu chú rể tìm, nghe thử và thêm nhạc Creative Commons từ Jamendo chỉ với một chạm. Bài phát thẳng từ Jamendo, không tốn dung lượng lưu trữ."
          >
            <JamendoSettingsForm initial={settings.JAMENDO_CLIENT_ID} />
          </Section>
          <Section
            id="google-drive"
            title="Nhập ảnh Studio từ Google Drive"
            hint="Thợ chụp dán link thư mục Drive hoặc bấm chọn ảnh trên Drive, máy chủ chép thẳng vào album, không phải tải về máy rồi tải lên lại."
          >
            <DriveSettingsForm
              site={siteUrl()}
              hasLogin={!!settings.GOOGLE_CLIENT_ID}
              initial={{ GOOGLE_DRIVE_API_KEY: settings.GOOGLE_DRIVE_API_KEY, GOOGLE_PROJECT_NUMBER: settings.GOOGLE_PROJECT_NUMBER }}
            />
          </Section>
          <Section id="ten-mien" title="Tên miền riêng cho Studio" hint="Thợ chụp, họa sĩ gắn tên miền của họ (vd album.tenstudio.vn) để khách mở thẳng trang Studio và album.">
            <DomainSettingsForm initial={{ CUSTOM_DOMAIN_TARGET: settings.CUSTOM_DOMAIN_TARGET, CUSTOM_DOMAIN_IP: settings.CUSTOM_DOMAIN_IP }} />
          </Section>
        </>
      )}

      {tab === "ai" && <AiSection settings={settings} />}
    </div>
  );
}

function AiSection({ settings }: { settings: Awaited<ReturnType<typeof getSettings>> }) {
  const aiProviders = [{ baseUrl: settings.AI_BASE_URL, apiKey: settings.AI_API_KEY, model: settings.AI_MODEL }, ...parseFallbacks(settings.AI_FALLBACKS)];
  return (
    <Section
      id="ai"
      title="Trợ lý AI"
      hint="Dùng AI miễn phí của bên thứ ba (Gemini, Groq, OpenRouter) hoặc tự chạy Ollama. Thêm AI dự phòng để khi AI chính hết lượt, hết hạn khóa hay lỗi, hệ thống tự chuyển sang AI kế tiếp."
    >
      <AiSettingsForm presets={AI_PRESETS} initial={aiProviders} health={aiHealth(aiProviders)} maxFallbacks={MAX_AI_FALLBACKS} />
    </Section>
  );
}

function Section({ id, title, hint, children }: { id?: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 space-y-3 pt-2">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-1 text-sm text-stone-500">{hint}</p>
      </div>
      {children}
    </section>
  );
}
