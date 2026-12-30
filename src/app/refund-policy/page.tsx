import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { LegalSection, LegalShell, Li, P, SellerInfo, type Toc } from "@/components/site/LegalPage";
import { PLANS } from "@/lib/plans";
import { SITE_NAME } from "@/lib/site";
import "../luxe.css";

export const metadata: Metadata = pageMeta("/refund-policy", {
  title: "Chính sách hoàn tiền",
  description: `Khi nào ${SITE_NAME} hoàn tiền gói thiệp, ảnh gốc Studio và chuyển khoản nhầm, cách gửi yêu cầu và thời gian nhận lại tiền.`,
});

const UPDATED = "22/12/2026";

/* Các mốc thời gian của chính sách (chủ trang quyết định; đổi số ở đây là đổi cả hai bản VI / EN) */
/** Đổi ý: được hoàn trong bao nhiêu ngày kể từ khi thanh toán */
const CHANGE_MIND_DAYS = 7;
/** Lỗi phía chúng tôi: bao nhiêu ngày làm việc để khắc phục trước khi hoàn tiền */
const FIX_DAYS = 3;
/** Chuyển tiền hoàn lại trong bao nhiêu ngày làm việc kể từ khi duyệt */
const PAYOUT_DAYS = 7;

const TOC: Toc = [
  ["goi-thiep", { vi: "Gói thiệp Premium / VIP", en: "Premium / VIP invitation plans" }],
  ["chuyen-nham", { vi: "Chuyển khoản nhầm, thừa hoặc trùng", en: "Wrong, extra or duplicate transfers" }],
  ["anh-goc", { vi: "Creator Studio và thiệp thư tay", en: "Creator Studio and handwritten letters" }],
  ["khong-hoan", { vi: "Trường hợp không hoàn tiền", en: "When we do not refund" }],
  ["cach-yeu-cau", { vi: "Cách gửi yêu cầu", en: "How to ask for a refund" }],
  ["lien-he", { vi: "Người bán và liên hệ", en: "Seller and contact" }],
];

const link = "text-[var(--lx-gold-hi)] underline underline-offset-4";

export default function RefundPolicyPage() {
  const trial = PLANS.FREE.trialDays ?? 7;
  return (
    <LegalShell
      eyebrow={{ vi: "Hoàn tiền", en: "Refunds" }}
      title={{
        vi: (
          <>
            Chính sách <em className="br-grad-text pr-1">hoàn tiền</em>
          </>
        ),
        en: (
          <>
            Refund <em className="br-grad-text pr-1">policy</em>
          </>
        ),
      }}
      updated={UPDATED}
      intro={{
        vi: `Mọi khoản thanh toán trên ${SITE_NAME} là khoản trả trước bằng chuyển khoản ngân hàng, không gia hạn và không tự động trừ tiền. Trang này nói rõ khi nào bạn được hoàn tiền và cách nhận lại tiền.`,
        en: `Every payment on ${SITE_NAME} is a prepaid bank transfer, with no renewal and no automatic charge. This page explains when you can get your money back and how.`,
      }}
      toc={TOC}
    >
      <LegalSection toc={TOC} n={1}>
        <P vi="Chúng tôi hoàn lại toàn bộ số tiền đã trả cho gói của thiệp khi:" en="We refund the full amount paid for an invitation's plan when:" />
        <ul>
          <Li
            vi={`Bạn đổi ý trong vòng ${CHANGE_MIND_DAYS} ngày kể từ khi thanh toán và trước ngày cưới ghi trên thiệp. Thiệp quay về gói Dùng thử: những phần chỉ gói trả phí mới có (mẫu Premium, ảnh và nhạc vượt giới hạn, slideshow) bị tắt, và nếu thiệp đã tạo quá ${trial} ngày thì link thiệp tạm khóa với khách ngay. Dữ liệu vẫn được giữ, nâng cấp lại là mở lại.`}
            en={`You change your mind within ${CHANGE_MIND_DAYS} days of paying and before the wedding date on the invitation. The invitation goes back to the Trial plan: anything only a paid plan includes (Premium templates, photos and music over the limit, the slideshow) is switched off, and if the invitation is more than ${trial} days old its link is paused for guests at once. Your data is kept, and upgrading again reopens it.`}
          />
          <Li
            vi={`Tính năng của gói không hoạt động như mô tả do lỗi từ phía chúng tôi, và chúng tôi không khắc phục được trong ${FIX_DAYS} ngày làm việc kể từ khi bạn báo.`}
            en={`A plan feature does not work as described because of a fault on our side, and we cannot fix it within ${FIX_DAYS} working days of your report.`}
          />
          <Li
            vi="Bạn đã chuyển đủ tiền nhưng gói không được mở và chúng tôi không mở được cho bạn sau khi đối chiếu (thông thường chúng tôi sẽ mở gói ngay khi nhận biên lai)."
            en="You paid in full but the plan did not unlock and we cannot unlock it for you after checking (normally we unlock it as soon as we see the receipt)."
          />
        </ul>
        <P
          vi="Nâng từ Premium lên VIP chỉ trả phần chênh lệch; nếu hoàn, chúng tôi hoàn đúng phần chênh lệch đó và thiệp giữ gói Premium."
          en="Upgrading from Premium to VIP costs only the difference; if refunded, we return that difference and the invitation keeps Premium."
        />
      </LegalSection>

      <LegalSection toc={TOC} n={2}>
        <P
          vi="Nếu bạn chuyển thừa, chuyển hai lần cho cùng một đơn, ghi sai nội dung chuyển khoản hoặc chuyển cho đơn đã hết hạn, chúng tôi đối chiếu sao kê và hoàn lại phần không dùng tới, hoặc dùng nó để mở đúng gói bạn cần nếu bạn muốn."
          en="If you paid too much, paid twice for the same order, used the wrong transfer description or paid an expired order, we check the bank statement and return the unused amount, or use it to unlock the plan you meant to buy if you prefer."
        />
      </LegalSection>

      <LegalSection toc={TOC} n={3}>
        <P
          vi={`Quyền tải ảnh gốc của một album do Studio đặt giá và bán; ${SITE_NAME} thu hộ rồi chuyển cho Studio. Chúng tôi hoàn tiền khi bạn đã trả mà không tải được ảnh gốc (album bị xóa, ảnh gốc không còn, lỗi tải) và Studio không khắc phục trong ${FIX_DAYS} ngày làm việc. Ý kiến về nội dung, chất lượng hay số lượng ảnh, xin trao đổi trực tiếp với Studio trước.`}
          en={`The right to download an album's originals is priced and sold by the Studio; ${SITE_NAME} collects the payment and passes it on. We refund when you paid but cannot download the originals (album deleted, originals missing, download errors) and the Studio does not fix it within ${FIX_DAYS} working days. For questions about content, quality or the number of photos, please talk to the Studio first.`}
        />
        <P
          vi={`Gói dung lượng (Studio Pro, Studio Max): chủ Studio được hoàn toàn bộ tiền của đơn nếu đổi ý trong ${CHANGE_MIND_DAYS} ngày kể từ khi thanh toán. Phần thời gian của đơn đó kết thúc ngay, ảnh và album vẫn được giữ. Sau thời hạn này chúng tôi không hoàn phần thời gian chưa dùng.`}
          en={`Storage plans (Studio Pro, Studio Max): the Studio owner gets the full amount of an order back when they change their mind within ${CHANGE_MIND_DAYS} days of paying. The time bought with that order ends at once; photos and albums are kept. After that we do not refund unused time.`}
        />
        <P
          vi={`Thiệp thư tay: bạn viết và xem thử đầy đủ trước khi trả, nên chúng tôi không hoàn tiền vì đổi ý khi link gửi đã mở. Chúng tôi hoàn tiền khi bạn đã trả mà link không mở được và chúng tôi không khắc phục trong ${FIX_DAYS} ngày làm việc.`}
          en={`Handwritten letters: you can write and preview the whole letter before paying, so we do not refund a change of mind once the link is unlocked. We refund when you paid but the link does not open and we cannot fix it within ${FIX_DAYS} working days.`}
        />
      </LegalSection>

      <LegalSection toc={TOC} n={4}>
        <ul>
          <Li
            vi={`Đổi ý sau ${CHANGE_MIND_DAYS} ngày kể từ khi thanh toán, hoặc sau ngày cưới ghi trên thiệp.`}
            en={`Changing your mind more than ${CHANGE_MIND_DAYS} days after paying, or after the wedding date on the invitation.`}
          />
          <Li
            vi="Gói đã được nâng bằng tay theo yêu cầu riêng (hỗ trợ VIP đã thực hiện chỉnh thiệp cho bạn)."
            en="A plan upgraded by hand on special request (VIP support has already edited the invitation for you)."
          />
          <Li
            vi={
              <>
                Thiệp hoặc tài khoản bị khóa do vi phạm{" "}
                <Link href="/terms#khong-duoc" className={link}>
                  Điều khoản sử dụng
                </Link>
                .
              </>
            }
            en={
              <>
                An invitation or account suspended for breaking the{" "}
                <Link href="/terms#khong-duoc" className={link}>
                  terms of use
                </Link>
                .
              </>
            }
          />
          <Li vi="Vật phẩm trong trò chơi (Gems) đã nạp và đã dùng." en="In-game items (Gems) that were bought and already used." />
        </ul>
      </LegalSection>

      <LegalSection toc={TOC} n={5}>
        <ol>
          <Li
            vi="Gửi email hoặc nhắn Zalo hỗ trợ (mục 6), ghi: email tài khoản, mã đơn (bắt đầu bằng WDL cho gói thiệp, WDS cho ảnh gốc Studio, WDP cho gói dung lượng Studio, WDT cho thư tay), lý do, kèm ảnh biên lai chuyển khoản."
            en="Email us or message support on Zalo (section 6) with: your account email, the order code (WDL… for invitation plans, WDS… for Studio originals, WDP… for Studio storage plans, WDT… for handwritten letters), the reason, and a photo of the transfer receipt."
          />
          <Li
            vi="Ghi số tài khoản nhận lại tiền. Chúng tôi chỉ hoàn về tài khoản đứng tên người đã chuyển."
            en="Give the bank account to refund to. We only refund to an account in the name of the person who paid."
          />
          <Li
            vi={`Chúng tôi trả lời trong ${FIX_DAYS} ngày làm việc; khi đã duyệt, tiền được chuyển lại trong ${PAYOUT_DAYS} ngày làm việc, không trừ phí.`}
            en={`We reply within ${FIX_DAYS} working days; once approved, the money is sent back within ${PAYOUT_DAYS} working days, with no fee deducted.`}
          />
        </ol>
      </LegalSection>

      <LegalSection toc={TOC} n={6}>
        <SellerInfo />
      </LegalSection>
    </LegalShell>
  );
}
