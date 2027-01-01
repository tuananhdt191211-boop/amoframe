import type { L } from "@/components/T";
import type { Category } from "@/templates";

/**
 * Trang riêng của từng phong cách mẫu thiệp (/templates/style/{category}), để khách tìm "thiệp cưới truyền thống",
 * "thiệp cưới tối giản"… trên Google vào đúng nhóm mẫu. `title`: tiêu đề trang (h1 và Google); `intro`: mẫu nhóm này trông ra sao,
 * hợp với ai. Chỉ tả điều có thật trong các mẫu của nhóm; thêm Category mới thì thêm một mục ở đây.
 */
export const STYLE_PAGES: Record<Category, { title: L; intro: L }> = {
  "truyen-thong": {
    title: { vi: "Mẫu thiệp cưới truyền thống", en: "Traditional Vietnamese wedding invitations" },
    intro: {
      vi: "Đỏ son, vàng kim, chữ Hỷ, sen hồng và cửa sơn mài mở ra khi khách chạm vào. Hợp với lễ vu quy, lễ thành hôn có đủ hai họ; thiệp ghi tên cha mẹ hai bên và ngày âm lịch.",
      en: "Lacquer red, gold, the double-happiness character, lotus and lacquered doors that open at a tap. Right for family ceremonies, with both sets of parents and the lunar date on the card.",
    },
  },
  "nghe-viet": {
    title: { vi: "Mẫu thiệp cưới chất liệu Việt", en: "Wedding invitations from Vietnamese crafts" },
    intro: {
      vi: "Lụa thêu chỉ vàng, giấy dó, mành tre, cửa chớp. Mỗi mẫu lấy từ một chất liệu thủ công Việt Nam, dành cho cặp đôi muốn tấm thiệp đậm nét quê nhà mà vẫn nhẹ mắt.",
      en: "Silk embroidered with gold thread, dó paper, bamboo blinds and wooden shutters. Each design starts from a Vietnamese craft, for couples who want something rooted yet light.",
    },
  },
  "toi-gian": {
    title: { vi: "Mẫu thiệp cưới tối giản", en: "Minimalist wedding invitations" },
    intro: {
      vi: "Nền trắng hoặc đen tuyền, chữ lớn, nhiều khoảng trống, vài nhành lá. Tên hai bạn và ngày cưới hiện rõ ngay, dễ đọc với cả khách lớn tuổi.",
      en: "White or deep black, large type, plenty of space and a few sprigs. Your names and the date read at a glance, for older guests too.",
    },
  },
  "hoa-tuoi": {
    title: { vi: "Mẫu thiệp cưới hoa tươi", en: "Floral wedding invitations" },
    intro: {
      vi: "Hoa hồng, mẫu đơn, sen chụp từ hoa thật, ôm quanh ảnh cưới và nở ra khi mở thiệp. Có bảng màu từ hồng phấn, kem đến đỏ nhung để hợp với hoa cầm tay của cô dâu.",
      en: "Real photographed roses, peonies and lotus frame your photo and bloom as the invitation opens. Palettes run from blush and cream to velvet red, to match the bouquet.",
    },
  },
  "anh-cuoi": {
    title: { vi: "Mẫu thiệp cưới dùng ảnh của bạn", en: "Photo wedding invitations" },
    intro: {
      vi: "Ảnh cưới của hai bạn là màn mở đầu: ảnh mờ rồi nét dần, lật sang hoặc hé ra sau khe cửa. Chọn nhóm này khi đã có bộ ảnh ưng ý.",
      en: "Your own photo is the opening: it comes into focus, turns over or appears through a gap. Choose this group once you have pictures you love.",
    },
  },
  "chau-au": {
    title: { vi: "Mẫu thiệp cưới phong cách châu Âu", en: "European-style wedding invitations" },
    intro: {
      vi: "Phong bì giấy cotton niêm sáp, chữ dập nổi, giấy lụa buộc ruy băng. Khách bẻ dấu sáp để đọc lời mời, như nhận một lá thư thật.",
      en: "Cotton envelopes with wax seals, letterpress type and vellum tied with ribbon. Guests break the seal to read it, like a real letter.",
    },
  },
  "sang-trong": {
    title: { vi: "Mẫu thiệp cưới sang trọng", en: "Luxury wedding invitations" },
    intro: {
      vi: "Đen vàng, xanh ngọc lục bảo, rèm nhung và vải satin. Hợp với tiệc tối ở khách sạn, trung tâm tiệc cưới.",
      en: "Black and gold, emerald, velvet curtains and satin. Made for evening receptions at hotels and banquet halls.",
    },
  },
  "han-quoc": {
    title: { vi: "Mẫu thiệp cưới phong cách Hàn Quốc", en: "Korean-style wedding invitations" },
    intro: {
      vi: "Bố cục chia đôi, chữ thanh mảnh, tông be, đen trắng và xanh sương. Hợp với ảnh chụp studio kiểu Hàn.",
      en: "Split layouts, fine type, beige, black and white or misty blue. They pair well with Korean studio photos.",
    },
  },
  "co-dien": {
    title: { vi: "Mẫu thiệp cưới cổ điển", en: "Classic wedding invitations" },
    intro: {
      vi: "Rèm nhung, viền vàng, thư tay với tem và dấu bưu điện, trang sách lật. Dành cho hai bạn thích nét hoài niệm.",
      en: "Velvet curtains, gold borders, letters with stamps and postmarks, pages that turn. For couples who like a touch of nostalgia.",
    },
  },
  "lang-man": {
    title: { vi: "Mẫu thiệp cưới lãng mạn", en: "Romantic wedding invitations" },
    intro: {
      vi: "Màu nước, pastel, sao đêm, ảnh polaroid và những chùm sáng mềm. Nhẹ nhàng, hợp với đám cưới nhỏ và ảnh ngoại cảnh lúc hoàng hôn.",
      en: "Watercolour, pastels, night skies, polaroids and soft light. Gentle designs for small weddings and sunset photos.",
    },
  },
  "thien-nhien": {
    title: { vi: "Mẫu thiệp cưới thiên nhiên", en: "Nature wedding invitations" },
    intro: {
      vi: "Lá rừng, sóng biển, mùa thu, vườn hoa. Hợp với tiệc cưới ngoài trời, ở biển hoặc trong vườn.",
      en: "Forest leaves, sea waves, autumn and gardens. Made for outdoor, beach and garden weddings.",
    },
  },
  "hien-dai": {
    title: { vi: "Mẫu thiệp cưới hiện đại", en: "Modern wedding invitations" },
    intro: {
      vi: "Cuộn phim, bìa tạp chí, đèn neon, máy chiếu đếm ngược. Dành cho cặp đôi muốn tấm thiệp khác hẳn thiệp giấy.",
      en: "Film strips, magazine covers, neon signs and a projector countdown. For couples who want something unlike a paper card.",
    },
  },
  "vui-tuoi": {
    title: { vi: "Mẫu thiệp cưới vui tươi", en: "Playful wedding invitations" },
    intro: {
      vi: "Hướng dương, hoa đồng tiền, hộp quà bật nắp, pháo giấy. Màu sáng, hợp với tiệc ban ngày và nhóm bạn trẻ.",
      en: "Sunflowers, gerberas, gift boxes and confetti. Bright colours for daytime parties and a young crowd.",
    },
  },
};

export const styleHref = (c: Category) => `/templates/style/${c}`;
