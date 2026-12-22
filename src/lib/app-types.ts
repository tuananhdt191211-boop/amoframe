/**
 * Dữ liệu API của app điện thoại (src/app/api/app) trả về. File chỉ có kiểu, không import gì của server:
 * app trong mobile/ dùng chung bằng `import type`, nên đổi ở đây là cả hai bên báo lỗi kiểu nếu lệch nhau.
 * Ngày là "YYYY-MM-DD", giờ là "HH:MM", đều theo giờ Việt Nam: app chỉ việc hiện, không đổi múi giờ.
 */

export type AppProfile = {
  id: string;
  username: string;
  displayName: string;
  role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT";
  isPublic: boolean;
  hasAvatar: boolean;
  publicUrl: string;
  storage: { used: number; limit: number };
};
/** `token` chỉ có với app iOS / Android; bản web dùng cookie phiên httpOnly nên không bao giờ nhận khóa */
export type AppMe = { token?: string; name: string; email: string; studio: AppProfile | null };

export type AppBooking = {
  id: string;
  status: "REQUEST" | "CONFIRMED" | "DONE" | "CANCELLED";
  isBlock: boolean;
  title: string;
  service: string | null;
  clientId: string | null;
  clientName: string | null;
  clientPhone: string | null;
  clientNote: string | null;
  location: string | null;
  note: string | null;
  day: string;
  endDay: string;
  start: string;
  end: string;
  allDay: boolean;
  priceVnd: number | null;
  depositVnd: number | null;
  depositPaid: boolean;
  contractId: string | null;
  /** Ảnh bìa album của khách này (nếu có) để thẻ lịch có hình */
  coverId: string | null;
};

export type AppVisibility = "PUBLIC" | "PASSCODE" | "PRIVATE";
export type AppAlbum = {
  id: string;
  title: string;
  visibility: AppVisibility;
  link: string;
  day: string;
  count: number;
  viewCount: number;
  coverIds: string[];
  allowProofing: boolean;
  /** Số khách đã bấm "Gửi lựa chọn" */
  submitted: number;
};
export type AppPhoto = { id: string; width: number; height: number; fileName: string | null; hidden: boolean; flags: string[] };
export type AppPickGuest = {
  visitorId: string;
  name: string | null;
  submitted: boolean;
  picks: { photoId: string; fileName: string | null; note: string | null; tags: string[] }[];
  /** Chuỗi dán vào ô lọc của Lightroom */
  lightroom: string;
};
export type AppAlbumDetail = AppAlbum & {
  pickLimit: number | null;
  allowDownload: boolean;
  photos: AppPhoto[];
  guests: AppPickGuest[];
  /** Nhóm ảnh giống nhau (từ số đo của bộ lọc trên web) */
  groups: { ids: string[]; keep: string }[];
};

export type AppDebt = { id: string; source: "payment" | "booking" | "print"; amount: number; label: string; due: string | null; clientName: string; contractId: string | null; bookingId: string | null; /** Đơn in ảnh: app chưa có màn riêng, mở trang web */ printId: string | null };
export type AppContract = {
  id: string;
  number: string;
  title: string;
  status: "DRAFT" | "SENT" | "SIGNED" | "CANCELLED";
  clientId: string | null;
  clientName: string;
  totalVnd: number;
  paidVnd: number;
  viewed: boolean;
};
export type AppContractDetail = AppContract & {
  link: string;
  clientPhone: string | null;
  workDate: string | null;
  location: string | null;
  signedName: string | null;
  signedDay: string | null;
  signature: string | null;
  items: { name: string; details?: string; qty: number; priceVnd: number }[];
  discountVnd: number;
  payments: { id: string; label: string; amountVnd: number; due: string | null; paidDay: string | null }[];
};

export type AppClient = { id: string; name: string; phone: string | null; bookings: number; contracts: number; owed: number; coverId: string | null; nextDay: string | null };
export type AppClientDetail = Omit<AppClient, "bookings" | "contracts"> & {
  email: string | null;
  address: string | null;
  source: { vi: string; en: string } | null;
  note: string | null;
  paid: number;
  bookings: AppBooking[];
  contracts: AppContract[];
  albums: AppAlbum[];
};

export type AppMonth = { month: string; in: number; out: number };
export type AppMoneyEntry = { id: string; kind: "in" | "out"; amount: number; day: string; label: string; category: { vi: string; en: string } | null; clientName: string | null; canDelete: boolean };
export type AppFinance = { month: string; months: AppMonth[]; entries: AppMoneyEntry[]; debts: AppDebt[]; categories: Record<"in" | "out", { key: string; vi: string; en: string }[]> };

export type AppOverview = {
  today: string;
  todayBookings: AppBooking[];
  next: AppBooking | null;
  requests: AppBooking[];
  /** Khách đã gửi lựa chọn trong 30 ngày qua */
  picks: { albumId: string; title: string; guest: string; count: number; coverId: string | null }[];
  unsigned: AppContract[];
  overdue: AppDebt[];
  money: AppMonth & { overdue: number; upcoming: number };
};

export type AppPush = { publicKey: string; types: { key: string; on: boolean; vi: string; en: string; hintVi: string; hintEn: string }[] };

/** Lỗi: `error` là câu để hiện; `conflict` = trùng lịch, gửi lại kèm force nếu vẫn muốn lưu */
export type AppError = { error: string; fields?: Record<string, string>; conflict?: boolean };
