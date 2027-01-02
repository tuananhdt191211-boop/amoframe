import type { MenuIconName } from "@/components/MenuIcon";
import type { BudgetCategory } from "./budget";

/**
 * Kế hoạch cưới (/dashboard/plan): danh sách việc cần làm theo từng giai đoạn chuẩn bị, của tài khoản (như sổ thu chi).
 * Dùng chung cho server action (làm sạch dữ liệu) và giao diện (tiến độ, hạn, gợi ý). Không truy cập DB.
 * Khóa giai đoạn, khóa người phụ trách và khóa việc gợi ý (`key`) được lưu trong DB: chỉ thêm, không đổi tên.
 */

type L = { vi: string; en: string };

/**
 * Giai đoạn theo thời gian trước / sau ngày cưới. `start`: số ngày so với ngày cưới mà giai đoạn bắt đầu
 * (âm = trước cưới), dùng để biết đôi bạn đang ở giai đoạn nào. Thứ tự khai báo là thứ tự hiển thị.
 */
export const PLAN_PHASES = {
  m12: { vi: "6–12 tháng trước cưới", en: "6–12 months before", sub: { vi: "Chốt ngày, ngân sách, nhà hàng, studio", en: "Date, budget, venue, photographer" }, start: -365, icon: "compass" },
  m6: { vi: "3–6 tháng trước", en: "3–6 months before", sub: { vi: "Ảnh cưới, trang phục, nhẫn, đặt dịch vụ", en: "Photos, outfits, rings, vendors" }, start: -180, icon: "camera" },
  m2: { vi: "1–2 tháng trước", en: "1–2 months before", sub: { vi: "Dạm ngõ, thiệp, khách mời, đăng ký kết hôn", en: "First visit, invitations, guests, marriage registration" }, start: -60, icon: "invite" },
  w4: { vi: "2–4 tuần trước", en: "2–4 weeks before", sub: { vi: "Ăn hỏi, gửi thiệp, chốt khách và thực đơn", en: "Engagement, send invites, final numbers" }, start: -28, icon: "clipboard" },
  w1: { vi: "Tuần cuối", en: "The final week", sub: { vi: "Xác nhận dịch vụ, chuẩn bị tiền và đồ", en: "Confirm vendors, money and bags" }, start: -7, icon: "checkCircle" },
  day: { vi: "Ngày cưới", en: "Wedding day", sub: { vi: "Lễ gia tiên, rước dâu, tiệc cưới", en: "Family ceremony, pickup, reception" }, start: 0, icon: "heart" },
  after: { vi: "Sau cưới", en: "After the wedding", sub: { vi: "Lại mặt, cảm ơn khách, trăng mật", en: "Thank guests, honeymoon, paperwork" }, start: 1, icon: "sparkle" },
} as const satisfies Record<string, L & { sub: L; start: number; icon: MenuIconName }>;
export type PlanPhase = keyof typeof PLAN_PHASES;
export const PHASE_KEYS = Object.keys(PLAN_PHASES) as PlanPhase[];
export const isPlanPhase = (v: unknown): v is PlanPhase => typeof v === "string" && Object.hasOwn(PLAN_PHASES, v);

/** Ai lo việc này */
export const PLAN_WHO = {
  both: { vi: "Hai bạn", en: "Both" },
  groom: { vi: "Chú rể", en: "Groom" },
  bride: { vi: "Cô dâu", en: "Bride" },
  family: { vi: "Gia đình", en: "Family" },
} as const satisfies Record<string, L>;
export type PlanWho = keyof typeof PLAN_WHO;
export const isPlanWho = (v: unknown): v is PlanWho => typeof v === "string" && Object.hasOwn(PLAN_WHO, v);

/**
 * Link tới chức năng của web giúp làm việc đó. `@w` = thiệp gần nhất của tài khoản (`/dashboard/{id}`);
 * chưa có thiệp thì link `@w…` dẫn tới trang tạo thiệp.
 */
export type PlanLink = { href: string } & L;

export type PlanSuggestion = {
  key: string;
  phase: PlanPhase;
  /** Hạn gợi ý: số ngày so với ngày cưới */
  offset: number;
  who: PlanWho;
  title: L;
  tip?: L;
  link?: PlanLink;
};

const BUDGET: PlanLink = { href: "/dashboard/budget", vi: "Mở sổ thu chi", en: "Open the budget" };
const GIFT_BOOK: PlanLink = { href: "/dashboard/budget?so=tien-mung", vi: "Mở sổ tiền mừng", en: "Open the gift book" };
const INVITE: PlanLink = { href: "@w", vi: "Mở thiệp cưới", en: "Open your invitation" };
const GUESTS: PlanLink = { href: "@w/guests", vi: "Danh sách khách", en: "Guest list" };

const s = (key: string, phase: PlanPhase, offset: number, who: PlanWho, vi: string, en: string, tip?: [string, string], link?: PlanLink): PlanSuggestion => ({
  key,
  phase,
  offset,
  who,
  title: { vi, en },
  ...(tip && { tip: { vi: tip[0], en: tip[1] } }),
  ...(link && { link }),
});

/** Danh sách việc gợi ý theo phong tục cưới Việt, theo thứ tự thường làm. Khóa đã lưu trong DB: không đổi tên. */
export const PLAN_SUGGESTIONS: readonly PlanSuggestion[] = [
  // 6–12 tháng
  s("pick-date", "m12", -300, "family", "Xem ngày cưới, chốt ngày tổ chức", "Choose the wedding date", ["Xem ngày hợp tuổi cùng người lớn hai nhà, giữ 1–2 ngày dự phòng trước khi đặt nhà hàng.", "Pick a date with both families and keep one or two backups before booking a venue."]),
  s("budget", "m12", -290, "both", "Bàn ngân sách và chia phần nhà trai, nhà gái", "Agree on the budget and who pays what", ["Thống nhất tổng tiền, phần mỗi bên lo và tiền đang có; ghi vào sổ thu chi để theo dõi.", "Agree on the total, each side's share and the money you have; track it in the budget."], BUDGET),
  s("guest-draft", "m12", -280, "both", "Lên danh sách khách sơ bộ", "Draft the guest list", ["Ước lượng số bàn trước khi đặt nhà hàng: một bàn thường 10 khách, nên dư 5–10%.", "Estimate tables before booking: usually 10 guests per table, keep 5–10% spare."], GUESTS),
  s("style", "m12", -270, "both", "Chọn phong cách và màu chủ đạo", "Choose a style and colour theme", ["Một màu chủ đạo giúp trang trí, thiệp, váy và ảnh nhìn đồng bộ.", "One main colour keeps decor, invitations, outfits and photos consistent."]),
  s("venue", "m12", -240, "both", "Tham khảo và đặt cọc nhà hàng tiệc cưới", "Visit and book the reception venue", ["Ngày đẹp cuối năm kín lịch rất sớm. Hỏi rõ giá mỗi bàn, phí phát sinh, số bàn dự phòng và chính sách hoàn cọc.", "Popular dates book out early. Ask about price per table, extra fees, spare tables and the deposit policy."], BUDGET),
  s("studio", "m12", -210, "both", "Chọn studio chụp ảnh cưới", "Choose a wedding photographer", ["Xem album thật của studio, hỏi số ảnh được chỉnh, số bộ trang phục và địa điểm chụp.", "Look at full real albums and ask how many edited photos, outfits and locations are included."], { href: "/vendors", vi: "Tìm studio", en: "Find a studio" }),
  s("health", "m12", -200, "both", "Khám sức khỏe tiền hôn nhân", "Pre-marital health check", ["Nên khám trước cưới 3–6 tháng để kịp tiêm phòng nếu cần.", "Go 3–6 months ahead so there is time for any vaccines."]),
  // 3–6 tháng
  s("prewedding", "m6", -150, "both", "Chụp ảnh cưới", "Pre-wedding photo shoot", ["Chụp xong trước cưới 2–3 tháng để kịp nhận ảnh, in ảnh và đưa ảnh vào thiệp.", "Finish 2–3 months ahead so the photos are ready for prints and invitations."]),
  s("dress", "m6", -140, "bride", "Chọn váy cưới, áo dài cô dâu", "Choose the wedding dress and áo dài", ["Thử ít nhất 2–3 tiệm; may đo cần 1–2 tháng.", "Try at least 2–3 shops; tailoring takes 1–2 months."], { href: "/vendors?muc=vay-cuoi", vi: "Tìm tiệm váy", en: "Find bridal shops" }),
  s("suit", "m6", -130, "groom", "May hoặc thuê vest chú rể", "Get the groom's suit", ["Chọn màu hợp với váy cô dâu; may đo cần khoảng 3–4 tuần.", "Match the bride's dress; tailoring takes about 3–4 weeks."], { href: "/vendors?muc=vest", vi: "Tìm tiệm vest", en: "Find suit shops" }),
  s("rings", "m6", -120, "both", "Chọn và đặt nhẫn cưới", "Choose the wedding rings", ["Khắc tên hoặc đặt riêng cần 2–4 tuần; đo tay vào buổi chiều cho chuẩn.", "Engraving or custom rings take 2–4 weeks; measure fingers in the afternoon."]),
  s("makeup", "m6", -120, "bride", "Đặt thợ trang điểm, làm tóc", "Book make-up and hair", ["Hẹn một buổi trang điểm thử, chốt giờ bắt đầu vào ngày ăn hỏi và ngày cưới.", "Book a trial and fix start times for the engagement and wedding days."]),
  s("film", "m6", -110, "both", "Đặt quay phim, chụp phóng sự ngày cưới", "Book the wedding day film and photos", ["Hỏi rõ thời gian có mặt, số người, thời hạn giao ảnh và phim.", "Ask about hours, crew size and delivery time."], { href: "/vendors?kieu=phong-su", vi: "Tìm thợ phóng sự", en: "Find reportage" }),
  s("mc", "m6", -100, "both", "Đặt MC, ban nhạc, âm thanh ánh sáng", "Book the MC, band and sound", ["Nghe thử giọng MC và danh sách bài hát; hỏi nhà hàng đã có sẵn âm thanh chưa.", "Hear the MC and the song list; ask whether the venue already provides sound."], { href: "@w/music", vi: "Gợi ý nhạc", en: "Song ideas" }),
  s("decor", "m6", -100, "both", "Chọn trang trí, hoa cưới, cổng hoa", "Choose decor, flowers and the arch", ["Gửi bảng màu đã chọn cho bên trang trí; hoa cầm tay cô dâu đặt riêng.", "Share your colour theme with the decorator; order the bouquet separately."]),
  s("car", "m6", -95, "groom", "Đặt xe hoa và xe đưa đón họ hàng", "Book the wedding car and guest transport", ["Tính số xe theo số người đi rước dâu, hỏi giá theo giờ và phí chờ.", "Count cars by the pickup party and ask about hourly and waiting fees."]),
  s("honeymoon", "m6", -90, "both", "Lên kế hoạch trăng mật, đặt vé sớm", "Plan the honeymoon and book early", ["Đặt vé, phòng sớm 2–3 tháng thường rẻ hơn; kiểm tra hạn hộ chiếu nếu đi nước ngoài.", "Booking 2–3 months ahead is usually cheaper; check passport validity."]),
  // 1–2 tháng
  s("dam-ngo", "m2", -60, "family", "Lễ dạm ngõ (chạm ngõ)", "First family visit (dạm ngõ)", ["Nhà trai sang nhà gái xin phép, bàn ngày ăn hỏi và ngày cưới. Lễ vật đơn giản: trầu cau, chè, rượu, bánh.", "The groom's family visits to ask permission and set the dates. Simple gifts: betel, tea, wine, cakes."]),
  s("invite-online", "m2", -50, "both", "Làm thiệp cưới online", "Make the online invitation", ["Chọn mẫu, thêm ảnh cưới, bản đồ, nút xác nhận tham dự và hộp mừng cưới. Gửi được qua Zalo, Facebook.", "Pick a template, add photos, a map, RSVP and a gift box. Share it on Zalo or Facebook."], INVITE),
  s("invite-print", "m2", -45, "both", "Đặt in thiệp giấy cho người lớn tuổi", "Order printed cards for older guests", ["Chỉ cần in cho người lớn và khách cần mời trang trọng; thêm mã QR dẫn tới thiệp online.", "Print only for elders and formal guests; add a QR code to the online invitation."], { href: "/vendors", vi: "Xem dịch vụ cưới", en: "See vendors" }),
  s("guest-final", "m2", -40, "both", "Chốt danh sách khách, chia nhà trai, nhà gái", "Finalise guests by side", ["Mỗi khách một link thiệp riêng để biết ai đã mở và ai xác nhận.", "Give each guest a personal link to see who opened and who replied."], GUESTS),
  s("register", "m2", -40, "both", "Đăng ký kết hôn", "Register the marriage", ["Mang CCCD của hai bạn tới UBND xã / phường; nếu khác nơi cư trú có thể cần giấy xác nhận tình trạng hôn nhân.", "Bring both ID cards to the ward office; a marital status certificate may be needed."]),
  s("trays", "m2", -35, "family", "Đặt tráp ăn hỏi, chốt số tráp với nhà gái", "Order the engagement trays", ["Số tráp thường là số lẻ (5, 7, 9), hỏi nhà gái trước; chốt đội bê tráp hai bên.", "Trays usually come in odd numbers (5, 7, 9): ask the bride's family; pick the tray bearers."]),
  s("favors", "m2", -30, "both", "Chọn quà cảm ơn khách", "Choose guest favours", ["Quà nhỏ, dùng được; đặt sớm nếu in tên hai bạn.", "Small, useful gifts; order early if personalised."]),
  s("stay", "m2", -30, "family", "Đặt phòng nghỉ cho họ hàng ở xa", "Book rooms for out-of-town family", ["Chọn chỗ gần nhà hoặc nhà hàng, gửi địa chỉ và giờ đón trước.", "Stay close to home or the venue; send the address and pickup times."]),
  s("tent", "m2", -30, "family", "Thuê rạp, bàn ghế nếu làm tiệc tại nhà", "Rent a tent and tables for a home party", ["Hỏi xin phép tổ dân phố nếu dựng rạp ra đường.", "Ask the neighbourhood office if the tent takes up the street."]),
  // 2–4 tuần
  s("send-invite", "w4", -21, "both", "Gửi thiệp mời", "Send the invitations", ["Gửi trước 2–3 tuần; khách quan trọng nên mời trực tiếp hoặc gọi điện.", "Send 2–3 weeks ahead; invite important guests in person or by phone."], INVITE),
  s("an-hoi", "w4", -20, "family", "Lễ ăn hỏi", "Engagement ceremony (ăn hỏi)", ["Chuẩn bị đội bê tráp, phong bì lại quả, người phát biểu đại diện hai họ.", "Prepare the tray bearers, return envelopes and a speaker for each family."]),
  s("rsvp", "w4", -14, "both", "Theo dõi khách xác nhận, nhắc người chưa trả lời", "Track RSVPs and remind the rest", ["Xem ai đã mở thiệp mà chưa trả lời để nhắn nhắc khéo.", "See who opened but did not reply, then send a gentle reminder."], GUESTS),
  s("menu", "w4", -14, "both", "Chốt thực đơn và số bàn với nhà hàng", "Confirm the menu and table count", ["Ăn thử nếu nhà hàng cho; báo số bàn dự phòng.", "Taste the menu if offered; confirm spare tables."]),
  s("seating", "w4", -10, "both", "Xếp chỗ ngồi, bàn người lớn hai họ", "Plan the seating", ["Xếp theo nhóm (họ hàng, bạn bè, đồng nghiệp); bàn người lớn gần sân khấu.", "Group by family, friends and colleagues; elders near the stage."]),
  s("roles", "w4", -10, "family", "Phân công người đón khách, nhận phong bì, dẫn đoàn", "Assign helpers: greeting, gift box, pickup", ["Mỗi việc một người chịu trách nhiệm, gửi số điện thoại cho nhau.", "One person per job, and share phone numbers."]),
  s("fitting", "w4", -10, "both", "Thử váy, vest lần cuối", "Final dress and suit fitting", ["Mang theo giày cưới để chỉnh độ dài cho đúng.", "Bring the wedding shoes to get the length right."]),
  s("script", "w4", -10, "both", "Lên kịch bản lễ và tiệc với MC", "Write the ceremony script with the MC", ["Chốt thứ tự: đón khách, làm lễ, phát biểu, cắt bánh, rót rượu, chụp ảnh.", "Fix the order: welcome, ceremony, speeches, cake, toast, photos."]),
  s("slideshow", "w4", -10, "both", "Chuẩn bị slideshow ảnh chiếu ở tiệc", "Prepare the reception slideshow", ["Ảnh trong album thiệp chiếu thẳng lên màn hình nhà hàng bằng một link.", "Photos from the invitation album play on the venue screen from one link."], { href: "@w/slideshow", vi: "Mở slideshow", en: "Open the slideshow" }),
  s("altar", "w4", -7, "family", "Chuẩn bị lễ vật gia tiên, trầu cau, phong bì", "Prepare the altar offerings and envelopes", ["Hỏi người lớn về lễ vật theo phong tục từng vùng.", "Ask the elders about local customs."]),
  // Tuần cuối
  s("confirm", "w1", -5, "both", "Gọi xác nhận lại mọi dịch vụ (giờ, địa chỉ, người liên lạc)", "Reconfirm every vendor (time, address, contact)", ["Gửi một tin nhắn chung có giờ giấc và số điện thoại người phụ trách ngày cưới.", "Send one message with the timeline and the day-of contact."]),
  s("cash", "w1", -4, "both", "Chuẩn bị tiền thanh toán, tiền lẻ, phong bì", "Prepare payments, small notes and envelopes", ["Xem sổ thu chi để biết còn phải trả ai bao nhiêu.", "Check the budget to see who you still owe."], BUDGET),
  s("bridal-room", "w1", -3, "groom", "Trang trí phòng tân hôn", "Decorate the newlyweds' room"),
  s("bag", "w1", -2, "both", "Soạn đồ ngày cưới: nhẫn, giấy tờ, giày, đồ dự phòng", "Pack for the day: rings, papers, shoes, spares", ["Thêm kim chỉ, băng dán, thuốc, sạc dự phòng, ô.", "Add a sewing kit, plasters, medicine, a power bank and an umbrella."]),
  s("rest", "w1", -2, "both", "Ngủ đủ, chăm da, giữ sức khỏe", "Sleep well and rest", ["Không thử mỹ phẩm hay kiểu tóc mới trong tuần cuối.", "No new skincare or hairstyles in the last week."]),
  // Ngày cưới
  s("gia-tien", "day", 0, "family", "Lễ gia tiên, rước dâu", "Family altar ceremony and bride pickup", ["Đi đúng giờ đã xem; người dẫn đoàn giữ lịch trình.", "Keep to the chosen time; the party leader keeps the schedule."]),
  s("reception", "day", 0, "both", "Tiệc cưới: đón khách, chụp ảnh cùng khách", "Reception: greet guests and take photos"),
  s("gifts", "day", 0, "family", "Nhận và ghi lại phong bì mừng cưới", "Collect and record gift envelopes", ["Ghi tên người mừng ngay trong ngày, tối về nhập vào sổ tiền mừng.", "Note names on the day, then enter them in the gift book."], GIFT_BOOK),
  s("settle", "day", 0, "both", "Thanh toán các dịch vụ còn lại cuối tiệc", "Settle the remaining vendor payments", undefined, BUDGET),
  // Sau cưới
  s("lai-mat", "after", 2, "family", "Lễ lại mặt", "Post-wedding family visit (lại mặt)"),
  s("thank", "after", 3, "both", "Nhắn cảm ơn khách đã đến dự", "Thank your guests", ["Gửi kèm vài tấm ảnh đẹp trong ngày cưới.", "Include a few favourite photos from the day."]),
  s("gift-review", "after", 5, "both", "Tổng kết tiền mừng, ghi nhớ để đi lại", "Review gifts to return the favour later", undefined, GIFT_BOOK),
  s("honeymoon-go", "after", 7, "both", "Đi trăng mật", "Go on honeymoon"),
  s("photos", "after", 30, "both", "Nhận ảnh, phim cưới và lưu trữ", "Collect and back up photos and films", ["Lưu ít nhất hai nơi (máy tính và đám mây).", "Keep at least two copies (computer and cloud)."]),
  s("papers", "after", 30, "both", "Cập nhật giấy tờ cư trú sau kết hôn", "Update residence paperwork", undefined),
];

export const SUGGESTION_BY_KEY = new Map(PLAN_SUGGESTIONS.map((x) => [x.key, x]));

/**
 * Việc gợi ý có tốn tiền → hạng mục chi trong sổ thu chi (BUDGET_CATEGORIES). Kế hoạch hiện đã trả / còn phải trả của
 * hạng mục đó ngay cạnh việc, sổ thu chi hiện việc kế hoạch tương ứng trên đầu hạng mục.
 */
export const TASK_BUDGET: Partial<Record<string, BudgetCategory>> = {
  venue: "venue",
  studio: "photo",
  prewedding: "photo",
  dress: "attire",
  suit: "attire",
  rings: "rings",
  makeup: "makeup",
  film: "video",
  mc: "music",
  decor: "decor",
  car: "car",
  honeymoon: "honeymoon",
  "invite-print": "invite",
  favors: "invite",
  trays: "betrothal",
  tent: "tent",
};
export const budgetCategoryOf = (key: string | null) => (key ? (TASK_BUDGET[key] ?? null) : null);

/** Tiền của một hạng mục chi, gửi từ server cho Kế hoạch */
export type CategoryMoney = { count: number; expense: number; paid: number; remaining: number };

export const MAX_TASKS = 300;
export const TITLE_MAX = 160;
export const NOTE_MAX = 1000;

export type PlanTaskData = {
  id: string;
  phase: PlanPhase;
  title: string;
  done: boolean;
  dueOn: string | null;
  /** Hạn do người dùng tự đặt: đổi ngày cưới không dời hạn này */
  customDue: boolean;
  who: PlanWho;
  note: string | null;
  key: string | null;
  sortOrder: number;
};

export function toPlanTask(r: { id: string; phase: string; title: string; done: boolean; dueOn: string | null; customDue: boolean; who: string; note: string | null; key: string | null; sortOrder: number }): PlanTaskData {
  return {
    id: r.id,
    phase: isPlanPhase(r.phase) ? r.phase : "m2",
    title: r.title,
    done: r.done,
    dueOn: r.dueOn,
    customDue: r.customDue,
    who: isPlanWho(r.who) ? r.who : "both",
    note: r.note,
    key: r.key,
    sortOrder: r.sortOrder,
  };
}

// --- Ngày (chuỗi "YYYY-MM-DD", giờ Việt Nam) ---

const DAY = 86_400_000;
export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
export const todayVN = (now = new Date()) => new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/**
 * Hạn gợi ý của một việc: ngày cưới + offset. Lập kế hoạch muộn (hạn gợi ý đã qua) thì không dồn hết về hôm nay
 * mà rải các việc đó theo đúng thứ tự trong vài ngày tới: tối đa 14 ngày và không quá 1/3 thời gian còn lại.
 */
export function suggestedDue(weddingOn: string | null, offset: number, today: string): string | null {
  if (!weddingOn) return null;
  const d = addDays(weddingOn, offset);
  if (d >= today || offset >= 0) return d;
  const left = daysBetween(today, weddingOn);
  if (left <= 0) return today;
  const first = -365;
  const span = Math.min(14, Math.floor(left / 3));
  const frac = Math.min(1, Math.max(0, (offset - first) / (-left - first || 1)));
  return addDays(today, Math.round(frac * span));
}

/** Giai đoạn hiện tại theo số ngày tới đám cưới */
export function currentPhase(weddingOn: string | null, today: string): PlanPhase | null {
  if (!weddingOn) return null;
  const rel = daysBetween(weddingOn, today); // âm = trước cưới
  let cur: PlanPhase = "m12";
  for (const k of PHASE_KEYS) if (PLAN_PHASES[k].start <= rel) cur = k;
  return cur;
}

export const isTaskOverdue = (t: Pick<PlanTaskData, "done" | "dueOn">, today: string) => !t.done && !!t.dueOn && t.dueOn < today;
/** Đến hạn trong `days` ngày tới (chưa quá hạn) */
export const isTaskDueSoon = (t: Pick<PlanTaskData, "done" | "dueOn">, today: string, days = 7) => !t.done && !!t.dueOn && t.dueOn >= today && t.dueOn <= addDays(today, days);

export function planStats(tasks: readonly PlanTaskData[], today: string) {
  const done = tasks.filter((t) => t.done).length;
  return {
    total: tasks.length,
    done,
    pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    overdue: tasks.filter((t) => isTaskOverdue(t, today)).length,
    soon: tasks.filter((t) => isTaskDueSoon(t, today)).length,
  };
}

/** Việc nên làm ngay: quá hạn trước, rồi sắp đến hạn, theo hạn */
export function nextUp(tasks: readonly PlanTaskData[], today: string, days = 14) {
  return tasks
    .filter((t) => isTaskOverdue(t, today) || isTaskDueSoon(t, today, days))
    .sort((a, b) => (a.dueOn ?? "").localeCompare(b.dueOn ?? "") || a.sortOrder - b.sortOrder);
}

/** Link gợi ý đã thay `@w` bằng thiệp gần nhất (chưa có thiệp thì tới trang tạo thiệp) */
export function resolveLink(href: string, weddingId: string | null) {
  if (!href.startsWith("@w")) return href;
  return weddingId ? `/dashboard/${weddingId}${href.slice(2)}` : "/dashboard/new";
}
