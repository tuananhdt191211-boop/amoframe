import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { AppBack } from "@/components/app/AppBack";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { display, Logo } from "@/components/site/Brand";
import { T, type L } from "@/components/T";
import { privacyContacts } from "@/lib/settings";
import { SITE_NAME } from "@/lib/site";
import "../luxe.css";

export const metadata: Metadata = pageMeta("/privacy", {
  title: "Chính sách quyền riêng tư",
  description: `${SITE_NAME} thu thập những dữ liệu nào, dùng để làm gì, chia sẻ với ai và cách yêu cầu xóa dữ liệu.`,
});

const UPDATED = "23/12/2026";

/*
 * Trang tĩnh song ngữ: mỗi đoạn có hai bản trong <T> (nút VI / EN chỉ ẩn / hiện), nên mỗi mục chỉ có một id
 * (Facebook trỏ tới #xoa-du-lieu). Sửa nội dung thì sửa cả hai bản.
 */

const TOC: [string, L][] = [
  ["thu-thap", { vi: "Dữ liệu chúng tôi thu thập", en: "Data we collect" }],
  ["muc-dich", { vi: "Chúng tôi dùng dữ liệu để làm gì", en: "How we use data" }],
  ["google-facebook", { vi: "Đăng nhập bằng Google / Facebook", en: "Logging in with Google / Facebook" }],
  ["cookie", { vi: "Cookie", en: "Cookies" }],
  ["chia-se", { vi: "Chia sẻ với bên thứ ba", en: "Sharing with third parties" }],
  ["luu-tru", { vi: "Lưu trữ và bảo mật", en: "Storage and security" }],
  ["quyen", { vi: "Quyền của bạn", en: "Your rights" }],
  ["xoa-du-lieu", { vi: "Yêu cầu xóa dữ liệu", en: "Requesting data deletion" }],
  ["lien-he", { vi: "Liên hệ", en: "Contact" }],
];

function Section({ n, children }: { n: number; children: ReactNode }) {
  const [id, title] = TOC[n - 1];
  return (
    <section id={id} className="scroll-mt-24 border-t border-[var(--lx-line)] pt-10">
      <h2 className={`${display.className} text-2xl sm:text-3xl`}>
        {n}. <T vi={title.vi} en={title.en} />
      </h2>
      <div className="lx-prose mt-5">{children}</div>
    </section>
  );
}

/** Một đoạn hai ngôn ngữ (chữ in đậm đầu đoạn đặt trong vi / en) */
function P({ vi, en }: { vi: ReactNode; en: ReactNode }) {
  return (
    <p>
      <T vi={vi} en={en} />
    </p>
  );
}

function Li({ vi, en }: { vi: ReactNode; en: ReactNode }) {
  return (
    <li>
      <T vi={vi} en={en} />
    </li>
  );
}

/** Email + Zalo hỗ trợ do admin nhập ở /admin/settings; đọc mỗi request */
async function Contacts() {
  await connection();
  const { email, zalo } = await privacyContacts().catch(() => ({ email: null, zalo: null }));
  if (!email && !zalo) {
    return <P vi="Kênh liên hệ đang được cập nhật và sẽ hiện tại đây." en="Contact details are being updated and will appear here." />;
  }
  return (
    <ul>
      {email && (
        <li>
          Email:{" "}
          <a href={`mailto:${email}`} className="text-[var(--lx-gold-hi)] underline underline-offset-4">
            {email}
          </a>
        </li>
      )}
      {zalo && (
        <li>
          Zalo:{" "}
          <a href={zalo.url} target="_blank" rel="noopener noreferrer" className="text-[var(--lx-gold-hi)] underline underline-offset-4">
            {zalo.phone}
          </a>
        </li>
      )}
    </ul>
  );
}

export default function PrivacyPage() {
  return (
    <div className="lx-page">
      <header className="lx-header sticky top-0 z-40 h-[64px]">
        <div className="mx-auto flex h-full max-w-4xl items-center justify-between px-5">
          <div className="flex min-w-0 items-center gap-1">
            <AppBack />
            <Logo />
          </div>
          <Link href="/" prefetch={false} className="text-[13px] text-stone-500 transition hover:text-[var(--lx-ink)]">
            ← <T vi="Trang chủ" en="Home" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-24 pt-14">
        <p className="br-eyebrow">
          <T vi="Quyền riêng tư" en="Privacy" />
        </p>
        <h1 className={`${display.className} mt-5 text-4xl leading-tight sm:text-5xl`}>
          <T
            vi={
              <>
                Chính sách <em className="br-grad-text pr-1">quyền riêng tư</em>
              </>
            }
            en={
              <>
                Privacy <em className="br-grad-text pr-1">policy</em>
              </>
            }
          />
        </h1>
        <p className="mt-4 text-sm text-stone-500">
          <T vi="Cập nhật lần cuối:" en="Last updated:" /> {UPDATED}
        </p>
        <p className="mt-6 leading-relaxed text-[var(--lx-ink)]/90">
          <T
            vi={`${SITE_NAME} giúp các cặp đôi tạo thiệp cưới online, album ảnh và trang Studio cho nhiếp ảnh gia. Trang này giải thích chúng tôi thu thập dữ liệu gì, dùng vào việc gì và bạn có quyền gì với dữ liệu của mình. Chúng tôi không bán dữ liệu cá nhân của bất kỳ ai.`}
            en={`${SITE_NAME} helps couples create online wedding invitations and photo albums, and gives photographers a Studio page. This page explains what data we collect, what we use it for and what rights you have over your data. We do not sell anyone's personal data.`}
          />
        </p>

        <nav className="mt-10 rounded-2xl border border-[var(--lx-line)] bg-white p-5" aria-label="Mục lục · Contents">
          <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-[var(--lx-gold)]">
            <T vi="Mục lục" en="Contents" />
          </p>
          <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
            {TOC.map(([id, label], i) => (
              <li key={id}>
                <a href={`#${id}`} className="text-stone-500 transition hover:text-[var(--lx-ink)]">
                  {i + 1}. <T vi={label.vi} en={label.en} />
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-12 space-y-12">
          <Section n={1}>
            <P
              vi={
                <>
                  <b>Tài khoản:</b> họ tên, email và mật khẩu (chỉ lưu dạng mã hóa một chiều, không ai đọc được), ảnh đại diện nếu bạn tải lên (cắt
                  vuông, đã bỏ thông tin EXIF; hiện công khai cạnh bình luận của bạn, gỡ được bất cứ lúc nào ở trang Tài khoản). Nếu bạn đăng nhập
                  bằng Google hoặc Facebook, xem mục 3.
                </>
              }
              en={
                <>
                  <b>Account:</b> your name, email and password (stored only as a one-way hash that nobody can read), and a profile photo if you upload
                  one (cropped square with EXIF removed; shown publicly next to your comments, removable at any time on the Account page). If you log
                  in with Google or Facebook, see section 3.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Nội dung thiệp cưới</b> do bạn nhập: tên cô dâu chú rể, thông tin gia đình hai họ, ngày giờ và địa điểm tổ chức, câu chuyện,
                  ảnh cưới, nhạc tải lên, số tài khoản ngân hàng nhận quà mừng (nếu bạn bật hộp quà). Những thông tin này hiển thị công khai cho bất
                  kỳ ai có đường link thiệp.
                </>
              }
              en={
                <>
                  <b>Invitation content</b> you enter: the couple&apos;s names, both families, the date, time and venue, your story, wedding photos,
                  uploaded music and the bank account for wedding gifts (if you turn on the gift box). This is shown publicly to anyone with the
                  invitation link.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Dữ liệu khách mời</b> khi họ tương tác với thiệp: tên, số điện thoại (không bắt buộc), xác nhận tham dự và số người đi cùng,
                  lời chúc trong sổ lưu bút, bài hát yêu cầu. Chỉ chủ thiệp xem được danh sách xác nhận và bài hát yêu cầu; lời chúc hiển thị trên
                  thiệp và chủ thiệp có thể ẩn.
                </>
              }
              en={
                <>
                  <b>Guest data</b> when guests use an invitation: name, phone number (optional), RSVP and party size, guestbook wishes and song
                  requests. Only the invitation owner sees RSVPs and song requests; wishes are shown on the invitation and the owner can hide them.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Thư tay:</b> tên người nhận, lời thư và chữ ký bạn viết trong mục Thiệp thư tay. Ai có link lá thư đều đọc được; link không hiện
                  trên Google. Bạn sửa hoặc xóa thư lúc nào cũng được, xóa xong link không mở được nữa.
                </>
              }
              en={
                <>
                  <b>Handwritten letters:</b> the recipient&apos;s name, the letter and the signature you write. Anyone with the link can read the
                  letter; the link is kept out of Google. You can edit or delete a letter at any time, and a deleted letter&apos;s link stops working.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Creator Studio:</b> thông tin hồ sơ, ảnh và album bạn tải lên (kèm thông số EXIF như máy ảnh, ống kính), bình luận, lượt thích,
                  theo dõi, ảnh đã lưu và ảnh khách chọn để chỉnh sửa.
                </>
              }
              en={
                <>
                  <b>Creator Studio:</b> profile details, the photos and albums you upload (with EXIF settings such as camera and lens), comments,
                  likes, follows, saved photos and the photos clients pick for retouching.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Cộng đồng:</b> bài đăng tác phẩm và bàn luận, ảnh kèm bài (chỉ giữ thông số chụp như máy ảnh, ống kính, khẩu độ; vị trí GPS và
                  EXIF khác bị xóa khi tải lên), bình luận, lượt thích và báo cáo bạn gửi. Bài đăng hiển thị công khai; bạn tự xóa được bài của mình.
                </>
              }
              en={
                <>
                  <b>Community:</b> work and discussion posts, their photos (only shooting settings such as camera, lens and aperture are kept; GPS
                  location and other EXIF are removed on upload), comments, likes and reports you send. Posts are public; you can delete your own.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Mini game Quán Nhỏ Phố Mình:</b> tên quán, vàng, cấp, EXP tuần, cách bày quán, nhân viên, kho nguyên liệu, danh sách bạn
                  bè trong game, lời rao đổi nguyên liệu, lượt bạn ghé giúp quán người khác, nông trại (ô đất, cây đang trồng, vật nuôi, kho nông sản, nhật ký bạn bè ghé hái / giúp) và ao cá (cá đang nuôi, sổ sưu tập cá). Bạn bè trong game xem được nông trại và ao cá của bạn. Người chơi khác thấy tên quán, cấp, độ nổi tiếng, EXP
                  tuần (bảng xếp hạng), lời rao ở chợ và tên gọi ngắn của bạn (chữ cuối trong tên tài khoản); không thấy email hay thông tin khác.
                  Xóa tài khoản thì quán và mọi dữ liệu game bị xóa theo.
                </>
              }
              en={
                <>
                  <b>Quán Nhỏ Phố Mình mini game:</b> your restaurant name, coins, level, weekly EXP, layout, staff, ingredient pantry, in-game
                  friends, ingredient trade offers, the visits where you helped other players, your farm (plots, crops, animals, barn, and the log of friends who picked or helped) and your fish pond (fish you raise, your fish collection). In-game friends can see your farm and pond. Other players see your restaurant name, level,
                  popularity, weekly EXP (leaderboard), your market offers and your short name (the last word of your account name), never your
                  email or anything else. Deleting your account deletes the restaurant and all game data too.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Đặt lịch với Studio:</b> khi bạn gửi yêu cầu đặt lịch, tên, số điện thoại, ngày giờ, địa điểm và lời nhắn của bạn được gửi tới
                  Studio đó để họ liên hệ xác nhận. Khách khác chỉ thấy ngày trống hoặc đã kín, không thấy thông tin của bạn.
                </>
              }
              en={
                <>
                  <b>Booking a Studio:</b> when you send a booking request, your name, phone number, date and time, location and message go to that
                  Studio so they can contact you to confirm. Other visitors only see whether a day is free or full, never your details.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Hợp đồng ký online:</b> hợp đồng do Studio lập chứa tên, số điện thoại, email, địa chỉ của khách mà Studio nhập. Khi bạn ký,
                  chúng tôi lưu tên ký, hình chữ ký, thời điểm ký và địa chỉ IP để hai bên đối chiếu. Hợp đồng chỉ mở được bằng link riêng Studio gửi
                  bạn, không hiển thị công khai. Tiền thanh toán chuyển thẳng vào tài khoản ngân hàng của Studio, chúng tôi không giữ tiền.
                </>
              }
              en={
                <>
                  <b>Online contracts:</b> a contract made by a Studio contains the client&apos;s name, phone number, email and address as the
                  Studio entered them. When you sign, we store the signing name, the signature image, the time and the IP address so both sides can
                  verify it. A contract opens only through the private link the Studio sends you and is never public. Payments go straight to the
                  Studio&apos;s bank account; we never hold the money.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Studio cưới:</b> một số trang được tổng hợp sẵn từ thông tin kinh doanh công khai (tên, địa chỉ, số điện thoại, liên kết) và ghi
                  rõ là chưa có chủ quản lý; chủ cơ sở có thể nhận quản lý hoặc yêu cầu gỡ qua liên hệ bên dưới. Khi bạn gửi yêu cầu nhận quản lý
                  trang, họ tên, số điện thoại, liên kết và ảnh chứng minh bạn gửi chỉ đội duyệt xem được, dùng để xác minh và không hiển thị công
                  khai. Nếu bạn đăng ký nhà cung cấp, thông tin trang (tên, địa chỉ, vị trí trên bản đồ, số điện thoại, Zalo, liên kết, ảnh) hiển
                  thị công khai sau khi được duyệt; bạn tự sửa hoặc xóa được. Khi bạn bấm “Gần tôi”, trình duyệt hỏi quyền vị trí; tọa độ chỉ được
                  làm tròn khoảng 1 km, đặt vào đường dẫn trang để sắp xếp kết quả và tìm gợi ý trên Google Maps, chúng tôi không lưu lại.
                </>
              }
              en={
                <>
                  <b>Wedding studios:</b> some listings are compiled from public business information (name, address, phone number, links) and are
                  clearly marked as not yet managed by their owner; the business can claim the listing or ask for removal through the contacts
                  below. When you send a claim, the name, phone number, links and proof images you send are seen only by our review team, used to
                  verify you and never shown publicly. If you register as a vendor, your listing (name, address, map location, phone number, Zalo,
                  links, photos) is public once approved; you can edit or delete it yourself. When you tap “Near me”, the browser asks for location
                  permission; the coordinates are rounded to about 1 km and put in the page address to sort results and find suggestions on Google
                  Maps. We do not store them.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Thanh toán:</b> mã đơn hàng, gói, số tiền và mã giao dịch ngân hàng để đối chiếu. Bạn chuyển khoản trực tiếp bằng app ngân
                  hàng; chúng tôi không nhận và không lưu thông tin thẻ.
                </>
              }
              en={
                <>
                  <b>Payments:</b> the order code, plan, amount and bank transaction reference for reconciliation. You pay by bank transfer in your
                  banking app; we never receive or store card details.
                </>
              }
            />
            <P
              vi={
                <>
                  <b>Dữ liệu kỹ thuật:</b> địa chỉ IP được dùng tạm thời để chống gửi quá nhiều yêu cầu (đăng nhập sai liên tục, spam bình luận) và
                  không được lưu vào cơ sở dữ liệu.
                </>
              }
              en={
                <>
                  <b>Technical data:</b> your IP address is used briefly to block too many requests (repeated failed logins, comment spam) and is not
                  stored in the database.
                </>
              }
            />
          </Section>

          <Section n={2}>
            <ul>
              <Li
                vi="Tạo, lưu và hiển thị thiệp cưới, album, trang Studio theo đúng nội dung bạn nhập."
                en="Create, store and show invitations, albums and Studio pages exactly as you entered them."
              />
              <Li vi="Cho bạn quản lý khách mời, lời chúc, ảnh và nhạc của đám cưới." en="Let you manage your guests, wishes, photos and music." />
              <Li
                vi="Xử lý nâng gói và mở khóa ảnh gốc khi bạn thanh toán, hỗ trợ khi có sự cố."
                en="Process plan upgrades and original-photo unlocks when you pay, and help when something goes wrong."
              />
              <Li
                vi="Giữ an toàn cho dịch vụ: chống đăng nhập trái phép, spam và nội dung vi phạm (ảnh chia sẻ lên bức tường Khoảnh khắc được kiểm duyệt)."
                en="Keep the service safe: block unauthorized logins, spam and abusive content (photos shared to the Moments wall are reviewed)."
              />
            </ul>
            <P
              vi="Chúng tôi không dùng dữ liệu của bạn để quảng cáo và không gửi email tiếp thị."
              en="We do not use your data for advertising and do not send marketing email."
            />
          </Section>

          <Section n={3}>
            <P
              vi={
                <>
                  Khi bạn chọn “Tiếp tục với Google” hoặc “Tiếp tục với Facebook”, chúng tôi chỉ yêu cầu quyền xem <b>họ tên, địa chỉ email</b> và{" "}
                  <b>mã định danh tài khoản</b> của bạn trên nền tảng đó. Chúng tôi dùng chúng để tạo hoặc liên kết tài khoản {SITE_NAME} và đăng
                  nhập cho bạn. Chúng tôi không đăng bài, không đọc danh sách bạn bè, tin nhắn hay bất kỳ dữ liệu nào khác, và không lưu mật khẩu
                  Google/Facebook của bạn.
                </>
              }
              en={
                <>
                  When you choose “Continue with Google” or “Continue with Facebook”, we only ask to see your <b>name, email address</b> and{" "}
                  <b>account ID</b> on that platform. We use them to create or link your {SITE_NAME} account and log you in. We never post for you,
                  never read your friends list, messages or any other data, and never store your Google/Facebook password.
                </>
              }
            />
            <P
              vi={`Bạn có thể gỡ quyền truy cập bất cứ lúc nào trong phần cài đặt bảo mật của tài khoản Google hoặc mục “Ứng dụng và trang web” của Facebook. Gỡ quyền không xóa tài khoản ${SITE_NAME}; muốn xóa, xem mục 8.`}
              en={`You can remove access at any time in your Google account's security settings or under “Apps and websites” on Facebook. Removing access does not delete your ${SITE_NAME} account; to delete it, see section 8.`}
            />
          </Section>

          <Section n={4}>
            <P
              vi="Chúng tôi chỉ dùng cookie của chính trang này, không dùng cookie quảng cáo hay theo dõi của bên thứ ba:"
              en="We only use our own cookies, never third-party advertising or tracking cookies:"
            />
            <ul>
              <li>
                <code>session</code>: <T vi="giữ bạn đăng nhập (30 ngày)." en="keeps you logged in (30 days)." />
              </li>
              <li>
                <code>vid</code>:{" "}
                <T
                  vi="mã ngẫu nhiên của trình duyệt để ghi nhận lượt thích (cả tim bạn thả cho mẫu thiệp), lượt xem album/ảnh (mỗi trình duyệt tính một lần mỗi ngày, lưu tối đa 60 ngày), báo cáo ảnh, ảnh khách chọn và quyền tải ảnh gốc đã mua, không cần đăng nhập."
                  en="a random browser ID that records likes (including the hearts you give templates), album/photo views (counted once per browser per day, kept at most 60 days), photo reports, client photo picks and purchased original downloads, without logging in."
                />
              </li>
              <li>
                <code>studio_pin_…</code>: <T vi="ghi nhớ bạn đã nhập đúng mã PIN của một album." en="remembers that you entered an album's PIN correctly." />
              </li>
              <li>
                <code>oauth_flow</code>:{" "}
                <T
                  vi="dùng trong 10 phút khi đăng nhập bằng Google/Facebook để chống giả mạo."
                  en="used for 10 minutes while logging in with Google/Facebook, to prevent forgery."
                />
              </li>
              <li>
                <code>site_lang</code>:{" "}
                <T vi="nhớ ngôn ngữ giao diện bạn chọn (Tiếng Việt / English)." en="remembers the site language you chose (Vietnamese / English)." />
              </li>
              <li>
                <code>nguon</code>:{" "}
                <T
                  vi="chỉ có khi bạn mở trang từ một link quảng cáo hoặc link chia sẻ có gắn thẻ: nhớ tên nguồn và tên chiến dịch (vd “facebook/tet-2027”) trong 30 ngày. Nếu bạn đăng ký, tên này được ghi vào tài khoản để chúng tôi biết quảng cáo nào có hiệu quả."
                  en="only set when you open the site from an ad or a tagged shared link: remembers the source and campaign name (e.g. “facebook/tet-2027”) for 30 days. If you sign up, that name is saved with your account so we know which ads work."
                />
              </li>
            </ul>
            <P
              vi="Trình soạn thiệp còn lưu bản nháp trong bộ nhớ trình duyệt của bạn (không gửi đi đâu) để bạn không mất phần đang gõ."
              en="The invitation editor also keeps a draft in your browser's storage (never sent anywhere) so you do not lose what you are typing."
            />
            <P
              vi="Để biết trang nào được xem nhiều, máy chủ của chúng tôi tự đếm lượt xem trang mà không dùng cookie để nhận ra bạn và không lưu địa chỉ IP: mỗi lượt chỉ cộng vào bộ đếm theo ngày, người xem được nhận ra trong ngày bằng một mã băm một chiều (thay đổi mỗi ngày, xóa sau 2 ngày). Khi trang gặp lỗi, trình duyệt gửi về thông điệp lỗi, địa chỉ trang và loại trình duyệt để chúng tôi sửa; nhật ký lỗi được xóa sau 30 ngày. Không có dữ liệu nào trong số này được gửi cho bên thứ ba."
              en="To see which pages are viewed most, our own server counts page views without using cookies to recognise you or storing IP addresses: each view only adds to a daily counter, and a visitor is recognised within a day by a one-way hash (it changes every day and is deleted after 2 days). When a page fails, the browser sends us the error message, the page address and the browser type so we can fix it; error logs are deleted after 30 days. None of this is shared with third parties."
            />
          </Section>

          <Section n={5}>
            <P
              vi="Chúng tôi không bán hay cho thuê dữ liệu. Dữ liệu chỉ đi qua các nhà cung cấp hạ tầng cần thiết để chạy dịch vụ:"
              en="We never sell or rent data. Data only passes through the infrastructure providers needed to run the service:"
            />
            <ul>
              <Li vi="Vercel: máy chủ chạy website." en="Vercel: the servers that run the website." />
              <Li
                vi="Nhà cung cấp cơ sở dữ liệu và lưu trữ tệp đám mây (ảnh, nhạc), đặt tại khu vực Singapore hoặc gần nhất có thể."
                en="Database and cloud file storage providers (photos, music), located in Singapore or the nearest available region."
              />
              <Li vi="SePay: thông báo giao dịch chuyển khoản để tự động xác nhận thanh toán." en="SePay: bank transfer notifications to confirm payments automatically." />
              <Li vi="Google / Facebook: chỉ khi bạn chọn đăng nhập bằng các nền tảng này." en="Google / Facebook: only when you choose to log in with them." />
              <Li
                vi="YouTube, Vimeo, Google Drive: video Studio gắn vào album được phát bằng trình phát của các nền tảng này. YouTube dùng chế độ không cookie và chỉ tải trình phát khi bạn bấm ▶; khi phát, nền tảng đó nhận địa chỉ IP và thông tin trình duyệt của bạn theo chính sách của họ."
                en="YouTube, Vimeo, Google Drive: videos a Studio adds to an album play in these platforms' players. YouTube uses its no-cookie mode and only loads the player when you tap ▶; while playing, the platform receives your IP address and browser details under its own policy."
              />
              <Li
                vi="Google Drive: khi chủ Studio nhập ảnh từ Drive, máy chủ tải đúng các ảnh được chọn (hoặc ảnh trong thư mục họ chia sẻ công khai) rồi lưu như ảnh tải lên. Nút “Chọn từ Google Drive” chỉ xin quyền đọc các file được tick (drive.file); mã truy cập Google chỉ dùng trong lúc nhập, không được lưu lại."
                en="Google Drive: when a Studio owner imports from Drive, the server downloads only the chosen photos (or those in a folder they shared publicly) and stores them like uploads. “Choose from Google Drive” only asks to read the ticked files (drive.file); the Google access token is used during the import only and never stored."
              />
              <Li
                vi="Lọc ảnh lỗi của Studio (mờ, trùng, nhắm mắt) chạy ngay trong trình duyệt của chủ Studio: ảnh không được gửi đi đâu. Trình duyệt chỉ tải mô hình nhận diện khuôn mặt MediaPipe từ jsDelivr và Google (storage.googleapis.com), các bên này nhận địa chỉ IP như khi tải một tệp bất kỳ."
                en="The Studio photo check (blurry, duplicate, closed eyes) runs entirely in the Studio owner's browser: photos are not sent anywhere. The browser only downloads the MediaPipe face model from jsDelivr and Google (storage.googleapis.com), which receive the IP address as with any file download."
              />
              <Li
                vi="Google Maps Platform: tọa độ gần đúng hoặc tỉnh/thành bạn chọn ở trang Dịch vụ cưới, để tìm địa điểm và lấy đánh giá."
                en="Google Maps Platform: the approximate coordinates or province you choose on the wedding studios page, to find places and ratings."
              />
              <Li
                vi="Nhà cung cấp Trợ lý AI (khi được bật, ví dụ Google Gemini, Groq, OpenRouter): câu bạn gõ ở ô tìm kiếm Studio cưới; nội dung bài blog khi bạn bấm các nút Trợ lý AI; bài viết bạn bấm Dịch; bài blog và yêu cầu nhận trang (kể cả ảnh chứng minh) khi admin dùng AI kiểm tra trước khi duyệt. Một số gói AI miễn phí có thể dùng dữ liệu gửi đến để cải thiện dịch vụ của họ, nên đừng đưa thông tin nhạy cảm vào các ô này. AI chỉ gợi ý; mọi quyết định duyệt do người thật đưa ra."
                en="AI assistant providers (when enabled, e.g. Google Gemini, Groq, OpenRouter): what you type in the wedding studio search box; your blog text when you use the AI assistant buttons; posts you tap Translate on; blog posts and listing claims (including proof images) when an admin uses the AI check before reviewing. Some free AI plans may use the data sent to improve their service, so do not put sensitive information in these boxes. The AI only suggests; every approval is made by a person."
              />
            </ul>
            <P
              vi="Chúng tôi chỉ cung cấp dữ liệu cho cơ quan nhà nước khi có yêu cầu hợp lệ theo quy định pháp luật."
              en="We only provide data to public authorities when they make a valid legal request."
            />
          </Section>

          <Section n={6}>
            <P
              vi="Kết nối tới website luôn được mã hóa (HTTPS). Mật khẩu được băm bằng bcrypt. Kho ảnh không công khai: ảnh của album riêng tư hoặc có mã PIN chỉ được trả cho người có quyền xem. Dữ liệu được giữ trong thời gian tài khoản còn hoạt động; ảnh hoặc nhạc bạn xóa trong trang quản lý được xóa khỏi kho lưu trữ, và tài khoản được xóa hẳn khi bạn yêu cầu (mục 8)."
              en="Connections to the website are always encrypted (HTTPS). Passwords are hashed with bcrypt. The photo store is not public: photos in private or PIN albums are only served to people allowed to see them. Data is kept while the account is active; photos or music you delete in your dashboard are removed from storage, and the account is deleted for good when you ask (section 8)."
            />
          </Section>

          <Section n={7}>
            <P vi="Theo pháp luật Việt Nam về bảo vệ dữ liệu cá nhân, bạn có quyền:" en="Under Vietnamese personal data protection law, you have the right to:" />
            <ul>
              <Li vi="Yêu cầu xem và nhận bản sao dữ liệu chúng tôi đang lưu về bạn." en="See and receive a copy of the data we hold about you." />
              <Li
                vi="Sửa thông tin sai (phần lớn bạn tự sửa được trong trang quản lý thiệp)."
                en="Correct wrong information (you can fix most of it yourself in your dashboard)."
              />
              <Li vi="Rút lại sự đồng ý và yêu cầu xóa dữ liệu." en="Withdraw your consent and ask for your data to be deleted." />
            </ul>
            <P
              vi="Khách mời muốn xóa xác nhận tham dự hoặc lời chúc của mình có thể liên hệ trực tiếp cô dâu chú rể, hoặc gửi yêu cầu cho chúng tôi kèm đường link thiệp."
              en="Guests who want their RSVP or wishes removed can contact the couple directly, or send us a request with the invitation link."
            />
          </Section>

          <Section n={8}>
            <P
              vi="Để xóa tài khoản và toàn bộ dữ liệu (kể cả tài khoản tạo bằng Google hoặc Facebook):"
              en="To delete your account and all your data (including accounts created with Google or Facebook):"
            />
            <ol>
              <Li
                vi="Gửi yêu cầu qua một kênh ở mục 9, ghi rõ “Yêu cầu xóa dữ liệu”."
                en="Send a request through one of the channels in section 9, marked “Data deletion request”."
              />
              <Li
                vi="Ghi email tài khoản của bạn, hoặc tên Google/Facebook bạn đã dùng để đăng nhập."
                en="Include your account email, or the Google/Facebook name you logged in with."
              />
              <Li
                vi="Chúng tôi xác minh bạn là chủ tài khoản, rồi xóa tài khoản, thiệp, ảnh, nhạc, dữ liệu khách mời và Studio trong vòng 30 ngày, và báo lại cho bạn khi hoàn tất."
                en="We verify that you own the account, then delete the account, invitations, photos, music, guest data and Studio within 30 days, and let you know when it is done."
              />
            </ol>
            <P
              vi="Riêng thông tin đơn hàng đã thanh toán có thể được giữ lại trong thời hạn pháp luật về kế toán yêu cầu, chỉ để đối chiếu giao dịch."
              en="Paid order records may be kept for the period accounting law requires, only to reconcile transactions."
            />
          </Section>

          <Section n={9}>
            <P vi="Mọi câu hỏi về dữ liệu cá nhân, xin gửi cho chúng tôi qua:" en="Send any question about personal data to us through:" />
            <Suspense
              fallback={
                <p className="text-stone-500">
                  <T vi="Đang tải thông tin liên hệ…" en="Loading contact details…" />
                </p>
              }
            >
              <Contacts />
            </Suspense>
            <P
              vi="Khi chính sách thay đổi, chúng tôi cập nhật trang này và ghi ngày ở đầu trang."
              en="When this policy changes, we update this page and the date at the top."
            />
          </Section>
        </div>
      </main>

      <footer className="site-footer flex justify-center border-t border-[var(--lx-line)] py-10">
        <Logo />
      </footer>
    </div>
  );
}
