import type { L } from "@/components/T";
import type { Category, Template } from "@/templates";

/**
 * Trang đích theo phong cách thiệp (/templates/style/[style]): mỗi trang trả lời một cụm từ khách hay tìm
 * ("thiệp cưới Hàn Quốc", "thiệp cưới online miễn phí") và làm trang đích cho quảng cáo cùng chủ đề.
 * Khóa là đường dẫn đã lên Google: không đổi tên, chỉ thêm. Mỗi phong cách một bài viết riêng, đừng chép lại chữ giữa các trang.
 */
export type StyleKey = Category | "mien-phi";

export type StylePage = {
  key: StyleKey;
  /** Tên ngắn trên dãy liên kết */
  label: L;
  h1: L;
  /** Tiêu đề và mô tả trên Google (tiếng Việt); {n} = số mẫu */
  title: string;
  description: string;
  lead: L;
  /** Vài đoạn tư vấn dưới lưới mẫu */
  notes: { t: L; d: L }[];
};

export const STYLE_PAGES: StylePage[] = [
  {
    key: "mien-phi",
    label: { vi: "Miễn phí", en: "Free" },
    h1: { vi: "Thiệp cưới online miễn phí", en: "Free online wedding invitations" },
    title: "Thiệp cưới online miễn phí: {n} mẫu dùng thử 7 ngày",
    description: "{n} mẫu thiệp cưới online miễn phí: tạo trong vài phút, gửi khách qua Zalo, nhận xác nhận tham dự. Dùng thử 7 ngày, không cần thẻ.",
    lead: {
      vi: "Các mẫu dưới đây dùng được ngay trên gói dùng thử. Tạo thiệp, gửi link cho khách và nhận xác nhận tham dự trong 7 ngày mà không phải trả tiền.",
      en: "Every template below works on the free trial. Make your invitation, send the link and collect RSVPs for 7 days without paying.",
    },
    notes: [
      {
        t: { vi: "Miễn phí gồm những gì?", en: "What is free?" },
        d: {
          vi: "Bạn được tạo và sửa thiệp, thêm ảnh cưới và nhạc, gửi link có tên từng khách, nhận xác nhận tham dự và lời chúc. Cuối thiệp có dòng ghi tên Amoframe.",
          en: "Create and edit your invitation, add photos and music, send a named link to each guest, and receive RSVPs and wishes. The invitation ends with an Amoframe line.",
        },
      },
      {
        t: { vi: "Sau 7 ngày thì sao?", en: "What happens after 7 days?" },
        d: {
          vi: "Link thiệp tạm khóa cho đến khi bạn nâng gói. Mọi thông tin, ảnh và danh sách khách vẫn được giữ, nâng gói là link mở lại như cũ.",
          en: "The link pauses until you upgrade. Your details, photos and guest list are kept, and the same link opens again once you upgrade.",
        },
      },
      {
        t: { vi: "Nên bắt đầu lúc nào?", en: "When should you start?" },
        d: {
          vi: "Hãy tạo thử để chọn mẫu và xem thiệp trên điện thoại của mình trước. Khi đã chốt giờ và địa điểm thì nâng gói rồi mới gửi rộng, để khách mở lúc nào cũng được.",
          en: "Try templates on your own phone first. Once the time and venue are final, upgrade before sending it widely so guests can open it any time.",
        },
      },
    ],
  },
  {
    key: "han-quoc",
    label: { vi: "Hàn Quốc", en: "Korean" },
    h1: { vi: "Thiệp cưới phong cách Hàn Quốc", en: "Korean-style wedding invitations" },
    title: "{n} mẫu thiệp cưới Hàn Quốc online nhẹ nhàng, tinh tế",
    description: "{n} mẫu thiệp cưới phong cách Hàn Quốc: màu be, trắng ngà, chữ thanh mảnh, ảnh lớn. Xem thử trên điện thoại, điền tên và gửi qua Zalo.",
    lead: {
      vi: "Màu be, trắng ngà và xanh sương, chữ thanh mảnh, nhiều khoảng thở. Kiểu thiệp hợp với ảnh studio Hàn hoặc ảnh chụp ánh sáng tự nhiên.",
      en: "Beige, ivory and misty blue, slim lettering and plenty of breathing room. Made for Korean studio portraits and natural-light photos.",
    },
    notes: [
      {
        t: { vi: "Chọn ảnh bìa", en: "Choosing the cover photo" },
        d: {
          vi: "Ảnh ít chi tiết, nền trơn và hai bạn đứng gần giữa khung sẽ hợp nhất. Ảnh có nền rối làm mất vẻ nhẹ của kiểu này.",
          en: "A plain background with the two of you near the centre works best. A busy backdrop breaks the airy look.",
        },
      },
      {
        t: { vi: "Lời mời ngắn", en: "Keep the wording short" },
        d: {
          vi: "Thiệp Hàn thường chỉ có một lời ngỏ hai đến bốn câu, sau đó là ngày giờ, địa điểm và album. Viết gọn thì bố cục mới thoáng.",
          en: "Korean invitations usually carry a short note of two to four lines, then the date, venue and album. Brevity keeps the layout open.",
        },
      },
      {
        t: { vi: "Vẫn đủ thông tin hai họ", en: "Both families still fit" },
        d: {
          vi: "Bạn vẫn ghi được tên cha mẹ hai bên, lễ vu quy, lễ thành hôn và ngày âm lịch, nên người lớn trong nhà đọc không thấy thiếu.",
          en: "You can still list both sets of parents, each ceremony and the lunar date, so older relatives find everything they expect.",
        },
      },
    ],
  },
  {
    key: "truyen-thong",
    label: { vi: "Truyền thống", en: "Traditional" },
    h1: { vi: "Thiệp cưới truyền thống Việt Nam", en: "Traditional Vietnamese wedding invitations" },
    title: "{n} mẫu thiệp cưới truyền thống đỏ vàng, song hỷ",
    description: "{n} mẫu thiệp cưới truyền thống online: đỏ son, vàng, chữ Hỷ, hoa sen, đèn lồng. Đủ tên hai họ, lễ vu quy, thành hôn và ngày âm lịch.",
    lead: {
      vi: "Đỏ son và vàng, chữ Hỷ, hoa sen, đèn lồng, cổng son. Những mẫu để gửi họ hàng, người lớn tuổi và khách của cha mẹ.",
      en: "Lacquer red and gold, the double-happiness sign, lotus, lanterns and palace gates. For relatives, elders and your parents' guests.",
    },
    notes: [
      {
        t: { vi: "Cách ghi tên hai họ", en: "Listing both families" },
        d: {
          vi: "Thiệp thường ghi tên cha mẹ nhà trai và nhà gái trước, sau đó mới tới tên cô dâu chú rể. Nếu cha hoặc mẹ đã mất, nhiều nhà ghi thêm chữ \"cố\" trước tên; hãy hỏi người lớn trong nhà trước khi gửi.",
          en: "Parents of both sides usually come first, then the couple. Families often mark a late parent with the word \"cố\" before the name; check with your elders before sending.",
        },
      },
      {
        t: { vi: "Vu quy và thành hôn", en: "Two ceremonies" },
        d: {
          vi: "Lễ vu quy ở nhà gái và lễ thành hôn ở nhà trai có thể khác giờ, khác nơi. Bạn nhập từng lễ, mỗi khách mở link sẽ thấy đúng lễ của bên mình trước.",
          en: "The bride's and the groom's ceremonies can differ in time and place. Enter each one, and a guest's link shows their side's ceremony first.",
        },
      },
      {
        t: { vi: "Ngày âm lịch", en: "Lunar date" },
        d: {
          vi: "Ngày âm và năm can chi được tính sẵn từ ngày dương bạn nhập, không cần tra lịch.",
          en: "The lunar date and year name are worked out from the date you enter.",
        },
      },
    ],
  },
  {
    key: "toi-gian",
    label: { vi: "Tối giản", en: "Minimal" },
    h1: { vi: "Thiệp cưới tối giản", en: "Minimal wedding invitations" },
    title: "{n} mẫu thiệp cưới tối giản, hiện đại",
    description: "{n} mẫu thiệp cưới tối giản online: nền trắng, chữ lớn, ít họa tiết, dễ đọc trên điện thoại. Xem thử và tạo thiệp trong vài phút.",
    lead: {
      vi: "Nền trơn, chữ lớn, đường kẻ mảnh và gần như không họa tiết. Khách nhìn một lần là biết ai cưới, ngày nào, ở đâu.",
      en: "Plain grounds, large type, thin rules and almost no ornament. One glance tells guests who, when and where.",
    },
    notes: [
      {
        t: { vi: "Hai màu là đủ", en: "Two colours are enough" },
        d: {
          vi: "Một màu nền và một màu chữ. Muốn có điểm nhấn thì chọn theo màu hoa cưới hoặc màu trang trí tiệc.",
          en: "One for the ground, one for the text. For an accent, borrow the colour of your bouquet or your venue decor.",
        },
      },
      {
        t: { vi: "Không có ảnh cưới vẫn đẹp", en: "Fine without wedding photos" },
        d: {
          vi: "Nếu chưa chụp ảnh, thiệp chữ vẫn trọn vẹn. Khi có ảnh, bạn thêm vào album sau mà link không đổi.",
          en: "Not photographed yet? A type-only card still feels complete. Add photos later, the link stays the same.",
        },
      },
      {
        t: { vi: "Bớt phần không cần", en: "Skip what you don't need" },
        d: {
          vi: "Tiệc nhỏ thì cứ để trống những mục không dùng như chuyện tình yêu hay lịch trình, thiệp sẽ ngắn lại.",
          en: "For a small party, leave the love story or schedule blank and the invitation gets shorter.",
        },
      },
    ],
  },
  {
    key: "hoa-tuoi",
    label: { vi: "Hoa tươi", en: "Floral" },
    h1: { vi: "Thiệp cưới hoa tươi", en: "Floral wedding invitations" },
    title: "{n} mẫu thiệp cưới hoa: hồng, mẫu đơn, lan, sen",
    description: "{n} mẫu thiệp cưới online trang trí hoa thật: hồng nhung, hồng phấn, mẫu đơn, lan trắng. Cánh hoa rơi, nhạc nền và album ảnh cưới của bạn.",
    lead: {
      vi: "Hoa chụp thật ôm quanh tên hai bạn: hồng nhung, hồng phấn, mẫu đơn, lan trắng. Mở thiệp là cánh hoa rơi.",
      en: "Photographed flowers wrap your names: velvet roses, blush roses, peonies, white orchids. Petals fall as the card opens.",
    },
    notes: [
      {
        t: { vi: "Chọn theo hoa cầm tay", en: "Match your bouquet" },
        d: {
          vi: "Dùng cùng loại hoa với bó hoa cô dâu hoặc hoa bàn tiệc để thiệp và ngày cưới ăn khớp với nhau.",
          en: "Pick the flower in the bouquet or on the tables, so the invitation and the day belong together.",
        },
      },
      {
        t: { vi: "Hoa đậm hay hoa nhạt", en: "Deep or soft flowers" },
        d: {
          vi: "Hồng nhung và đỏ đậm hợp tiệc tối, nhà hàng. Hồng phấn, kem và trắng hợp lễ ban ngày, sân vườn.",
          en: "Deep reds suit evening receptions indoors. Blush, cream and white suit daytime and garden ceremonies.",
        },
      },
      {
        t: { vi: "Để ảnh không bị rối", en: "Keep photos clear" },
        d: {
          vi: "Thiệp đã nhiều hoa thì chọn ảnh bìa ít hoa, để gương mặt hai bạn vẫn là phần nổi nhất.",
          en: "With this many flowers on the card, use a cover photo with few of them, so your faces stand out.",
        },
      },
    ],
  },
  {
    key: "sang-trong",
    label: { vi: "Sang trọng", en: "Luxury" },
    h1: { vi: "Thiệp cưới sang trọng", en: "Luxury wedding invitations" },
    title: "{n} mẫu thiệp cưới sang trọng đen vàng, nhung đỏ",
    description: "{n} mẫu thiệp cưới sang trọng online: đen vàng, xanh ngọc lục bảo, rèm nhung, chữ ánh kim. Hợp tiệc tối ở khách sạn, trung tâm tiệc cưới.",
    lead: {
      vi: "Đen vàng, ngọc lục bảo, rèm nhung và chữ ánh kim. Hợp với tiệc tối ở khách sạn hoặc trung tâm tiệc cưới.",
      en: "Black and gold, emerald, velvet curtains and metallic lettering. For evening receptions in hotels and ballrooms.",
    },
    notes: [
      {
        t: { vi: "Ảnh nào hợp nền tối", en: "Photos for a dark ground" },
        d: {
          vi: "Ảnh chụp đêm, ảnh trong sảnh hoặc ảnh đen trắng sẽ hòa vào nền. Ảnh ngoài trời quá sáng dễ bị chói.",
          en: "Night shots, ballroom portraits and black-and-white photos blend in. Very bright outdoor photos can glare.",
        },
      },
      {
        t: { vi: "Ghi rõ trang phục", en: "Mention the dress code" },
        d: {
          vi: "Tiệc trang trọng nên ghi màu hoặc kiểu trang phục mong muốn trong lời mời, khách sẽ đỡ phải nhắn hỏi.",
          en: "For a formal party, add the colours or attire you hope for, so guests need not ask.",
        },
      },
      {
        t: { vi: "Dùng lại trong tiệc", en: "Carry it into the reception" },
        d: {
          vi: "Ảnh trong album thiệp có thể chiếu thành slide trên màn hình tiệc với các gói trả phí.",
          en: "On paid plans, the photos in your album can also play as a slideshow on the reception screen.",
        },
      },
    ],
  },
  {
    key: "hien-dai",
    label: { vi: "Hiện đại", en: "Modern" },
    h1: { vi: "Thiệp cưới hiện đại", en: "Modern wedding invitations" },
    title: "{n} mẫu thiệp cưới hiện đại: tạp chí, điện ảnh, vé máy bay",
    description: "{n} mẫu thiệp cưới hiện đại online theo kiểu bìa tạp chí, cuộn phim, vé máy bay, đèn neon. Thiệp cưới độc đáo để gửi bạn bè qua Zalo.",
    lead: {
      vi: "Bìa tạp chí, cuộn phim đếm ngược, thẻ lên máy bay, biển neon. Dành cho cặp đôi muốn bạn bè mở thiệp rồi nhắn lại ngay.",
      en: "Magazine covers, film countdowns, boarding passes and neon signs. For couples whose friends will text back the moment they open it.",
    },
    notes: [
      {
        t: { vi: "Chọn ý tưởng của riêng mình", en: "Start from your story" },
        d: {
          vi: "Hay đi du lịch thì chọn vé máy bay, mê phim thì chọn cuộn phim, thích thời trang thì chọn bìa tạp chí.",
          en: "Travellers can take the boarding pass, film lovers the reel, fashion lovers the magazine cover.",
        },
      },
      {
        t: { vi: "Hai nhóm khách, hai cảm giác", en: "Two groups of guests" },
        d: {
          vi: "Nếu người lớn quen thiệp đỏ, bạn có thể in thêm thiệp giấy truyền thống kèm mã QR dẫn tới thiệp online này.",
          en: "If elders expect a red card, print a traditional one with a QR code that opens this online invitation.",
        },
      },
      {
        t: { vi: "Kiểm tra trên máy thật", en: "Check it on a real phone" },
        d: {
          vi: "Màn mở của nhóm này có nhiều chuyển động. Hãy gửi link cho một hai người thân mở thử trước khi gửi cho tất cả.",
          en: "These openings move a lot. Send the link to one or two relatives first, then to everyone.",
        },
      },
    ],
  },
  {
    key: "co-dien",
    label: { vi: "Cổ điển", en: "Classic" },
    h1: { vi: "Thiệp cưới cổ điển", en: "Classic wedding invitations" },
    title: "{n} mẫu thiệp cưới cổ điển, vintage",
    description: "{n} mẫu thiệp cưới cổ điển online: lá thư tay, tem bưu điện, dấu mộc, viền vàng. Vẻ thiệp in quen thuộc, gửi bằng một đường link.",
    lead: {
      vi: "Lá thư tay, tem bưu điện, dấu mộc ngày cưới, viền vàng mảnh. Giống tấm thiệp giấy được giữ trong ngăn kéo nhiều năm.",
      en: "Handwritten letters, postage stamps, a postmark with your date, thin gold borders. Like a paper card kept in a drawer for years.",
    },
    notes: [
      {
        t: { vi: "Hợp mọi lứa tuổi", en: "Suits every age" },
        d: {
          vi: "Bố cục cân giữa, chữ có chân và thứ tự quen thuộc giúp người lớn tuổi đọc dễ. Nếu chỉ dùng một mẫu cho tất cả khách, đây là lựa chọn an toàn.",
          en: "Centred layouts, serif type and a familiar order read easily for older guests. A safe pick when one card must suit everyone.",
        },
      },
      {
        t: { vi: "Ảnh tông ấm", en: "Warm-toned photos" },
        d: {
          vi: "Ảnh ngả vàng hoặc đen trắng rất hợp. Bạn chỉnh tông ấm và bộ lọc ngay trong phần sửa ảnh, không cần ứng dụng khác.",
          en: "Sepia or black-and-white suits it well. Adjust warmth and filters right in the photo editor.",
        },
      },
      {
        t: { vi: "Lời mời trang trọng", en: "Formal wording" },
        d: {
          vi: "Kiểu thiệp này hợp với lối viết \"Trân trọng kính mời\". Nhớ ghi đủ thứ, ngày, giờ đón khách và giờ khai tiệc.",
          en: "Formal phrasing fits here. Include the weekday, the date, when doors open and when dinner starts.",
        },
      },
    ],
  },
  {
    key: "lang-man",
    label: { vi: "Lãng mạn", en: "Romantic" },
    h1: { vi: "Thiệp cưới lãng mạn", en: "Romantic wedding invitations" },
    title: "{n} mẫu thiệp cưới lãng mạn, dễ thương",
    description: "{n} mẫu thiệp cưới lãng mạn online: màu nước, pastel, sổ ảnh polaroid, boho. Kể chuyện tình yêu của hai bạn cùng ảnh và nhạc.",
    lead: {
      vi: "Màu nước loang, pastel ngọt, sổ ảnh polaroid, đất nung boho. Những mẫu để kể chuyện hai người gặp nhau thế nào.",
      en: "Watercolour washes, sweet pastels, polaroid books and boho clay tones. Cards that tell how you met.",
    },
    notes: [
      {
        t: { vi: "Kể ba mốc là đủ", en: "Three moments are enough" },
        d: {
          vi: "Lần đầu gặp, lời cầu hôn và ngày cưới. Mỗi mốc một tấm ảnh và một hai câu thì khách đọc hết.",
          en: "First meeting, proposal, wedding day. One photo and a line or two for each, and guests will read it all.",
        },
      },
      {
        t: { vi: "Dùng ảnh đời thường", en: "Everyday photos welcome" },
        d: {
          vi: "Ảnh chụp bằng điện thoại, ảnh đi chơi, ảnh cũ đều hợp với khung polaroid và màu nước.",
          en: "Phone snaps, holiday photos and old pictures all sit well in polaroid and watercolour frames.",
        },
      },
      {
        t: { vi: "Chọn bài hát của hai bạn", en: "Add your song" },
        d: {
          vi: "Nhạc phát khi khách mở thiệp. Một bài gắn với kỷ niệm riêng đáng nhớ hơn một bản nhạc cưới quen tai.",
          en: "Music starts when a guest opens the card. A song with a memory behind it beats a standard wedding tune.",
        },
      },
    ],
  },
  {
    key: "thien-nhien",
    label: { vi: "Thiên nhiên", en: "Nature" },
    h1: { vi: "Thiệp cưới thiên nhiên, tiệc ngoài trời", en: "Nature and outdoor wedding invitations" },
    title: "{n} mẫu thiệp cưới thiên nhiên cho tiệc sân vườn, bãi biển",
    description: "{n} mẫu thiệp cưới chủ đề thiên nhiên online: vườn lá, rêu xanh, sóng biển, lá thu. Hợp tiệc cưới sân vườn, bãi biển và Đà Lạt.",
    lead: {
      vi: "Vườn lá, rêu xanh, sóng biển, lá mùa thu. Hợp với tiệc sân vườn, bãi biển, đồi thông hoặc nhà ở quê.",
      en: "Leafy gardens, moss green, sea waves and autumn leaves. For garden, beach, hillside and countryside weddings.",
    },
    notes: [
      {
        t: { vi: "Chỉ đường thật rõ", en: "Make directions clear" },
        d: {
          vi: "Địa điểm ngoài trời thường khó tìm. Nhập đúng địa chỉ để khách bấm là mở bản đồ, và ghi thêm chỗ gửi xe.",
          en: "Outdoor venues can be hard to find. Enter the exact address so the map opens in one tap, and mention parking.",
        },
      },
      {
        t: { vi: "Nhắc khách về thời tiết", en: "Mention the weather" },
        d: {
          vi: "Một câu về giày đế bằng, áo khoác hoặc phương án khi mưa sẽ giúp khách chuẩn bị đúng.",
          en: "A line about flat shoes, a jacket or the rain plan helps guests come prepared.",
        },
      },
      {
        t: { vi: "Đổi giờ vẫn giữ link", en: "Plans can change" },
        d: {
          vi: "Nếu phải dời giờ vì thời tiết, bạn sửa trên thiệp và khách mở lại link cũ là thấy giờ mới.",
          en: "If the weather moves your ceremony, edit the invitation and the same link shows the new time.",
        },
      },
    ],
  },
  {
    key: "vui-tuoi",
    label: { vi: "Vui tươi", en: "Playful" },
    h1: { vi: "Thiệp cưới vui tươi, nhiều màu", en: "Bright, playful wedding invitations" },
    title: "{n} mẫu thiệp cưới vui tươi, rực rỡ",
    description: "{n} mẫu thiệp cưới online vui tươi: hướng dương, sao nhái, đồng tiền, hộp quà, pháo giấy. Màu sáng, hợp tiệc ban ngày và nhóm bạn trẻ.",
    lead: {
      vi: "Hướng dương, đồng tiền, sao nhái, hộp quà bật nắp và pháo giấy. Tấm thiệp mở ra là thấy vui.",
      en: "Sunflowers, gerberas, cosmos, gift boxes and confetti. Invitations that open with a smile.",
    },
    notes: [
      {
        t: { vi: "Viết như đang nói chuyện", en: "Write as you speak" },
        d: {
          vi: "Lời mời thân mật kiểu \"Tụi mình cưới rồi, đến chung vui nhé\" hợp với nhóm mẫu này hơn văn phong trang trọng.",
          en: "A friendly \"We're getting married, come celebrate!\" fits these cards better than formal phrasing.",
        },
      },
      {
        t: { vi: "Cho khách tham gia", en: "Let guests join in" },
        d: {
          vi: "Khách gửi lời chúc và yêu cầu bài hát ngay trên thiệp, bạn có sẵn danh sách nhạc cho buổi tiệc.",
          en: "Guests leave wishes and request songs on the invitation, which gives you a playlist for the party.",
        },
      },
      {
        t: { vi: "Ảnh cười là ảnh đúng", en: "Pick the laughing photo" },
        d: {
          vi: "Chọn tấm hai bạn đang cười hoặc đang chạy, màu áo sáng. Ảnh tạo dáng nghiêm sẽ lạc tông.",
          en: "Choose the one where you are laughing or running, in light clothes. Stiff poses feel out of place.",
        },
      },
    ],
  },
  {
    key: "chau-au",
    label: { vi: "Châu Âu", en: "European" },
    h1: { vi: "Thiệp cưới phong cách châu Âu", en: "European-style wedding invitations" },
    title: "{n} mẫu thiệp cưới châu Âu: phong bì niêm sáp, giấy cotton",
    description: "{n} mẫu thiệp cưới phong cách châu Âu online: phong bì niêm sáp, giấy cotton, ruy băng lụa, tông Paris và Tuscany. Khách bẻ dấu sáp để mở thư.",
    lead: {
      vi: "Phong bì giấy cotton, dấu sáp đỏ rượu, ruy băng lụa, nền vải lanh. Khách chạm để bẻ dấu sáp và rút tấm thiệp ra.",
      en: "Cotton-paper envelopes, burgundy wax seals, silk ribbon on linen. Guests tap to break the seal and draw out the card.",
    },
    notes: [
      {
        t: { vi: "Song ngữ cho khách nước ngoài", en: "Bilingual for overseas guests" },
        d: {
          vi: "Bật thiệp song ngữ để khách tự đổi giữa tiếng Việt và tiếng Anh, chỉ cần gửi một link cho tất cả.",
          en: "Turn on the bilingual option and guests switch between Vietnamese and English, all from one link.",
        },
      },
      {
        t: { vi: "Phối màu với tiệc", en: "Match the room" },
        d: {
          vi: "Hồng phấn và champagne cho tông Paris, đất nung và ô liu cho tông Tuscany. Lấy đúng hai màu đó cho khăn bàn và nến.",
          en: "Blush and champagne for Paris, terracotta and olive for Tuscany. Repeat the two colours in linens and candles.",
        },
      },
      {
        t: { vi: "Để dành cú chạm đầu tiên", en: "Save the first tap" },
        d: {
          vi: "Phần hay nhất là lúc bẻ dấu sáp, nên khi gửi link bạn chỉ cần nhắn một câu ngắn và để khách tự mở.",
          en: "Breaking the seal is the best part, so send the link with one short line and let guests open it themselves.",
        },
      },
    ],
  },
  {
    key: "nghe-viet",
    label: { vi: "Chất Việt", en: "Vietnamese crafts" },
    h1: { vi: "Thiệp cưới chất Việt: thêu lụa, khảm trai, tranh Đông Hồ", en: "Vietnamese craft wedding invitations" },
    title: "{n} mẫu thiệp cưới chất Việt: thêu lụa, khảm trai",
    description: "{n} mẫu thiệp cưới online lấy ý từ nghề thủ công Việt: thêu lụa, khảm trai, in mộc bản Đông Hồ. Hoa văn riêng cho từng cặp đôi.",
    lead: {
      vi: "Tên hai bạn được thêu lên lụa, vẽ và khắc theo cảm hứng nghề thủ công Việt. Không phải đỏ vàng quen thuộc, nhưng nhìn là biết đám cưới Việt.",
      en: "Your names stitched on silk and drawn in the spirit of Vietnamese crafts. Not the usual red and gold, yet clearly a Vietnamese wedding.",
    },
    notes: [
      {
        t: { vi: "Hợp với áo dài", en: "Pairs with áo dài" },
        d: {
          vi: "Chọn màu lụa gần với màu áo dài cô dâu: đỏ điều, ngà, chàm hoặc xanh ngọc.",
          en: "Pick a silk close to the bride's áo dài: crimson, ivory, indigo or jade.",
        },
      },
      {
        t: { vi: "Khác thiệp truyền thống ở đâu?", en: "How is it different from traditional?" },
        d: {
          vi: "Thiệp truyền thống dùng biểu tượng cưới như chữ Hỷ, đèn lồng. Nhóm này dùng chất liệu và đường nét thủ công, hợp cặp đôi thích nét Việt mà nhẹ hơn.",
          en: "Traditional cards rely on wedding symbols such as the double-happiness sign. These rely on craft textures and lines, for a lighter Vietnamese feel.",
        },
      },
      {
        t: { vi: "Tên dài vẫn vừa", en: "Long names fit" },
        d: {
          vi: "Cỡ chữ tự co theo độ dài tên. Muốn chữ lớn hơn, bạn dùng tên gọi thay cho họ tên đầy đủ.",
          en: "Lettering scales to the length of your names. For larger letters, use given names instead of full names.",
        },
      },
    ],
  },
  {
    key: "anh-cuoi",
    label: { vi: "Ảnh cưới", en: "Your photos" },
    h1: { vi: "Thiệp cưới bằng ảnh cưới của bạn", en: "Invitations led by your wedding photos" },
    title: "{n} mẫu thiệp cưới có ảnh cô dâu chú rể tràn màn hình",
    description: "{n} mẫu thiệp cưới online lấy ảnh cưới làm bìa: ảnh kín màn hình, chạm vào thì nét dần. Tải ảnh lên, điền thông tin và gửi link cho khách.",
    lead: {
      vi: "Không hoa văn, không phong bì: ảnh cưới của hai bạn chính là tấm thiệp. Khách chạm vào, ảnh rõ dần rồi mới tới lời mời.",
      en: "No ornament, no envelope: your photo is the invitation. Guests tap, the picture comes into focus, then the details appear.",
    },
    notes: [
      {
        t: { vi: "Dùng ảnh dọc", en: "Use a portrait photo" },
        d: {
          vi: "Màn hình điện thoại là khung dọc, nên ảnh dọc sẽ kín màn hình mà không bị cắt mất người.",
          en: "Phones are tall, so a portrait photo fills the screen without cropping anyone out.",
        },
      },
      {
        t: { vi: "Chừa chỗ cho chữ", en: "Leave room for text" },
        d: {
          vi: "Ảnh có khoảng trời, tường hoặc nền trơn ở trên hay dưới giúp tên hai bạn dễ đọc.",
          en: "Sky, a wall or a plain area above or below you keeps your names readable.",
        },
      },
      {
        t: { vi: "Tải ảnh gốc", en: "Upload the original" },
        d: {
          vi: "Lấy file từ studio thay vì ảnh lưu lại từ tin nhắn, vì ảnh gửi qua tin nhắn thường bị nén mờ.",
          en: "Use the studio's file rather than one saved from a chat, since messaging apps often compress photos.",
        },
      },
    ],
  },
];

export const stylePage = (key: string) => STYLE_PAGES.find((s) => s.key === key);
export const styleHref = (key: StyleKey) => `/templates/style/${key}`;

/** Mẫu thuộc một trang phong cách; `categoryOf` truyền vào để file này không kéo theo cả danh mục mẫu */
export const inStyle = (key: StyleKey, t: Template, categoryOf: (t: Template) => Category) => (key === "mien-phi" ? !t.premium : categoryOf(t) === key);
