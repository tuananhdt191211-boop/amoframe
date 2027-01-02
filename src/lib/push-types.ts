/** Các loại thông báo đẩy; người dùng tắt từng loại ở /dashboard/account#thong-bao (User.pushOff) */
export const PUSH_TYPES = [
  { key: "rsvp", icon: "checkCircle", label: "Khách xác nhận tham dự", hint: "Khách trả lời trên thiệp của bạn; email tóm tắt buổi tối và nhắc chốt số khách 7 ngày, 1 ngày trước lễ cưới", en: "RSVPs", hintEn: "A guest replies on your invitation; an evening email summary and a head count 7 days and 1 day before the wedding" },
  { key: "wish", icon: "quote", label: "Lời chúc mới", hint: "Khách gửi lời chúc vào sổ lưu bút trên thiệp (gộp tối đa 1 lần mỗi giờ)", en: "New wishes", hintEn: "A guest leaves a wish in your invitation's guestbook (grouped, at most once an hour)" },
  { key: "plan", icon: "crown", label: "Hạn dùng thiệp, gói Studio", hint: "Nhắc trước khi hết 7 ngày dùng thử, hết thời gian hiển thị của thiệp hoặc hết hạn gói dung lượng Studio", en: "Invitation and Studio plan expiry", hintEn: "A reminder before the 7-day trial, your invitation's display period or your Studio storage plan ends" },
  { key: "booking", icon: "calendar", label: "Lịch chụp / lịch vẽ", hint: "Khách gửi yêu cầu đặt lịch, nhắc lịch ngày mai và sáng hôm nay", en: "Bookings", hintEn: "A client requests a booking; reminders the evening before and the same morning" },
  { key: "albumView", icon: "eye", label: "Khách mở album", hint: "Lần đầu tiên khách mở album bạn gửi (thống kê xem, tải ảnh ở trang quản lý album)", en: "Album opened", hintEn: "The first time a client opens an album you sent (views and downloads are on the album page)" },
  { key: "albumExpiry", icon: "clock", label: "Hạn bàn giao album", hint: "Album bạn gửi khách còn 3 ngày nữa hết hạn và khi đã khóa (gia hạn ở trang quản lý album)", en: "Album delivery deadline", hintEn: "An album you sent expires in 3 days, and when it locks (extend it on the album page)" },
  { key: "proof", icon: "checkCircle", label: "Khách chốt ảnh", hint: "Khách gửi danh sách ảnh đã chọn trong album", en: "Photo picks", hintEn: "A client sends the photos they picked in an album" },
  { key: "film", icon: "video", label: "Góp ý phim", hint: "Khách gửi góp ý hoặc duyệt bản dựng bạn gửi", en: "Film review", hintEn: "A client sends notes on a cut, or approves it" },
  { key: "review", icon: "star", label: "Đánh giá từ khách", hint: "Khách gửi đánh giá qua link mời bạn gửi", en: "Client reviews", hintEn: "A client leaves a review through the invite link you sent" },
  { key: "print", icon: "printer", label: "Đơn in ảnh", hint: "Khách đặt in ảnh, khung, album trong album bạn gửi", en: "Print orders", hintEn: "A client orders prints, frames or photo books from an album you sent" },
  { key: "contract", icon: "contract", label: "Hợp đồng", hint: "Khách mở xem và ký hợp đồng bạn gửi", en: "Contracts", hintEn: "A client opens and signs a contract you sent" },
  { key: "follow", icon: "user", label: "Người theo dõi mới", hint: "Có người bấm theo dõi Studio của bạn", en: "New followers", hintEn: "Someone follows your Studio" },
  { key: "like", icon: "heart", label: "Lượt thích", hint: "Ảnh, bài Cộng đồng, bài blog của bạn được thích (gộp tối đa 1 lần mỗi giờ cho mỗi bài)", en: "Likes", hintEn: "Your photos, Community posts or blog posts get likes (grouped, at most once an hour per post)" },
  { key: "comment", icon: "comment", label: "Bình luận", hint: "Bình luận mới dưới ảnh, bài của bạn hoặc trả lời bình luận của bạn", en: "Comments", hintEn: "New comments on your photos or posts, or replies to your comments" },
  { key: "newWork", icon: "image", label: "Tác phẩm mới", hint: "Studio bạn theo dõi đăng ảnh hoặc bài tác phẩm mới", en: "New work", hintEn: "A Studio you follow posts new photos or work" },
] as const;

export type PushType = (typeof PUSH_TYPES)[number]["key"];
export const isPushType = (v: unknown): v is PushType => PUSH_TYPES.some((t) => t.key === v);
