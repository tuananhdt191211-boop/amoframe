import type { PlanPrices } from "@/lib/plans";
import { SITE_NAME } from "@/lib/site";
import { moneyIn, type SiteLang } from "@/lib/site-lang";
import { TEMPLATES } from "@/templates";

/** Chữ của trang chủ giới thiệu (src/app/page.tsx) theo ngôn ngữ; bản tiếng Anh ở /en */
export function landingCopy(lang: SiteLang, prices: PlanPrices) {
  const n = TEMPLATES.length;
  const premium = moneyIn(lang, prices.PREMIUM);
  const vip = moneyIn(lang, prices.VIP);
  if (lang === "en") {
    return {
      metaTitle: `Online wedding invitations with RSVP | ${SITE_NAME}`,
      metaDescription: `Create a beautiful online wedding invitation from ${n} designed templates, send it by link, collect RSVPs and wishes, and share your wedding album.`,
      nav: { templates: "Templates", features: "Features", services: "Wedding services", creators: "For photographers", pricing: "Pricing", faq: "FAQ" },
      hero: {
        label: "Online wedding invitations",
        title1: "Online wedding invitations,",
        accent: "as elegant",
        title2: " as print",
        lead: `Pick one of ${n} designed templates, fill in your wedding details and send it to guests on WhatsApp, Zalo or Facebook. Guests open it, RSVP and leave wishes right on their phones.`,
        browse: `Browse ${n} templates`,
        trust: ["7-day free trial", "Unlimited edits", "No card needed"],
      },
      stats: (openings: number) => [
        [`${n}`, "designed templates"],
        [`${openings}`, "opening animations"],
        ["1 link", "for every guest"],
        ["7 days", "free trial"],
      ],
      collection: { label: "The collection", title: "Templates for every style", desc: "Modern, classic, European and traditional Vietnamese. Each template has its own opening, colours and effects.", all: `See all ${n} templates` },
      steps: {
        label: "How it works",
        title: "Three steps to your invitation",
        items: [
          ["Choose a template", `${n} templates with their own opening, colours and effects. Switch any time, your details stay.`],
          ["Add your wedding details", "Names, both families, time and venue, wedding photos, music. The invitation updates as you type."],
          ["Send it to your guests", "Share the link on WhatsApp, Zalo or Facebook, or print the QR code on paper cards. Every guest can get an invitation with their own name."],
        ] as [string, string][],
        cta: "Start your invitation",
      },
      features: {
        all: "See every feature",
        label: "In every invitation",
        title: "Everything guests need, in one link",
        desc: "More than a card: guests RSVP, get directions, send gifts and wishes from their phones. Edit as often as you like, the link never changes.",
        items: [
          ["RSVP", "Guests reply on the invitation, no account needed. You know exactly how many tables to book."],
          ["Guest list", "A personal link for each guest. See who received it, opened it and replied."],
          ["Gift box", "A bank QR code straight to the couple's account, no middleman and no fees."],
          ["Music", "Your own wedding playlist starts when guests open the invitation. Guests can request songs too."],
          ["English or bilingual", "Write your invitation in Vietnamese, English or both, guests switch with one tap. The lunar date is calculated for you."],
          ["Wedding album", "Your photos look great on every phone, with a guestbook for wishes."],
        ] as [string, string][],
      },
      services: {
        label: "More than an invitation",
        title: "With you all the way to the big day",
        desc: "From finding a photo studio to sending invitations, everything you need is in one place.",
        more: "Learn more",
        items: [
          { title: "Handwritten letters", desc: "Confessions, birthdays, Christmas, New Year: pick a card, write your words, add music, send a link. Free to write and preview." },
          { title: "Wedding studios", desc: "Find photo studios, bridal gowns and suits near you, with Google Maps ratings." },
          { title: "Wedding moments", desc: "Wedding photos shared by couples, inspiration for your own shoot." },
          { title: "Community", desc: "Ask for advice, see work and connect with photographers and artists." },
          { title: "Wedding blog", desc: "Wedding planning tips from people who have been there." },
        ],
      },
      studio: {
        label: "For photographers and artists",
        desc: "Your portfolio and business tools in one place: deliver photos to clients, manage your shoot calendar, sign contracts and track payments. Free to start.",
        points: ["Your own portfolio page, on your own domain if you like", "PIN-protected delivery albums where clients pick photos to retouch", "A booking calendar clients can book online", "Online contracts with payment in instalments"],
        cta: "Create a free Studio",
        see: "See the Studios",
      },
      pricing: {
        label: "Pricing",
        title: "Pay once per wedding",
        desc: "No subscription, no hidden fees. Try everything free for 7 days, upgrade only when you love it.",
        popular: "Most popular",
        per: "/ wedding",
        startFree: "Start the 7-day trial",
        choose: (plan: string) => `Choose ${plan}`,
        compare: "Compare plans in detail",
      },
      faq: {
        label: "FAQ",
        title: "Frequently asked questions",
        desc: "Can't find your answer? Just try an invitation free for 7 days, no card needed.",
        items: [
          ["What is an online wedding invitation?", "A wedding invitation as a web page. You send one link by message; guests open it on their phone to see the details, get directions, RSVP and send wishes."],
          [
            "Does it cost anything?",
            `You can create and send an invitation free for 7 days. After that the link is paused until you upgrade (everything you made is kept): Premium for ${premium} keeps it online until a year after the wedding and adds all templates, the gift box, a larger album and the reception slideshow; VIP for ${vip} keeps the invitation and album forever, with 1-on-1 design help. Paid once per wedding, never renewed.`,
          ],
          ["How do I pay?", "Scan the bank QR code on the upgrade page with any Vietnamese banking app; the amount and reference fill in automatically. Your invitation is upgraded as soon as the transfer arrives. Moving from Premium to VIP, you only pay the difference."],
          ["Can I edit it after sending?", "Yes, as often as you like. The link stays the same, so guests always see the latest details."],
          ["Can I write it in English?", "Yes. Choose English or bilingual when you create it: every label, date and button on the invitation follows, and you can add English versions of your own texts."],
          ["How do I know who is coming?", "Guests confirm on the invitation, saying whether they will come and how many people are with them. You see the list and the total in your dashboard."],
          ["Do gift transfers go through a middleman?", `No. The QR code is a VietQR transfer straight to your own bank account; ${SITE_NAME} never holds or charges anything.`],
        ] as [string, string][],
      },
      final: { title: "Send a beautiful invitation for your big day", desc: "Create your invitation in minutes, free for 7 days, no card needed." },
      footer: {
        tagline: "Online wedding invitations and wedding services for couples in Vietnam.",
        invitations: "Invitations",
        create: "Create",
        explore: "Explore",
        support: "Support",
        moments: "Wedding moments",
        blog: "Wedding blog",
      },
      seal: { ring: "ONLINE WEDDING INVITATIONS · ELEGANT · ", label: "templates" },
    };
  }
  return {
    metaTitle: `Tạo thiệp cưới online đẹp, dùng thử miễn phí | ${SITE_NAME}`,
    metaDescription: `Tạo thiệp cưới online từ ${n} mẫu đẹp, gửi khách qua Zalo, Facebook. Khách xác nhận tham dự, gửi lời chúc, mừng cưới bằng mã QR. Dùng thử 7 ngày miễn phí.`,
    nav: { templates: "Mẫu thiệp", features: "Tính năng", services: "Dịch vụ cưới", creators: "Cho nhiếp ảnh gia", pricing: "Bảng giá", faq: "Hỏi đáp" },
    hero: {
      label: "Thiệp cưới online",
      title1: "Thiệp cưới online,",
      accent: "trang nhã",
      title2: " như thiệp in",
      lead: `Chọn một trong ${n} mẫu thiệp được thiết kế sẵn, điền thông tin lễ cưới và gửi cho khách qua Zalo, Facebook. Khách mở thiệp, xác nhận tham dự và gửi lời chúc ngay trên điện thoại.`,
      browse: `Xem ${n} mẫu thiệp`,
      trust: ["Dùng thử 7 ngày miễn phí", "Sửa không giới hạn", "Không cần thẻ"],
    },
    stats: (openings: number) => [
      [`${n}`, "mẫu thiệp thiết kế sẵn"],
      [`${openings}`, "kiểu mở thiệp"],
      ["1 đường link", "cho mọi khách mời"],
      ["7 ngày", "dùng thử miễn phí"],
    ],
    collection: { label: "Bộ sưu tập", title: "Mẫu thiệp cho mọi phong cách", desc: "Hiện đại, cổ điển, châu Âu, thiệp Việt truyền thống. Mỗi mẫu có màn mở thiệp, màu sắc và hiệu ứng riêng.", all: `Xem tất cả ${n} mẫu` },
    steps: {
      label: "Cách thực hiện",
      title: "Ba bước để có thiệp cưới",
      items: [
        ["Chọn mẫu thiệp", `${n} mẫu với màn mở thiệp, màu sắc và hiệu ứng riêng. Đổi mẫu lúc nào cũng được, thông tin đã nhập giữ nguyên.`],
        ["Điền thông tin lễ cưới", "Tên cô dâu chú rể, gia đình hai họ, giờ và địa điểm, ảnh cưới, nhạc nền. Thiệp bên cạnh cập nhật ngay khi bạn gõ."],
        ["Gửi cho khách mời", "Gửi đường link qua Zalo, Facebook hoặc in mã QR lên thiệp giấy. Mỗi khách có thể nhận một thiệp ghi tên riêng."],
      ] as [string, string][],
      cta: "Bắt đầu tạo thiệp",
    },
    features: {
      all: "Xem tất cả tính năng",
      label: "Trong mỗi tấm thiệp",
      title: "Mọi điều khách cần, trong một đường link",
      desc: "Thiệp không chỉ để xem: khách trả lời, chỉ đường, gửi quà mừng và lời chúc ngay trên điện thoại. Sửa thiệp không giới hạn, đường link giữ nguyên.",
      items: [
        ["Xác nhận tham dự", "Khách trả lời ngay trên thiệp, không cần đăng nhập. Bạn biết chính xác số người để đặt bàn."],
        ["Danh sách khách mời", "Mỗi khách một đường link có tên riêng. Biết ai đã nhận, đã xem và đã trả lời."],
        ["Hộp quà mừng", "Mã VietQR chuyển thẳng vào tài khoản của cô dâu chú rể, không qua trung gian, không thu phí."],
        ["Nhạc nền", "Danh sách phát riêng cho đám cưới, nhạc bắt đầu khi khách mở thiệp. Khách có thể gửi yêu cầu bài hát."],
        ["Lịch âm và nhiều lễ", "Tự tính ngày âm lịch, năm can chi. Lễ vu quy, lễ thành hôn hiển thị đúng cho khách từng bên. Thiệp tiếng Anh hoặc song ngữ cho khách nước ngoài."],
        ["Album ảnh cưới", "Ảnh cưới hiển thị đẹp trên mọi màn hình điện thoại, kèm sổ lưu bút để khách gửi lời chúc."],
      ] as [string, string][],
    },
    services: {
      label: "Hơn một tấm thiệp",
      title: "Đồng hành cùng bạn đến ngày cưới",
      desc: "Từ lúc tìm studio chụp ảnh đến khi gửi thiệp, mọi thứ bạn cần đều ở một nơi.",
      more: "Tìm hiểu thêm",
      items: [
        { title: "Thiệp thư tay", desc: "Tỏ tình, sinh nhật, Giáng Sinh, chúc Tết: chọn mẫu, viết lời của bạn, có nhạc và intro 3D, gửi bằng một link. Viết và xem thử miễn phí." },
        { title: "Studio cưới", desc: "Tìm studio chụp ảnh, váy cưới và vest gần bạn, kèm đánh giá từ Google Maps." },
        { title: "Khoảnh khắc cưới", desc: "Ảnh cưới do các cặp đôi chia sẻ, nguồn cảm hứng cho bộ ảnh của bạn." },
        { title: "Cộng đồng", desc: "Hỏi kinh nghiệm, xem tác phẩm và kết nối với nhiếp ảnh gia, họa sĩ." },
        { title: "Blog cưới", desc: "Kinh nghiệm chuẩn bị đám cưới từ những người đã trải qua." },
      ],
    },
    studio: {
      label: "Dành cho nhiếp ảnh gia và họa sĩ",
      desc: "Trang portfolio và công cụ làm nghề trong một: giao ảnh cho khách, quản lý lịch chụp, lập hợp đồng và theo dõi thanh toán. Miễn phí để bắt đầu.",
      points: ["Trang portfolio riêng, có thể gắn tên miền của bạn", "Album giao ảnh có mã PIN, khách tự chọn ảnh cần chỉnh", "Lịch làm việc, khách đặt lịch trực tuyến", "Hợp đồng ký online, thanh toán theo từng đợt"],
      cta: "Tạo Studio miễn phí",
      see: "Xem các Studio",
    },
    pricing: {
      label: "Bảng giá",
      title: "Trả một lần cho mỗi đám cưới",
      desc: "Không gia hạn, không phí ẩn. Dùng thử miễn phí 7 ngày, ưng ý rồi mới nâng cấp.",
      popular: "Được chọn nhiều",
      per: "/ đám cưới",
      startFree: "Dùng thử 7 ngày",
      choose: (plan: string) => `Chọn gói ${plan}`,
      compare: "So sánh chi tiết các gói",
    },
    faq: {
      label: "Hỏi đáp",
      title: "Câu hỏi thường gặp",
      desc: "Chưa thấy câu trả lời? Cứ tạo thử một thiệp, miễn phí 7 ngày, không cần thẻ thanh toán.",
      items: [
        [
          "Thiệp cưới online là gì?",
          "Là thiệp cưới dạng trang web. Bạn gửi một đường link qua Zalo, Facebook hoặc tin nhắn; khách mở trên điện thoại để xem thông tin lễ cưới, chỉ đường, xác nhận tham dự và gửi lời chúc.",
        ],
        [
          "Tạo thiệp có mất phí không?",
          `Bạn được tạo và gửi thiệp miễn phí trong 7 ngày. Hết 7 ngày, link thiệp tạm khóa cho tới khi nâng cấp (mọi nội dung vẫn được giữ): Premium ${premium} giữ thiệp đến 1 năm sau ngày cưới, mở toàn bộ mẫu, hộp quà mừng, album lớn và slide chiếu tiệc; VIP ${vip} lưu giữ thiệp và album vĩnh viễn, kèm hỗ trợ chỉnh thiệp 1-1. Trả một lần cho mỗi đám cưới, không gia hạn.`,
        ],
        [
          "Thanh toán thế nào?",
          "Bạn quét mã QR ngân hàng hiện trên trang nâng cấp, mọi app ngân hàng đều quét được và tự điền số tiền, nội dung. Tiền về là thiệp được nâng gói ngay, không cần thẻ tín dụng. Đang ở Premium muốn lên VIP thì chỉ trả phần chênh lệch.",
        ],
        ["Đã gửi thiệp rồi có sửa được không?", "Được. Bạn sửa bao nhiêu lần cũng được, đường link giữ nguyên nên khách luôn thấy thông tin mới nhất."],
        ["Đổi mẫu thiệp có phải nhập lại thông tin không?", "Không. Thông tin được giữ nguyên, bạn chỉ chọn mẫu khác và lưu lại."],
        ["Làm sao biết ai sẽ đến dự?", "Khách bấm xác nhận ngay trên thiệp, chọn có đến hay không và số người đi cùng. Bạn xem danh sách và tổng số khách trong trang quản lý."],
        ["Tiền mừng qua hộp quà mừng có đi qua trung gian không?", `Không. Mã QR là mã chuyển khoản VietQR tới thẳng tài khoản ngân hàng của bạn, ${SITE_NAME} không giữ hay thu phí khoản tiền nào.`],
      ] as [string, string][],
    },
    final: { title: "Gửi lời mời thật đẹp cho ngày trọng đại", desc: "Tạo thiệp trong vài phút, dùng thử 7 ngày miễn phí, không cần thẻ thanh toán." },
    footer: {
      tagline: "Thiệp cưới online và dịch vụ cưới cho các cặp đôi Việt Nam.",
      invitations: "Thiệp cưới",
      create: "Tạo thiệp",
      explore: "Khám phá",
      support: "Hỗ trợ",
      moments: "Khoảnh khắc cưới",
      blog: "Blog cưới",
    },
    seal: { ring: "THIỆP CƯỚI ONLINE · TRANG NHÃ · TINH TẾ · ", label: "mẫu thiệp" },
  };
}
