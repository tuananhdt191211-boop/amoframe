import { z } from "zod";
import { ALBUM_SECONDS_DEFAULT, ALBUM_STYLES } from "./album";
import { parseVietnamDateTime } from "./dates";
import { EVENT_ID_RE, MAX_EXTRA_EVENTS, isSide, type Side } from "./events";
import { isTemplateId } from "@/templates";
import { parseDesign } from "@/templates/design";
import { parseTimeline } from "./timeline";
import { isBankBin } from "./vietqr";

const required = (label: string, max = 120) =>
  z.string().trim().min(1, `Vui lòng nhập ${label}`).max(max, `${label} quá dài`);

/** Trường không bắt buộc: thiếu hoặc rỗng -> null */
const optional = (max: number, label = "Nội dung") =>
  z
    .string()
    .default("")
    .transform((v) => v.trim())
    .pipe(z.string().max(max, `${label} quá dài (tối đa ${max} ký tự)`))
    .transform((v) => v || null);

// Tài khoản nhận mừng cưới (chú rể/cô dâu); bỏ trống = không dùng
const bankBin = () =>
  z
    .string()
    .default("")
    .refine((v) => v === "" || isBankBin(v), "Ngân hàng không hợp lệ")
    .transform((v) => v || null);
const bankAccount = () =>
  optional(19).refine((v) => v === null || /^[0-9]{6,19}$/.test(v), "Số tài khoản chỉ gồm 6–19 chữ số");
const bankHolder = () => optional(60).transform((v) => v?.toUpperCase() ?? null);

export const signupSchema = z.object({
  name: required("họ tên", 80),
  email: z.email("Email không hợp lệ").trim().toLowerCase(),
  password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(100),
});

export const loginSchema = z.object({
  email: z.email("Email không hợp lệ").trim().toLowerCase(),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

/** Bỏ trống = true (form cũ không có trường này); "0" = tắt */
const toggle = (on = true) =>
  z
    .string()
    .default(on ? "1" : "0")
    .transform((v) => v !== "0");

const eventSide = () =>
  z
    .string()
    .default("both")
    .refine(isSide, "Bên khách không hợp lệ")
    .transform((v) => v as Side);

/** Một lễ phụ (xem src/lib/events.ts); lưu date dạng chuỗi ISO trong Json */
const extraEvent = z.object({
  /** Mã cố định của lễ (Rsvp.events trỏ tới) */
  id: z.string().regex(EVENT_ID_RE).optional().catch(undefined),
  title: z.string().trim().min(1, "Vui lòng nhập tên lễ").max(40, "Tên lễ quá dài"),
  date: z.string().transform((v, ctx) => {
    const d = parseVietnamDateTime(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Vui lòng chọn ngày giờ" });
      return z.NEVER;
    }
    return d.toISOString();
  }),
  venueName: required("địa điểm", 120),
  venueAddress: required("địa chỉ", 250),
  mapUrl: optional(500).refine((v) => v === null || /^https?:\/\//.test(v), "Link bản đồ phải bắt đầu bằng http(s)://"),
  side: eventSide(),
});

/** Input ẩn "extraEvents": JSON mảng lễ phụ. Lỗi báo kèm số thứ tự lễ để biết ô nào sai. */
const extraEvents = () =>
  z
    .string()
    .default("")
    .transform((v, ctx) => {
      let list: unknown;
      try {
        list = JSON.parse(v || "[]");
      } catch {
        list = null;
      }
      if (!Array.isArray(list)) {
        ctx.addIssue({ code: "custom", message: "Danh sách lễ không hợp lệ" });
        return z.NEVER;
      }
      if (list.length > MAX_EXTRA_EVENTS) {
        ctx.addIssue({ code: "custom", message: `Tối đa ${MAX_EXTRA_EVENTS} lễ thêm` });
        return z.NEVER;
      }
      const out: z.output<typeof extraEvent>[] = [];
      list.forEach((item, i) => {
        const r = extraEvent.safeParse(item);
        if (r.success) out.push(r.data);
        else ctx.addIssue({ code: "custom", message: `Lễ thêm thứ ${i + 1}: ${r.error.issues[0].message}` });
      });
      return out;
    });

/** Từng trường được parse riêng ở trang xem trước (src/lib/preview.ts) nên phải export */
export const weddingBase = z.object({
  templateId: z.string().refine(isTemplateId, "Mẫu thiệp không tồn tại"),
  groomName: required("tên chú rể", 60),
  brideName: required("tên cô dâu", 60),
  eventDate: z
    .string()
    .transform((v, ctx) => {
      const d = parseVietnamDateTime(v);
      if (!d) {
        ctx.addIssue({ code: "custom", message: "Vui lòng chọn ngày giờ tổ chức" });
        return z.NEVER;
      }
      return d;
    }),
  venueName: required("tên địa điểm", 120),
  venueAddress: required("địa chỉ", 250),
  mapUrl: optional(500).refine(
    (v) => v === null || /^https?:\/\//.test(v),
    "Link bản đồ phải bắt đầu bằng http:// hoặc https://",
  ),
  message: optional(1000),

  groomFather: optional(80),
  groomMother: optional(80),
  groomFamilyAddress: optional(200),
  brideFather: optional(80),
  brideMother: optional(80),
  brideFamilyAddress: optional(200),
  groomFamilyMapUrl: optional(500).refine(
    (v) => v === null || /^https?:\/\//.test(v),
    "Link bản đồ nhà trai phải bắt đầu bằng http:// hoặc https://",
  ),
  brideFamilyMapUrl: optional(500).refine(
    (v) => v === null || /^https?:\/\//.test(v),
    "Link bản đồ nhà gái phải bắt đầu bằng http:// hoặc https://",
  ),

  dressCode: optional(200),
  dressColors: z
    .string()
    .default("")
    .transform((v) =>
      v
        .split(",")
        .map((c) => c.trim().toLowerCase())
        .filter((c) => /^#[0-9a-f]{6}$/.test(c))
        .slice(0, 6),
    ),
  hotelName: optional(120),
  hotelAddress: optional(250),
  hotelUrl: optional(500).refine(
    (v) => v === null || /^https?:\/\//.test(v),
    "Link khách sạn phải bắt đầu bằng http:// hoặc https://",
  ),
  /** Hiện mục khách sạn gợi ý ("1" | "0") */
  hotelShown: toggle(false),
  eventTitle: z
    .string()
    .default("")
    .transform((v) => v.trim() || "Lễ Thành Hôn")
    .pipe(z.string().max(40, "Tên lễ quá dài")),
  eventSide: eventSide(),
  extraEvents: extraEvents(),
  coupleStory: optional(800),
  /** Ngôn ngữ thiệp và bản tiếng Anh của chữ cặp đôi nhập (src/templates/i18n.ts) */
  lang: z.enum(["vi", "en", "both"]).catch("vi"),
  messageEn: optional(1000),
  coupleStoryEn: optional(800),
  dressCodeEn: optional(200),
  eventTitleEn: optional(40),
  timeline: z.string().default("").pipe(z.string().max(2000, "Lịch trình quá dài")).transform(parseTimeline),

  groomBankBin: bankBin(),
  groomBankAccount: bankAccount(),
  groomBankHolder: bankHolder(),
  brideBankBin: bankBin(),
  brideBankAccount: bankAccount(),
  brideBankHolder: bankHolder(),
  groomQrKey: optional(160).refine((v) => v === null || /^qr\/[A-Za-z0-9_-]+\/[a-z0-9]+\.(png|webp|jpg)$/.test(v), "Ảnh QR không hợp lệ"),
  brideQrKey: optional(160).refine((v) => v === null || /^qr\/[A-Za-z0-9_-]+\/[a-z0-9]+\.(png|webp|jpg)$/.test(v), "Ảnh QR không hợp lệ"),

  /** Danh sách phát: id bài nhạc theo thứ tự, "id1,id2"; quyền dùng và giới hạn gói kiểm tra trong lib/music.ts */
  tracks: z
    .string()
    .default("")
    .transform((v) => [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean))])
    .pipe(z.array(z.string().max(40)).max(50, "Danh sách phát quá dài")),
  songRequests: toggle(),
  /** Xáo thứ tự danh sách phát mỗi lần khách mở thiệp */
  musicShuffle: toggle(false),
  /** Album: "auto" = theo mẫu, "coverflow" = carousel 3D, "flip" = lật ảnh */
  albumStyle: z.enum(ALBUM_STYLES).catch("auto"),
  /** Số giây tự chuyển ảnh trong carousel; 0 = không tự chuyển */
  albumSeconds: z
    .string()
    .default(String(ALBUM_SECONDS_DEFAULT))
    .transform(Number)
    .pipe(z.number().int().min(0).max(15)),
  /** Tự thiết kế (JSON từ DesignEditor); khoá / giá trị lạ bị bỏ, rỗng = theo mẫu */
  design: z
    .string()
    .default("")
    .pipe(z.string().max(4000, "Thiết kế quá dài"))
    .transform((v) => parseDesign(v)),
});

export const weddingSchema = weddingBase.superRefine((d, ctx) => {
  const sides = [
    ["groom", d.groomBankBin, d.groomBankAccount],
    ["bride", d.brideBankBin, d.brideBankAccount],
  ] as const;
  for (const [p, bin, account] of sides) {
    if (account && !bin) ctx.addIssue({ code: "custom", path: [`${p}BankBin`], message: "Vui lòng chọn ngân hàng" });
    if (bin && !account)
      ctx.addIssue({ code: "custom", path: [`${p}BankAccount`], message: "Vui lòng nhập số tài khoản" });
  }
});

export const wishSchema = z.object({
  name: required("tên của bạn", 60),
  message: required("lời chúc", 500),
});

export const rsvpSchema = z.object({
  name: required("họ tên", 80),
  phone: optional(20),
  attendance: z.enum(["ATTENDING", "DECLINED", "MAYBE"], "Vui lòng chọn"),
  guestCount: z.coerce.number().int().min(1, "Ít nhất 1 người").max(20, "Tối đa 20 người"),
  note: optional(500),
});

export const songRequestSchema = z.object({
  name: required("tên của bạn", 60),
  song: required("tên bài hát", 120),
  message: optional(300, "Lời nhắn"),
});

/** Thông tin bài nhạc (admin sửa bài trong kho, chủ thiệp đổi tên bài tự tải lên) */
export const trackSchema = z.object({
  title: required("tên bài", 120),
  artist: optional(80, "Tên ca sĩ"),
  category: optional(60, "Nhóm nhạc"),
});

export type FormState = {
  errors?: Record<string, string[] | undefined>;
  message?: string;
  ok?: boolean;
  /** Giá trị người dùng đã nhập, trả lại để form không bị xóa trắng khi có lỗi (React tự reset form sau action) */
  values?: Record<string, string>;
};

/** Trả lỗi kèm giá trị đã nhập (bỏ các trường nhạy cảm như mật khẩu) */
export function invalid(
  fieldErrors: FormState["errors"],
  raw: Record<string, string>,
  omit: string[] = [],
): FormState {
  const values = Object.fromEntries(Object.entries(raw).filter(([k]) => !omit.includes(k)));
  return { errors: fieldErrors, values, message: "Vui lòng kiểm tra lại các ô báo lỗi." };
}

export function formToObject(formData: FormData) {
  return Object.fromEntries(
    [...formData.entries()].filter(([k]) => !k.startsWith("$ACTION")).map(([k, v]) => [k, String(v)]),
  );
}
