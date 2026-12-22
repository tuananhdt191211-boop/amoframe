/**
 * Dữ liệu API của app điện thoại (src/app/api/app) trả về. File chỉ có kiểu, không import gì của server:
 * app trong mobile/ dùng chung bằng `import type`, nên đổi ở đây là cả hai bên báo lỗi kiểu nếu lệch nhau.
 * Ngày là "YYYY-MM-DD", giờ là "HH:MM", đều theo giờ Việt Nam: app chỉ việc hiện, không đổi múi giờ.
 */

import type { ContractInitial, PackageOption } from "./contracts";

export type AppProfile = {
  id: string;
  username: string;
  displayName: string;
  role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT";
  isPublic: boolean;
  /** Đuôi khóa file ảnh đại diện, đổi ảnh là đổi; null = chưa có ảnh */
  avatarVersion: string | null;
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
  watermarkPreview: boolean;
  allowPrints: boolean;
  unlockPriceVnd: number | null;
  photos: AppPhoto[];
  guests: AppPickGuest[];
  /** Nhóm ảnh giống nhau (từ số đo của bộ lọc trên web) */
  groups: { ids: string[]; keep: string }[];
};

export type AppDebt = { id: string; source: "payment" | "booking" | "print"; amount: number; label: string; due: string | null; clientName: string; contractId: string | null; bookingId: string | null; printId: string | null };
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
  /** Khóa trong CLIENT_SOURCES, để điền lại form sửa */
  sourceKey: string | null;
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
  /** Đơn in khách vừa đặt, chưa xác nhận */
  prints: { id: string; customerName: string; totalVnd: number }[];
  unsigned: AppContract[];
  overdue: AppDebt[];
  money: AppMonth & { overdue: number; upcoming: number };
};

export type AppPush = { publicKey: string; types: { key: string; on: boolean; vi: string; en: string; hintVi: string; hintEn: string }[] };

/** Form hợp đồng; `existingId` = lịch này đã có hợp đồng, mở hợp đồng đó thay vì tạo thêm */
export type AppContractForm = { existingId: string } | { existingId?: undefined; number: string | null; cancelled: boolean; hasBank: boolean; initial: ContractInitial; packages: PackageOption[] };
export type AppPackage = { id: string; name: string; priceVnd: number; details: string | null; showPublic: boolean };
export type AppContractSettings = { bankBin: string; bankAccountNo: string; bankAccountName: string; contractPhone: string; contractAddress: string; contractTerms: string; defaultTerms: string };

type Option = { value: string; vi: string; en: string };
export type AppProfileForm = {
  isNew: boolean;
  /** Quản trị viên đang ẩn trang: chủ hồ sơ không tự công khai lại được */
  adminHidden: boolean;
  images: { avatar: string | null; cover: string | null; watermark: string | null };
  values: { username: string; displayName: string; role: AppProfile["role"]; bio: string; contactZalo: string; location: string; websiteUrl: string; instagramUrl: string; facebookUrl: string; tiktokUrl: string; specialties: string[]; isPublic: boolean };
  specialties: Record<"PHOTOGRAPHER" | "ARTIST", Option[]>;
};

type Label = { vi: string; en: string };
export type AppPrintOrder = { id: string; code: string; customerName: string; day: string; status: string; statusLabel: Label; totalVnd: number; paid: boolean; photos: number; albumTitle: string | null; coverId: string | null };
export type AppPrintProduct = { id: string; kind: "print" | "frame" | "album"; name: string; size: string; priceVnd: number; minPhotos: number; maxPhotos: number; note: string; active: boolean };
export type AppPrints = { orders: AppPrintOrder[]; products: AppPrintProduct[]; kinds: (Label & { key: AppPrintProduct["kind"] })[]; settings: { shipVnd: number | null; pickup: boolean; note: string }; /** Số album đang bật cho khách đặt in */ printAlbums: number };
export type AppPrintDetail = AppPrintOrder & {
  phone: string;
  address: string | null;
  ship: boolean;
  shipVnd: number;
  note: string | null;
  paidDay: string | null;
  clientId: string | null;
  albumId: string | null;
  /** `photoId` null = ảnh đã xóa khỏi album */
  items: { id: string; name: string; qty: number; amountVnd: number; photos: { photoId: string | null; fileName: string }[] }[];
  /** Bước kế tiếp trong luồng, null khi đã giao hoặc đã hủy */
  next: (Label & { status: string }) | null;
  flow: (Label & { status: string; reached: boolean })[];
  /** Danh sách gửi lab in, và chuỗi lọc Lightroom */
  lab: string;
  lightroom: string;
  message: string;
  link: string | null;
};

export type AppReview = { id: string; clientName: string; albumTitle: string | null; day: string; link: string; /** null = lời mời chưa trả lời */ rating: number | null; body: string | null; hidden: boolean; reply: string | null };
export type AppReviews = { average: number; count: number; invites: AppReview[]; reviews: AppReview[]; albums: { id: string; title: string }[] };

/** Lỗi: `error` là câu để hiện; `conflict` = trùng lịch, gửi lại kèm force nếu vẫn muốn lưu */
export type AppError = { error: string; fields?: Record<string, string>; conflict?: boolean };
