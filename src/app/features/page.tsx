/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/mau */
import { CARD_TEMPLATES, THEMES } from "@/cards/catalog";
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { T, type L } from "@/components/T";
import { CREATE_HREF } from "@/lib/auth-redirect";
import { FREE_FOR_ALL } from "@/lib/plan-features";
import { getPlanPrices } from "@/lib/plan-prices";
import { PLANS, type PlanPrices, formatVnd } from "@/lib/plans";
import { SITE_NAME } from "@/lib/site";
import { STUDIO_PLANS } from "@/lib/studio-plans";
import { DEFAULT_STORAGE_GB } from "@/lib/studio-tags";
import { TEMPLATES } from "@/templates";
import "../luxe.css";
import "../landing.css";
import "../home.css";

/*
 * /features: giới thiệu từng chức năng của web cho khách (không có trò chơi /restaurant /farm /pond).
 * Trang tĩnh, song ngữ bằng <T>. Phong cách như trang chủ (hm-*): ảnh thật, chữ có chân, kẻ mảnh, không emoji / biểu tượng.
 * Số liệu gói (số ảnh, số bài, thời hạn) đọc từ PLANS, giá từ getPlanPrices để luôn khớp. Thêm chức năng mới thì thêm một dòng vào GROUPS.
 */

export const metadata: Metadata = {
  title: "Tính năng · Features",
  description: `Mọi thứ ${SITE_NAME} làm được: thiệp cưới online, danh sách khách và xác nhận tham dự, hộp quà mừng, nhạc, album, slide tiệc cưới, sổ thu chi, sổ tiền mừng, tìm studio cưới và Creator Studio cho nhiếp ảnh gia.`,
  alternates: { canonical: "/features" },
};

/** Nhãn nhỏ cạnh tên chức năng: cần gói trả phí, hay miễn phí cho mọi tài khoản */
type Tag = "paid" | "free";
type Feature = { t: L; d: L; tag?: Tag };
type Group = { id: string; label: L; title: L; desc: L; img: string; items: Feature[]; dark?: boolean };

const n = TEMPLATES.length;
const free = PLANS.FREE;
const premium = PLANS.PREMIUM;
const vip = PLANS.VIP;

const GROUPS: Group[] = [
  {
    id: "thiep",
    label: { vi: "Thiệp cưới online", en: "Online invitations" },
    title: { vi: "Một tấm thiệp đẹp, sửa bao nhiêu lần cũng được", en: "A beautiful invitation you can edit any time" },
    desc: {
      vi: "Chọn mẫu, điền thông tin, gửi link. Thiệp mở trên mọi điện thoại, không cần cài gì. Sửa lúc nào link cũng giữ nguyên.",
      en: "Pick a template, fill in your details, send the link. It opens on any phone, nothing to install. Edit any time, the link stays the same.",
    },
    img: "/mau/letter-lg.webp",
    items: [
      {
        t: { vi: `${n} mẫu thiệp`, en: `${n} templates` },
        d: {
          vi: "Hiện đại, cổ điển châu Âu, truyền thống Việt, đen vàng, hoa tươi. Mỗi mẫu có màn mở riêng: phong bì, cửa, 3D. Đổi mẫu không mất thông tin đã nhập.",
          en: "Modern, classic European, traditional Vietnamese, black & gold, real flowers. Each has its own opening: envelope, doors, 3D. Switch templates without losing anything.",
        },
      },
      {
        t: { vi: "Soạn và xem ngay", en: "Live preview" },
        d: {
          vi: "Điền từng bước, bản xem trước đổi theo từng chữ bạn gõ. Chạm vào ảnh trên bản xem trước để đổi ảnh. Bản nháp tự lưu nếu lỡ đóng trang.",
          en: "Fill in step by step, the preview updates as you type. Tap a photo in the preview to change it. Your draft saves itself if you close the page.",
        },
      },
      {
        t: { vi: "Nhiều lễ, ngày âm lịch", en: "Several ceremonies, lunar date" },
        d: {
          vi: "Lễ vu quy, lễ thành hôn, tiệc nhà trai, nhà gái, mỗi lễ một ngày giờ và địa điểm, kèm bản đồ chỉ đường. Ngày âm lịch được tính sẵn.",
          en: "Engagement, ceremony, each family's reception: each with its own time, place and map. The lunar date is calculated for you.",
        },
      },
      {
        t: { vi: "Tiếng Việt, tiếng Anh hoặc song ngữ", en: "Vietnamese, English or both" },
        d: {
          vi: "Chọn ngôn ngữ cho thiệp. Thiệp song ngữ có nút để khách đổi ngôn ngữ, hợp với khách nước ngoài.",
          en: "Choose the invitation's language. Bilingual invitations have a switch so overseas guests can read in their language.",
        },
      },
      {
        t: { vi: "Sửa ảnh ngay trên web", en: "Edit photos in place" },
        d: {
          vi: "Xoay, lật, chỉnh sáng, tương phản, màu ấm và bộ lọc có sẵn. Mỗi vị trí có ảnh trên thiệp đều chọn được ảnh bạn muốn.",
          en: "Rotate, flip, adjust brightness, contrast, warmth and presets. You pick the photo for every spot on the invitation.",
        },
      },
      {
        t: { vi: "Tự thiết kế", en: "Design your own" },
        d: {
          vi: "Đổi màu, phông chữ, màn mở, hiệu ứng, hoa trang trí và ẩn mục không cần. Gói dùng thử được xem thử trước khi nâng cấp.",
          en: "Change colours, fonts, opening, effects, flowers, and hide sections you don't need. The trial lets you preview it before upgrading.",
        },
        tag: "paid",
      },
      {
        t: { vi: "Màn mở bằng video", en: "Video opening" },
        d: {
          vi: "Thay màn mở của mẫu bằng đoạn video của chính hai bạn, phát ngay khi khách mở thiệp.",
          en: "Replace the template's opening with your own video, playing as soon as guests open the invitation.",
        },
        tag: "paid",
      },
      {
        t: { vi: "Đẹp khi gửi qua Zalo, Facebook", en: "Looks good on Zalo, Facebook" },
        d: {
          vi: "Link gửi đi tự hiện ảnh cưới, tên hai bạn, ngày và nơi tổ chức, theo màu của mẫu đã chọn.",
          en: "Shared links show your photo, names, date and venue in your template's colours.",
        },
      },
    ],
  },
  {
    id: "khach-moi",
    label: { vi: "Khách mời", en: "Guests" },
    title: { vi: "Biết ai sẽ đến, không cần gọi hỏi từng người", en: "Know who is coming without calling everyone" },
    desc: {
      vi: "Mỗi khách một link có tên riêng. Khách trả lời ngay trên thiệp, bạn xem tổng số người để đặt bàn.",
      en: "Every guest gets a link with their name. Guests reply on the invitation and you see the totals for booking tables.",
    },
    img: "/mau/white-lg.webp",
    items: [
      {
        t: { vi: "Danh sách khách", en: "Guest list" },
        d: {
          vi: "Dán nhiều tên một lúc, hoặc nhập từ Excel, Word, Google Sheets. Tên trùng tự bỏ qua. Chia nhóm: bạn bè, đồng nghiệp, họ hàng.",
          en: "Paste many names at once or import from Excel, Word or Google Sheets. Duplicates are skipped. Group them: friends, colleagues, family.",
        },
      },
      {
        t: { vi: "Link mời ghi tên từng người", en: "A named link for each guest" },
        d: {
          vi: "Thiệp mở ra có tên khách. Bạn thấy ai đã nhận, đã mở và đã trả lời. Có mã QR để in lên thiệp giấy.",
          en: "The invitation opens with the guest's name. See who received it, opened it and replied. A QR code is ready for paper cards.",
        },
      },
      {
        t: { vi: "Xác nhận tham dự", en: "RSVP" },
        d: {
          vi: "Khách bấm có đi hay không, đi mấy người, dự lễ nào, không cần tài khoản. Bạn đóng nhận trả lời khi đã chốt bàn.",
          en: "Guests say whether they come, how many, which ceremony, no account needed. Close replies once your tables are final.",
        },
      },
      {
        t: { vi: "Sổ lưu bút", en: "Guestbook" },
        d: {
          vi: "Khách gửi lời chúc ngay trên thiệp. Bạn ẩn được lời chúc không muốn hiện.",
          en: "Guests leave wishes on the invitation. You can hide any you don't want shown.",
        },
      },
      {
        t: { vi: "Báo về điện thoại", en: "Phone notifications" },
        d: {
          vi: "Có khách xác nhận hay gửi lời chúc là bạn nhận thông báo. Trước ngày cưới có nhắc lịch.",
          en: "Get a notification when a guest replies or leaves a wish, and a reminder before the wedding day.",
        },
      },
    ],
  },
  {
    id: "qua-nhac-anh",
    label: { vi: "Quà, nhạc và ảnh", en: "Gifts, music and photos" },
    title: { vi: "Thêm những điều làm thiệp có hồn", en: "The touches that bring it to life" },
    desc: {
      vi: "Nhạc cưới tự phát, album ảnh cưới, hộp quà mừng chuyển thẳng vào tài khoản và slide chiếu ảnh trong tiệc.",
      en: "Wedding music, a photo album, a gift box that pays straight to your account, and a slideshow for the reception.",
    },
    img: "/mau/roses-lg.webp",
    items: [
      {
        t: { vi: "Trạm phát nhạc", en: "Music station" },
        d: {
          vi: `Danh sách phát của riêng bạn (${free.maxTracks} đến ${vip.maxTracks} bài tùy gói), tự tải bài lên hoặc chọn nhạc có sẵn. Khách được yêu cầu bài hát.`,
          en: `Your own playlist (${free.maxTracks} to ${vip.maxTracks} songs by plan), upload songs or pick from the library. Guests can request songs.`,
        },
      },
      {
        t: { vi: "Album ảnh cưới", en: "Wedding album" },
        d: {
          vi: `Ảnh hiện đẹp trên mọi điện thoại, tải nhanh. Từ ${free.maxPhotos} ảnh khi dùng thử đến ${vip.maxPhotos.toLocaleString("vi-VN")} ảnh với gói VIP.`,
          en: `Photos look sharp and load fast on any phone. From ${free.maxPhotos} photos on the trial to ${vip.maxPhotos.toLocaleString("en-US")} with VIP.`,
        },
      },
      {
        t: { vi: "Hộp quà mừng", en: "Gift box" },
        d: {
          vi: "Mã QR ngân hàng của cô dâu, chú rể hoặc gia đình. Tiền chuyển thẳng vào tài khoản của bạn, không qua trung gian, không mất phí.",
          en: "Bank QR codes for the bride, the groom or the families. Money goes straight to your account, no middleman, no fees.",
        },
        tag: "paid",
      },
      {
        t: { vi: "Slide chiếu tại tiệc", en: "Reception slideshow" },
        d: {
          vi: "Mở một link bí mật trên TV hay máy chiếu. Sắp xếp ảnh, ghép nhiều ảnh một khung, chọn nền, hiệu ứng, chữ trang trí và chỉnh màu từng ảnh.",
          en: "Open a private link on the TV or projector. Arrange photos, put several on one slide, pick backgrounds, effects and captions, adjust each photo.",
        },
        tag: "paid",
      },
    ],
  },
  {
    id: "ke-hoach",
    label: { vi: "Lên kế hoạch", en: "Planning" },
    title: { vi: "Quản lý tiền bạc cho đám cưới", en: "Keep wedding money in order" },
    desc: {
      vi: "Hai cuốn sổ cho hai bạn, dùng miễn phí với mọi tài khoản, kể cả khi chưa làm thiệp.",
      en: "Two books for the couple, free with every account, even before you make an invitation.",
    },
    img: "/mau/rings-lg.webp",
    items: [
      {
        t: { vi: "Sổ thu chi đám cưới", en: "Wedding budget" },
        d: {
          vi: "Ghi từng khoản theo giai đoạn: dạm ngõ, ăn hỏi, chụp ảnh, tiệc cưới. Theo dõi tiền đặt cọc, hạn trả, số tiền đang có và còn thiếu bao nhiêu.",
          en: "List each cost by stage: proposal, engagement, photos, reception. Track deposits, due dates, the money you have and what is still missing.",
        },
        tag: "free",
      },
      {
        t: { vi: "Sổ tiền mừng", en: "Gift book" },
        d: {
          vi: "Ghi nhanh từng phong bì: ai mừng, bên nhà trai hay nhà gái, bao nhiêu. Thống kê theo bên, theo quan hệ, đánh dấu đã đi lại, xuất ra Excel. Tổng tiền mừng tự cộng vào sổ thu chi.",
          en: "Record each envelope fast: who, which family, how much. Stats by side and relation, mark the ones you've returned, export to Excel. The total flows into your budget.",
        },
        tag: "free",
      },
    ],
  },
  {
    id: "dich-vu",
    label: { vi: "Tìm studio cưới", en: "Wedding studios" },
    title: { vi: "Tìm studio, váy cưới, vest gần bạn", en: "Find studios, gowns and suits near you" },
    desc: {
      vi: "Danh bạ studio, tiệm váy cưới và vest theo tỉnh thành, kèm điểm đánh giá thật từ Google Maps.",
      en: "Photo studios, bridal gowns and suits by province, with real Google Maps ratings.",
    },
    img: "/mau/bride-lg.webp",
    items: [
      {
        t: { vi: "Studio cưới", en: "Wedding studios" },
        d: {
          vi: "Studio chụp ảnh, quay phim, váy cô dâu, vest chú rể gần bạn. Lọc theo khoảng cách, số sao, số lượt đánh giá.",
          en: "Photo and video studios, bridal gowns and suits near you. Filter by distance, stars and number of reviews.",
        },
        tag: "free",
      },
      {
        t: { vi: "Tìm bằng câu hỏi", en: "Ask in plain words" },
        d: {
          vi: "Gõ điều bạn cần như nói chuyện, ví dụ “váy cưới ở Đà Nẵng”, trang tự chọn đúng mục và tỉnh thành.",
          en: "Type what you need, for example “bridal gowns in Da Nang”, and the page picks the right category and province.",
        },
        tag: "free",
      },
      {
        t: { vi: "Cho nhà cung cấp", en: "For vendors" },
        d: {
          vi: "Đăng ký trang dịch vụ của bạn, hoặc nhận lại trang đã có sẵn trên danh bạ để tự cập nhật.",
          en: "List your business, or claim a listing that's already in the directory and keep it up to date.",
        },
      },
    ],
  },
  {
    id: "cam-hung",
    label: { vi: "Cảm hứng", en: "Inspiration" },
    title: { vi: "Xem, hỏi và chia sẻ", en: "See, ask and share" },
    desc: {
      vi: "Nơi các cặp đôi, nhiếp ảnh gia và nghệ sĩ chia sẻ ảnh cưới, kinh nghiệm và tác phẩm.",
      en: "Where couples, photographers and artists share wedding photos, tips and work.",
    },
    img: "/mau/tea-lg.webp",
    items: [
      {
        t: { vi: "Thiệp thư tay", en: "Handwritten letters" },
        d: {
          vi: `${CARD_TEMPLATES.length.toLocaleString("vi-VN")} mẫu cho ${THEMES.length} dịp: tỏ tình, gửi người yêu, sinh nhật, Giáng Sinh, chúc Tết, 8/3, Valentine, kỷ yếu. Có sẵn lời thư để sửa, có nhạc và intro 3D. Viết và xem thử miễn phí, trả một lần khi lấy link gửi.`,
          en: `${CARD_TEMPLATES.length.toLocaleString("en-US")} designs for ${THEMES.length} occasions: confessions, love notes, birthdays, Christmas, Lunar New Year, Women's Day, Valentine's, yearbooks. With music and a 3D intro. Free to write and preview, pay once to get the link.`,
        },
      },
      {
        t: { vi: "Khoảnh khắc cưới", en: "Wedding moments" },
        d: {
          vi: "Tường ảnh cưới do các cặp đôi chia sẻ, có bảng nổi bật trong tuần. Tìm ý tưởng cho buổi chụp của bạn.",
          en: "A wall of wedding photos shared by couples, with a weekly highlights board. Ideas for your own shoot.",
        },
        tag: "free",
      },
      {
        t: { vi: "Cộng đồng", en: "Community" },
        d: {
          vi: "Nhiếp ảnh gia, nghệ sĩ đăng tác phẩm, ảnh và video. Mọi người hỏi đáp, xin tư vấn, tìm thợ.",
          en: "Photographers and artists post their work, photos and videos. Everyone asks questions, gets advice and finds creators.",
        },
        tag: "free",
      },
      {
        t: { vi: "Blog cưới", en: "Wedding blog" },
        d: {
          vi: "Kinh nghiệm chuẩn bị đám cưới từ người đã làm. Ai cũng viết được, có trợ lý AI gợi ý dàn ý và trau chuốt câu chữ. Bài nào cũng có nút dịch.",
          en: "Wedding planning tips from people who have been there. Anyone can write, with an AI assistant for outlines and polish. Every post can be translated.",
        },
        tag: "free",
      },
    ],
  },
  {
    id: "creator-studio",
    dark: true,
    label: { vi: "Cho nhiếp ảnh gia, nghệ sĩ", en: "For photographers and artists" },
    title: { vi: "Creator Studio", en: "Creator Studio" },
    desc: {
      vi: "Trang giới thiệu và kho ảnh giao khách cho người làm nghề: từ nhận lịch, ký hợp đồng đến giao ảnh và thu tiền.",
      en: "A portfolio and client gallery for professionals: from bookings and contracts to delivering photos and getting paid.",
    },
    img: "/mau/groom-lg.webp",
    items: [
      {
        t: { vi: "Trang hồ sơ", en: "Profile page" },
        d: {
          vi: "Ảnh bìa, giới thiệu, chuyên môn, mạng xã hội, bảng giá gói chụp. Khách theo dõi, thích, lưu ảnh và bình luận.",
          en: "Cover, bio, specialties, social links and your packages. Clients follow, like, save and comment.",
        },
      },
      {
        t: { vi: "Album giao khách", en: "Client albums" },
        d: {
          vi: "Album công khai, khóa bằng mã PIN hoặc riêng tư. Nhận ảnh đến 100MB mỗi tấm, nhập thẳng từ Google Drive, video YouTube hay tải lên.",
          en: "Public, PIN-locked or private albums. Photos up to 100MB each, import straight from Google Drive, add YouTube or uploaded videos.",
        },
      },
      {
        t: { vi: "Khách chọn ảnh", en: "Proofing" },
        d: {
          vi: "Khách đánh dấu ảnh muốn chỉnh, ghi yêu cầu sửa, giới hạn số ảnh được chọn. Bạn nhận danh sách gọn để làm hậu kỳ.",
          en: "Clients mark the photos they want, add retouch notes, within the number you allow. You get a clean list to edit.",
        },
      },
      {
        t: { vi: "Bán ảnh gốc", en: "Sell originals" },
        d: {
          vi: "Đặt giá mở khóa tải ảnh gốc. Khách quét VietQR, hệ thống tự mở khi tiền về.",
          en: "Set a price to unlock original downloads. Clients scan a VietQR code and it unlocks when the payment arrives.",
        },
      },
      {
        t: { vi: "Lọc ảnh lỗi", en: "Photo check" },
        d: {
          vi: "Quét album tìm ảnh mờ, quá tối, cháy sáng hoặc trùng nhau ngay trên trình duyệt, không cần tải lên lại.",
          en: "Scan an album for blurry, too dark, blown-out or duplicate photos right in the browser.",
        },
      },
      {
        t: { vi: "Lịch làm việc, hợp đồng", en: "Bookings and contracts" },
        d: {
          vi: "Khách đặt lịch từ trang của bạn. Lịch tháng, doanh thu, tiền cọc. Hợp đồng ký online, thu tiền theo từng đợt.",
          en: "Clients book from your page. Monthly calendar, revenue and deposits. Contracts signed online, payments in instalments.",
        },
      },
      {
        t: { vi: "Album thành app, thống kê", en: "Album app, stats" },
        d: {
          vi: "Khách thêm album ra màn hình điện thoại như một ứng dụng. Bạn xem lượt xem, lượt tải từng ảnh.",
          en: "Clients add the album to their home screen like an app. You see views and downloads for each photo.",
        },
      },
      {
        t: { vi: `${DEFAULT_STORAGE_GB}GB miễn phí`, en: `${DEFAULT_STORAGE_GB}GB free` },
        d: {
          vi: `Mọi công cụ Studio đều miễn phí. Cần thêm chỗ chứa ảnh và video thì mở gói ${STUDIO_PLANS.PRO.gb}GB hoặc ${STUDIO_PLANS.MAX.gb}GB theo tháng hay theo năm.`,
          en: `Every Studio tool is free. Need more room for photos and videos? Get ${STUDIO_PLANS.PRO.gb}GB or ${STUDIO_PLANS.MAX.gb}GB by the month or the year.`,
        },
      },
      {
        t: { vi: "Tên miền riêng", en: "Your own domain" },
        d: {
          vi: "Gắn tên miền của studio, khách mở trang của bạn mà không thấy địa chỉ của chúng tôi.",
          en: "Connect your studio's domain so clients see your address, not ours.",
        },
      },
    ],
  },
  {
    id: "tien-ich",
    label: { vi: "Dùng tiện hơn", en: "Everyday comfort" },
    title: { vi: "Như một ứng dụng trên điện thoại", en: "Works like an app on your phone" },
    desc: {
      vi: "Không cần tải từ kho ứng dụng: thêm web ra màn hình chính là dùng được.",
      en: "No app store needed: add the site to your home screen and you're set.",
    },
    img: "/mau/bouquet-lg.webp",
    items: [
      {
        t: { vi: "Cài như app, nhận thông báo", en: "Install it, get notifications" },
        d: {
          vi: "Thêm ra màn hình chính trên iPhone và Android. Chọn loại thông báo muốn nhận: khách trả lời, lời chúc, nhắc hạn thiệp, lịch chụp.",
          en: "Add it to the home screen on iPhone and Android. Choose which notifications you get: replies, wishes, expiry reminders, bookings.",
        },
      },
      {
        t: { vi: "Tiếng Việt và English", en: "Vietnamese and English" },
        d: {
          vi: "Cả trang web đổi được sang tiếng Anh bằng một nút.",
          en: "The whole site switches to English with one tap.",
        },
      },
      {
        t: { vi: "Thanh toán chuyển khoản", en: "Bank transfer payment" },
        d: {
          vi: "Quét mã VietQR bằng app ngân hàng, gói được mở ngay khi tiền về, không cần thẻ.",
          en: "Scan a VietQR code in your banking app, the plan unlocks as soon as the money arrives, no card needed.",
        },
      },
      {
        t: { vi: "Đăng nhập nhanh", en: "Quick sign-in" },
        d: {
          vi: "Đăng nhập bằng Google, Facebook hoặc email.",
          en: "Sign in with Google, Facebook or email.",
        },
      },
    ],
  },
];

const yes = "✓";
const no = "–";
const years = (d: number | null, lang: "vi" | "en") =>
  d == null ? (lang === "en" ? "Forever" : "Vĩnh viễn") : lang === "en" ? `${Math.round(d / 365)} year after the wedding` : `${Math.round(d / 365)} năm sau ngày cưới`;
const basic = TEMPLATES.filter((t) => !t.premium).length;

/** Bảng so sánh gói: [tên dòng, Dùng thử, Premium, VIP] */
const compareRows = (prices: PlanPrices): [L, L | string, L | string, L | string][] => [
  [{ vi: "Giá, trả một lần", en: "Price, paid once" }, formatVnd(prices.FREE), formatVnd(prices.PREMIUM), formatVnd(prices.VIP)],
  [
    { vi: "Thiệp mở cho khách", en: "Invitation online" },
    { vi: `${free.trialDays} ngày dùng thử`, en: `${free.trialDays}-day trial` },
    { vi: years(premium.keepDaysAfterWedding, "vi"), en: years(premium.keepDaysAfterWedding, "en") },
    { vi: years(vip.keepDaysAfterWedding, "vi"), en: years(vip.keepDaysAfterWedding, "en") },
  ],
  [{ vi: "Mẫu thiệp", en: "Templates" }, String(basic), String(n), String(n)],
  [{ vi: "Ảnh trong album", en: "Album photos" }, String(free.maxPhotos), premium.maxPhotos.toLocaleString("vi-VN"), vip.maxPhotos.toLocaleString("vi-VN")],
  [{ vi: "Bài nhạc", en: "Songs" }, String(free.maxTracks), String(premium.maxTracks), String(vip.maxTracks)],
  [{ vi: "Danh sách khách, link riêng, QR", en: "Guest list, named links, QR" }, yes, yes, yes],
  [{ vi: "Xác nhận tham dự, sổ lưu bút", en: "RSVP, guestbook" }, yes, yes, yes],
  [{ vi: "Khách yêu cầu bài hát", en: "Guest song requests" }, yes, yes, yes],
  [{ vi: "Tự thiết kế thiệp", en: "Design your own" }, { vi: "Xem thử", en: "Preview only" }, yes, yes],
  [{ vi: "Màn mở bằng video", en: "Video opening" }, no, yes, yes],
  [{ vi: "Hộp quà mừng QR", en: "Gift box with QR" }, no, yes, yes],
  [{ vi: "Slide chiếu tại tiệc", en: "Reception slideshow" }, no, yes, yes],
  [{ vi: `Dòng "Tạo bởi ${SITE_NAME}"`, en: `"Made with ${SITE_NAME}" line` }, { vi: "Có", en: "Shown" }, { vi: "Không", en: "None" }, { vi: "Không", en: "None" }],
  [{ vi: "Người chỉnh thiệp 1-1", en: "1-on-1 design help" }, no, no, yes],
];

const cell = (v: L | string) => (typeof v === "string" ? v : <T vi={v.vi} en={v.en} />);

export default async function FeaturesPage() {
  const rows = compareRows(await getPlanPrices());
  return (
    <div className="lx-page lp hm flex min-h-screen flex-col">
      <SiteHeader active="tinh-nang" />
      <main className="flex-1">
        {/* ================= Mở đầu + mục lục ================= */}
        <section className="hm-blush py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-5">
            <div className="lp-reveal max-w-3xl">
              <p className="hm-label">
                <T vi="Tính năng" en="Features" />
              </p>
              <h1 className={`${display.className} mt-4 text-[2.5rem] font-normal leading-[1.08] sm:text-6xl`}>
                <T vi={`Mọi thứ ${SITE_NAME} làm được cho đám cưới của bạn`} en={`Everything ${SITE_NAME} does for your wedding`} />
              </h1>
              <p className="mt-6 max-w-2xl text-[16.5px] leading-relaxed text-[var(--lx-dim)]">
                <T
                  vi="Từ tấm thiệp gửi khách, danh sách khách mời, quà mừng, nhạc, ảnh, đến sổ thu chi, tìm studio cưới, và bộ công cụ riêng cho nhiếp ảnh gia. Mỗi phần dưới đây nói ngắn gọn chức năng đó làm gì."
                  en="From the invitation you send, the guest list, gifts, music and photos, to the wedding budget, finding a studio, and a toolkit for photographers. Each part below says briefly what it does."
                />
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-6">
                <Link href={CREATE_HREF} className="hm-btn hm-btn-primary">
                  <T vi="Tạo thiệp miễn phí" en="Create a free invitation" />
                </Link>
                <a href="#so-sanh-goi" className="hm-link">
                  <T vi="So sánh các gói" en="Compare plans" /> <span aria-hidden>→</span>
                </a>
              </div>
            </div>
            <nav aria-label="Mục lục · Contents" className="lp-reveal mt-14 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3" style={{ "--i": 1 } as CSSProperties}>
              {[...GROUPS.map((g) => [g.id, g.label] as const), ["so-sanh-goi", { vi: "So sánh các gói", en: "Compare plans" }] as const].map(([id, label], i) => (
                <a key={id} href={`#${id}`} className="hm-rule group flex items-baseline gap-4 py-3.5 text-[15px] transition hover:text-rose-700">
                  <span className={`${display.className} w-6 text-[var(--lx-dim)] lining-nums`}>{String(i + 1).padStart(2, "0")}</span>
                  <T vi={label.vi} en={label.en} />
                </a>
              ))}
            </nav>
          </div>
        </section>

        {/* ================= Từng nhóm chức năng ================= */}
        {GROUPS.map((g, gi) => (
          <section key={g.id} id={g.id} className={`scroll-mt-28 py-20 sm:py-28 ${g.dark ? "hm-dark relative overflow-hidden" : "border-t border-[var(--lx-line)]"}`}>
            <div className={`mx-auto grid max-w-7xl gap-12 px-5 lg:gap-20 ${gi % 2 ? "lg:grid-cols-[1.2fr_0.8fr]" : "lg:grid-cols-[0.8fr_1.2fr]"}`}>
              <div className={`lp-reveal lg:sticky lg:top-28 lg:self-start ${gi % 2 ? "lg:order-last" : ""}`}>
                <p className="hm-label">
                  <span className="lining-nums">{String(gi + 1).padStart(2, "0")}</span> · <T vi={g.label.vi} en={g.label.en} />
                </p>
                <h2 className={`${display.className} mt-4 text-[2.1rem] font-normal leading-[1.1] sm:text-[2.8rem]`}>
                  <T vi={g.title.vi} en={g.title.en} />
                </h2>
                <p className={`mt-5 text-[16px] leading-relaxed ${g.dark ? "text-white/70" : "text-[var(--lx-dim)]"}`}>
                  <T vi={g.desc.vi} en={g.desc.en} />
                </p>
                <div className="hm-photo hm-shadow mt-9 aspect-[4/3] max-lg:max-w-md" aria-hidden>
                  <img src={g.img} alt="" loading="lazy" />
                </div>
              </div>
              <div className="grid content-start gap-x-10 gap-y-9 sm:grid-cols-2">
                {g.items.map((f, i) => (
                  <div key={f.t.vi} className="hm-rule lp-reveal pt-5" style={{ "--i": i % 2 } as CSSProperties}>
                    <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-lg font-semibold">
                      <T vi={f.t.vi} en={f.t.en} />
                      {f.tag && <TagBadge tag={f.tag} dark={g.dark} />}
                    </h3>
                    <p className={`mt-2 leading-relaxed ${g.dark ? "text-white/70" : "text-[var(--lx-dim)]"}`}>
                      <T vi={f.d.vi} en={f.d.en} />
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ))}

        {/* ================= So sánh gói ================= */}
        <section id="so-sanh-goi" className="scroll-mt-28 border-t border-[var(--lx-line)] py-20 sm:py-28">
          <div className="mx-auto max-w-5xl px-5">
            <div className="lp-reveal mx-auto max-w-2xl text-center">
              <p className="hm-label">
                <T vi="Bảng giá" en="Pricing" />
              </p>
              <h2 className={`${display.className} mt-4 text-[2.1rem] font-normal leading-[1.1] sm:text-5xl`}>
                <T vi="Gói nào có gì" en="What each plan includes" />
              </h2>
              <p className="mt-5 text-[16px] leading-relaxed text-[var(--lx-dim)]">
                <T
                  vi="Gói tính theo từng đám cưới, trả một lần, không gia hạn hằng tháng. Nâng cấp sau chỉ trả phần chênh lệch."
                  en="Plans are per wedding, paid once, no monthly renewal. Upgrading later costs only the difference."
                />
              </p>
            </div>
            <div className="lp-reveal mt-12 overflow-hidden rounded-[1.5rem] border border-[var(--lx-line)] bg-white/70">
              <table className="w-full table-fixed text-left text-[12.5px] leading-snug sm:text-[14.5px]">
                <thead>
                  <tr className="border-b border-[var(--lx-line)]">
                    <th className="w-[34%] px-3 py-4 font-medium text-[var(--lx-dim)] sm:w-[40%] sm:px-5" scope="col">
                      <span className="sr-only">
                        <T vi="Quyền lợi" en="Feature" />
                      </span>
                    </th>
                    <th className="px-1.5 py-4 text-center font-semibold sm:px-3" scope="col">
                      <T vi={free.label} en="Free trial" />
                    </th>
                    <th className="bg-rose-50/70 px-1.5 py-4 text-center font-semibold text-rose-800" scope="col">
                      {premium.label}
                    </th>
                    <th className="px-1.5 py-4 text-center font-semibold sm:px-3" scope="col">
                      {vip.label}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, a, b, c]) => (
                    <tr key={label.vi} className="border-b border-[var(--lx-line)] last:border-0">
                      <th scope="row" className="px-3 py-3.5 font-normal sm:px-5">
                        <T vi={label.vi} en={label.en} />
                      </th>
                      <td className="px-1.5 py-3.5 text-center lining-nums sm:px-3">{cell(a)}</td>
                      <td className="bg-rose-50/70 px-1.5 py-3.5 text-center lining-nums">{cell(b)}</td>
                      <td className="px-1.5 py-3.5 text-center lining-nums sm:px-3">{cell(c)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="lp-reveal mt-6 text-center text-[14.5px] leading-relaxed text-[var(--lx-dim)]">
              <T vi={FREE_FOR_ALL.vi} en={FREE_FOR_ALL.en} />
            </p>
            <div className="lp-reveal mt-10 flex flex-wrap items-center justify-center gap-6">
              <Link href={CREATE_HREF} className="hm-btn hm-btn-primary">
                <T vi={`Dùng thử ${free.trialDays} ngày`} en={`Start the ${free.trialDays}-day trial`} />
              </Link>
              <Link href="/templates" prefetch={false} className="hm-link">
                <T vi="Xem mẫu thiệp" en="Browse templates" /> <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function TagBadge({ tag, dark }: { tag: Tag; dark?: boolean }) {
  const cls =
    tag === "paid"
      ? dark
        ? "border-white/30 text-white/80"
        : "border-rose-300 text-rose-700"
      : dark
        ? "border-white/20 text-white/60"
        : "border-stone-300 text-stone-500";
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] ${cls}`}>
      {tag === "paid" ? <T vi="Gói trả phí" en="Paid plans" /> : <T vi="Miễn phí" en="Free" />}
    </span>
  );
}
