import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { LegalSection, LegalShell, Li, P, SellerInfo, type Toc } from "@/components/site/LegalPage";
import { getLetterPrice, getPlanPrices, getStudioPrices } from "@/lib/plan-prices";
import { PLANS, formatVnd } from "@/lib/plans";
import { SITE_NAME } from "@/lib/site";
import { STUDIO_PLANS } from "@/lib/studio-plans";
import { DEFAULT_STORAGE_GB } from "@/lib/studio-tags";
import "../luxe.css";

export const metadata: Metadata = pageMeta("/terms", {
  title: "Điều khoản sử dụng",
  description: `Điều khoản khi dùng ${SITE_NAME}: tài khoản, thiệp cưới, gói trả phí, Creator Studio, nội dung bạn đăng và trách nhiệm hai bên.`,
});

const UPDATED = "22/12/2026";

const TOC: Toc = [
  ["dich-vu", { vi: "Dịch vụ", en: "The service" }],
  ["tai-khoan", { vi: "Tài khoản", en: "Your account" }],
  ["goi-tra-phi", { vi: "Gói trả phí và thanh toán", en: "Paid plans and payment" }],
  ["noi-dung", { vi: "Nội dung bạn đăng", en: "Content you post" }],
  ["khach-moi", { vi: "Thông tin khách mời", en: "Guest information" }],
  ["studio", { vi: "Creator Studio và dịch vụ cưới", en: "Creator Studio and vendors" }],
  ["khong-duoc", { vi: "Những việc không được làm", en: "What is not allowed" }],
  ["trach-nhiem", { vi: "Giới hạn trách nhiệm", en: "Limits of liability" }],
  ["thay-doi", { vi: "Thay đổi và chấm dứt", en: "Changes and termination" }],
  ["lien-he", { vi: "Người bán và liên hệ", en: "Seller and contact" }],
];

const vnd = (n: number) => `${n.toLocaleString("vi-VN")}đ`;
const link = "text-[var(--lx-gold-hi)] underline underline-offset-4";

export default async function TermsPage() {
  const [prices, studio, letter] = await Promise.all([getPlanPrices(), getStudioPrices(), getLetterPrice()]);
  const premium = vnd(prices.PREMIUM);
  const vip = vnd(prices.VIP);
  const trial = PLANS.FREE.trialDays ?? 7;
  const keepYears = Math.round((PLANS.PREMIUM.keepDaysAfterWedding ?? 365) / 365);
  return (
    <LegalShell
      eyebrow={{ vi: "Điều khoản", en: "Terms" }}
      title={{
        vi: (
          <>
            Điều khoản <em className="br-grad-text pr-1">sử dụng</em>
          </>
        ),
        en: (
          <>
            Terms of <em className="br-grad-text pr-1">use</em>
          </>
        ),
      }}
      updated={UPDATED}
      intro={{
        vi: `Khi tạo tài khoản hoặc dùng ${SITE_NAME}, bạn đồng ý với các điều khoản dưới đây. Chúng tôi viết ngắn gọn và dễ hiểu; nếu có chỗ chưa rõ, hãy liên hệ chúng tôi ở mục cuối trang.`,
        en: `By creating an account or using ${SITE_NAME}, you agree to the terms below. We keep them short and plain; if anything is unclear, contact us using the details at the end of this page.`,
      }}
      toc={TOC}
    >
      <LegalSection toc={TOC} n={1}>
        <P
          vi={`${SITE_NAME} là dịch vụ trực tuyến để tạo thiệp cưới online từ mẫu có sẵn, gửi cho khách mời, nhận xác nhận tham dự và lời chúc, lưu album ảnh cưới và chiếu slideshow tại tiệc cưới. Nhiếp ảnh gia, họa sĩ và nhà cung cấp dịch vụ cưới có thể mở trang Creator Studio hoặc trang dịch vụ để giới thiệu tác phẩm và nhận khách.`}
          en={`${SITE_NAME} is an online service for making wedding invitations from ready-made templates, sending them to guests, collecting RSVPs and wishes, keeping a wedding photo album and showing a slideshow at the reception. Photographers, artists and wedding vendors can open a Creator Studio or vendor page to show their work and find clients.`}
        />
        <P
          vi={`Mỗi thiệp mới được dùng thử miễn phí ${trial} ngày. Sau thời gian dùng thử, khách mở link thiệp chỉ thấy trang báo tạm khóa cho tới khi bạn nâng cấp; thiệp, ảnh, khách mời và lời chúc vẫn được giữ nguyên. Một số tính năng chỉ có ở gói trả phí (mục 3).`}
          en={`Every new invitation gets a free ${trial}-day trial. After the trial, guests who open the link only see a notice that it is paused until you upgrade; the invitation, photos, guest list and wishes are all kept. Some features are only available with a paid plan (section 3).`}
        />
      </LegalSection>

      <LegalSection toc={TOC} n={2}>
        <ul>
          <Li
            vi="Bạn cung cấp thông tin đúng khi đăng ký, giữ bí mật mật khẩu và chịu trách nhiệm về mọi hoạt động trong tài khoản của mình."
            en="Give accurate details when you sign up, keep your password secret, and you are responsible for activity in your account."
          />
          <Li
            vi="Bạn cần đủ 16 tuổi trở lên, hoặc có sự đồng ý của cha mẹ / người giám hộ."
            en="You must be at least 16 years old, or have the consent of a parent or guardian."
          />
          <Li
            vi="Chúng tôi có thể tạm khóa tài khoản vi phạm mục 7, và sẽ báo lý do qua kênh liên hệ của bạn khi có thể."
            en="We may suspend an account that breaks section 7, and will tell you why through your contact details where possible."
          />
          <Li
            vi={
              <>
                Bạn có thể yêu cầu xóa tài khoản bất cứ lúc nào, theo hướng dẫn ở{" "}
                <Link href="/privacy#xoa-du-lieu" className={link}>
                  Chính sách quyền riêng tư
                </Link>
                .
              </>
            }
            en={
              <>
                You can ask us to delete your account at any time, as described in the{" "}
                <Link href="/privacy#xoa-du-lieu" className={link}>
                  privacy policy
                </Link>
                .
              </>
            }
          />
        </ul>
      </LegalSection>

      <LegalSection toc={TOC} n={3}>
        <ul>
          <Li
            vi={`Gói thiệp được tính cho từng thiệp cưới, không theo tài khoản: Dùng thử (miễn phí ${trial} ngày), Premium (${premium}, thiệp hiện với khách tới ${keepYears} năm sau ngày cưới) hoặc VIP (${vip}, không giới hạn thời gian). Trả một lần, không gia hạn, không tự động trừ tiền.`}
            en={`Invitation plans apply to one invitation, not to the account: Trial (free for ${trial} days), Premium (${premium}, the invitation stays online for guests until ${keepYears} year${keepYears > 1 ? "s" : ""} after the wedding) or VIP (${vip}, no time limit). You pay once; there is no renewal and no automatic charge.`}
          />
          <Li
            vi="Nâng từ gói thấp lên gói cao hơn chỉ trả phần chênh lệch. Quyền lợi của từng gói ghi ở trang Bảng giá và trang nâng cấp của thiệp."
            en="Moving up from a lower plan costs only the difference. What each plan includes is listed on the pricing page and on the invitation's upgrade page."
          />
          <Li
            vi={`Creator Studio có ${DEFAULT_STORAGE_GB}GB miễn phí và mọi công cụ đều miễn phí. Muốn thêm chỗ chứa ảnh, video thì mua ${STUDIO_PLANS.PRO.label} (${STUDIO_PLANS.PRO.gb}GB, ${formatVnd(studio.PRO)} mỗi tháng) hoặc ${STUDIO_PLANS.MAX.label} (${STUDIO_PLANS.MAX.gb}GB, ${formatVnd(studio.MAX)} mỗi tháng); trả theo năm tính 10 tháng. Đây là khoản trả trước, không tự động gia hạn. Hết hạn, Studio về mức miễn phí: ảnh và album đã có vẫn được giữ, bạn chỉ không tải thêm được khi đang dùng quá ${DEFAULT_STORAGE_GB}GB.`}
            en={`Creator Studio includes ${DEFAULT_STORAGE_GB}GB free, and every tool is free. For more room, buy ${STUDIO_PLANS.PRO.label} (${STUDIO_PLANS.PRO.gb}GB, ${formatVnd(studio.PRO)} a month) or ${STUDIO_PLANS.MAX.label} (${STUDIO_PLANS.MAX.gb}GB, ${formatVnd(studio.MAX)} a month); a year costs 10 months. It is prepaid and does not renew automatically. When it ends, the Studio returns to the free tier: existing photos and albums are kept, you just cannot upload more while using over ${DEFAULT_STORAGE_GB}GB.`}
          />
          {letter > 0 && (
            <Li
              vi={`Thiệp thư tay: viết và xem thử miễn phí; mở link gửi tính ${vnd(letter)} cho mỗi lá thư, trả một lần, link không có hạn dùng và sửa lại không mất thêm tiền.`}
              en={`Handwritten letters: writing and previewing are free; unlocking the link costs ${vnd(letter)} per letter, paid once. The link does not expire and later edits are free.`}
            />
          )}
          <Li
            vi="Thanh toán bằng chuyển khoản ngân hàng (mã VietQR) với đúng nội dung chuyển khoản trên trang thanh toán. Gói được mở khi chúng tôi nhận đủ tiền, thường trong vài phút; nếu quá 24 giờ chưa mở, hãy liên hệ chúng tôi kèm ảnh biên lai."
            en="Payment is by bank transfer (VietQR code) with the exact transfer description shown on the payment page. The plan unlocks once the full amount arrives, usually within minutes; if it has not unlocked after 24 hours, contact us with a photo of the receipt."
          />
          <Li
            vi="Hỗ trợ chỉnh thiệp 1-1 của gói VIP do người thật thực hiện qua Zalo, trong giờ làm việc."
            en="VIP's one-to-one invitation help is done by a person over Zalo, during working hours."
          />
          <Li
            vi={
              <>
                Hoàn tiền theo{" "}
                <Link href="/refund-policy" className={link}>
                  Chính sách hoàn tiền
                </Link>
                .
              </>
            }
            en={
              <>
                Refunds follow our{" "}
                <Link href="/refund-policy" className={link}>
                  refund policy
                </Link>
                .
              </>
            }
          />
        </ul>
      </LegalSection>

      <LegalSection toc={TOC} n={4}>
        <P
          vi="Ảnh, nhạc, chữ và video bạn tải lên vẫn thuộc về bạn. Bạn cho phép chúng tôi lưu trữ, xử lý (đổi cỡ, nén) và hiển thị chúng cho những người bạn chia sẻ, chỉ để vận hành dịch vụ."
          en="Photos, music, text and video you upload remain yours. You allow us to store, process (resize, compress) and show them to the people you share them with, only to run the service."
        />
        <P
          vi="Bạn cam kết có quyền dùng những gì mình tải lên: ảnh do bạn chụp hoặc được thợ ảnh cho phép, nhạc có quyền sử dụng. Ảnh chia sẻ lên Khoảnh khắc cưới, bài Cộng đồng và Blog được kiểm duyệt; chúng tôi có thể ẩn hoặc gỡ nội dung vi phạm mục 7 hoặc khi có khiếu nại hợp lệ về bản quyền."
          en="You confirm you have the right to use what you upload: photos you took or that your photographer allows, and music you may use. Photos shared to Wedding moments, Community posts and Blog posts are moderated; we may hide or remove content that breaks section 7 or when we receive a valid copyright complaint."
        />
      </LegalSection>

      <LegalSection toc={TOC} n={5}>
        <P
          vi="Tên, số điện thoại và ghi chú về khách mời do bạn nhập là để bạn gửi thiệp và theo dõi xác nhận tham dự. Bạn chịu trách nhiệm có sự đồng ý phù hợp khi nhập thông tin người khác, và chỉ dùng chúng cho đám cưới của mình. Chúng tôi không liên hệ khách mời của bạn vì mục đích quảng cáo."
          en="Guest names, phone numbers and notes you enter are for sending your invitation and tracking RSVPs. You are responsible for having suitable consent to enter other people's details and for using them only for your wedding. We do not contact your guests for advertising."
        />
      </LegalSection>

      <LegalSection toc={TOC} n={6}>
        <ul>
          <Li
            vi="Trang Creator Studio và trang dịch vụ cưới do chính nhiếp ảnh gia, họa sĩ hoặc nhà cung cấp viết và chịu trách nhiệm. Giá, lịch, hợp đồng và chất lượng dịch vụ là thỏa thuận giữa bạn và họ."
            en="Creator Studio pages and vendor pages are written by the photographers, artists or vendors themselves, who are responsible for them. Prices, bookings, contracts and service quality are agreed between you and them."
          />
          <Li
            vi={`Khi Studio bán quyền tải ảnh gốc của album, ${SITE_NAME} thu hộ tiền vào tài khoản của trang rồi chuyển lại cho Studio. Khiếu nại về nội dung album gửi cho Studio trước; chúng tôi hỗ trợ khi hai bên không tự giải quyết được.`}
            en={`When a Studio sells the right to download an album's originals, ${SITE_NAME} collects the payment into the site's account and passes it on to the Studio. Send complaints about an album's content to the Studio first; we help when the two sides cannot settle it.`}
          />
          <Li
            vi="Số sao và đánh giá Google Maps trên trang dịch vụ cưới lấy từ Google, không do chúng tôi chấm."
            en="Google Maps stars and reviews on vendor pages come from Google; we do not rate vendors ourselves."
          />
        </ul>
      </LegalSection>

      <LegalSection toc={TOC} n={7}>
        <ul>
          <Li vi="Đăng nội dung trái pháp luật Việt Nam, khiêu dâm, bạo lực, xúc phạm, phân biệt đối xử hoặc xâm phạm quyền riêng tư của người khác." en="Posting content that is illegal under Vietnamese law, sexual, violent, insulting, discriminatory or that invades someone's privacy." />
          <Li vi="Dùng ảnh, nhạc, tác phẩm của người khác khi không được phép." en="Using other people's photos, music or work without permission." />
          <Li vi="Mạo danh người khác, lừa đảo, gửi tin rác hoặc dùng thiệp để quảng cáo trá hình." en="Impersonating others, scamming, spamming, or using invitations as disguised advertising." />
          <Li vi="Phá hoại, dò quét, tải dữ liệu hàng loạt hoặc truy cập trái phép vào hệ thống và tài khoản người khác." en="Disrupting, probing or bulk-scraping the service, or accessing the system or other accounts without permission." />
        </ul>
      </LegalSection>

      <LegalSection toc={TOC} n={8}>
        <P
          vi="Chúng tôi cố gắng để thiệp và album luôn mở được, sao lưu dữ liệu định kỳ, nhưng không bảo đảm dịch vụ không bao giờ gián đoạn. Hãy tự giữ bản sao những ảnh quan trọng."
          en="We work to keep invitations and albums available and back up data regularly, but we cannot promise the service will never be interrupted. Keep your own copies of important photos."
        />
        <P
          vi="Trong phạm vi pháp luật cho phép, trách nhiệm bồi thường của chúng tôi cho một sự cố không vượt quá số tiền bạn đã trả cho thiệp hoặc đơn hàng liên quan."
          en="As far as the law allows, our liability for any one incident is limited to the amount you paid for the invitation or order concerned."
        />
      </LegalSection>

      <LegalSection toc={TOC} n={9}>
        <P
          vi="Khi điều khoản thay đổi, chúng tôi cập nhật trang này và ngày ở đầu trang; thay đổi quan trọng sẽ được báo trên trang web. Tiếp tục dùng dịch vụ sau khi cập nhật nghĩa là bạn đồng ý với bản mới."
          en="When these terms change, we update this page and the date at the top; important changes are announced on the website. Continuing to use the service after an update means you accept the new version."
        />
        <P
          vi="Nếu ngừng cung cấp dịch vụ, chúng tôi sẽ báo trước ít nhất 30 ngày để bạn kịp tải ảnh và dữ liệu về. Điều khoản này theo pháp luật Việt Nam; tranh chấp được ưu tiên thương lượng, nếu không thành sẽ giải quyết tại tòa án có thẩm quyền tại Việt Nam."
          en="If we stop the service, we will give at least 30 days' notice so you can download your photos and data. These terms are governed by Vietnamese law; disputes are first settled by negotiation, and otherwise by a competent court in Vietnam."
        />
      </LegalSection>

      <LegalSection toc={TOC} n={10}>
        <SellerInfo />
      </LegalSection>
    </LegalShell>
  );
}
