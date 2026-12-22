import type { IconName } from "@/components/MenuIcon";
import { formatVnd } from "./booking";

/**
 * Luật đặt in ảnh của Studio, dùng chung server, form và test (không import gì từ server).
 *
 * Thợ lập bảng giá in (StudioPrintProduct): ảnh lẻ và khung tính theo từng ảnh (một dòng = một ảnh × số lượng),
 * album in tính theo cuốn (một dòng = minPhotos..maxPhotos ảnh × số cuốn). Khách chọn ảnh trong album bật allowPrints,
 * server tính lại toàn bộ tiền từ bảng giá đang bán (không tin giá trình duyệt gửi lên).
 * Tiền chuyển thẳng vào tài khoản của thợ; thợ bấm "Đã nhận tiền".
 */

export const PRINT_KINDS = [
  { key: "print", label: "Ảnh in lẻ", en: "Photo print", icon: "image", hint: "Mỗi ảnh một tấm", hintEn: "One print per photo" },
  { key: "frame", label: "Ảnh khung", en: "Framed print", icon: "frame", hint: "Mỗi ảnh một khung", hintEn: "One frame per photo" },
  { key: "album", label: "Album in", en: "Photo book", icon: "book", hint: "Nhiều ảnh trong một cuốn", hintEn: "Many photos in one book" },
] as const satisfies readonly { key: string; label: string; en: string; icon: IconName; hint: string; hintEn: string }[];

export type PrintKind = (typeof PRINT_KINDS)[number]["key"];
export const isPrintKind = (v: unknown): v is PrintKind => PRINT_KINDS.some((k) => k.key === v);
export const printKindOf = (k: string) => PRINT_KINDS.find((x) => x.key === k) ?? PRINT_KINDS[0];

export const PRINT_LIMITS = {
  products: 40,
  name: 80,
  size: 60,
  note: 300,
  maxPrice: 50_000_000,
  maxShip: 2_000_000,
  /** Album in: số ảnh tối đa một cuốn */
  bookPhotos: 200,
  lines: 60,
  qty: 99,
  /** Tổng số ảnh một đơn (cộng mọi dòng) */
  orderPhotos: 600,
  orderNote: 500,
  address: 300,
  /** Đơn "Mới" chưa xử lý của một khách trong một album */
  openPerVisitor: 3,
} as const;

export const PRINT_STATUS = {
  NEW: { label: "Mới", en: "New", chip: "bg-amber-100 text-amber-800", step: 0 },
  CONFIRMED: { label: "Đã xác nhận", en: "Confirmed", chip: "bg-sky-100 text-sky-800", step: 1 },
  PRINTING: { label: "Đang in", en: "Printing", chip: "bg-violet-100 text-violet-800", step: 2 },
  READY: { label: "Đã in xong · chờ giao", en: "Printed · ready", chip: "bg-teal-100 text-teal-800", step: 3 },
  DONE: { label: "Đã giao", en: "Delivered", chip: "bg-emerald-100 text-emerald-800", step: 4 },
  CANCELLED: { label: "Đã hủy", en: "Cancelled", chip: "bg-stone-200 text-stone-600", step: -1 },
} as const;

export type PrintStatus = keyof typeof PRINT_STATUS;
export const PRINT_FLOW: PrintStatus[] = ["NEW", "CONFIRMED", "PRINTING", "READY", "DONE"];
export const isPrintStatus = (v: unknown): v is PrintStatus => typeof v === "string" && v in PRINT_STATUS;
export const printStatusOf = (s: string) => PRINT_STATUS[isPrintStatus(s) ? s : "NEW"];

/** Bước kế tiếp của đơn (null khi đã giao hoặc đã hủy) */
export function nextPrintStatus(s: string): PrintStatus | null {
  const i = PRINT_FLOW.indexOf(s as PrintStatus);
  return i >= 0 && i < PRINT_FLOW.length - 1 ? PRINT_FLOW[i + 1] : null;
}

/** Thợ chỉ được chuyển tới một bước trong luồng, hoặc hủy khi chưa giao */
export function canMovePrint(from: string, to: string): boolean {
  if (from === to || !isPrintStatus(to) || !isPrintStatus(from)) return false;
  if (from === "CANCELLED") return to === "NEW";
  if (to === "CANCELLED") return from !== "DONE";
  return PRINT_FLOW.includes(to);
}

/** Đơn tính vào công nợ: thợ đã nhận làm (xác nhận trở đi), chưa hủy, chưa nhận tiền */
export const printOwes = (o: { status: string; paidAt: Date | null }) => !o.paidAt && o.status !== "NEW" && o.status !== "CANCELLED";

/** Đơn tính vào tiền đã thu */
export const printPaid = (o: { status: string; paidAt: Date | null }) => !!o.paidAt && o.status !== "CANCELLED";

export type PrintProductRule = { id: string; kind: string; name: string; size: string | null; priceVnd: number; minPhotos: number; maxPhotos: number; active: boolean };

/** Số ảnh một dòng phải có */
export function photoRange(p: Pick<PrintProductRule, "kind" | "minPhotos" | "maxPhotos">): [number, number] {
  if (p.kind !== "album") return [1, 1];
  const min = Math.max(1, p.minPhotos);
  return [min, Math.max(min, p.maxPhotos)];
}

/** Tên hiện trong đơn, vd "Ảnh in lẻ 13x18 cm" */
export const productTitle = (p: Pick<PrintProductRule, "name" | "size">) => (p.size ? `${p.name} · ${p.size}` : p.name);

export type CartLine = { productId: string; mediaIds: string[]; qty: number };

export type PricedLine = { product: PrintProductRule; mediaIds: string[]; qty: number; amount: number };

export type PriceResult =
  | { ok: true; lines: PricedLine[]; subtotal: number; ship: number; total: number; photos: number }
  | { ok: false; error: string; en: string };

/**
 * Kiểm tra giỏ và tính tiền theo bảng giá đang bán. `mediaIds` là các ảnh khách được xem trong album này.
 * `ship` = phí giao của thợ khi khách chọn giao tận nơi (0 khi nhận tại studio).
 */
export function pricePrintCart(cart: CartLine[], products: PrintProductRule[], albumMedia: ReadonlySet<string>, ship: number): PriceResult {
  if (!cart.length) return { ok: false, error: "Giỏ in chưa có ảnh nào", en: "Your print cart is empty" };
  if (cart.length > PRINT_LIMITS.lines) return { ok: false, error: `Một đơn tối đa ${PRINT_LIMITS.lines} dòng`, en: `An order can have at most ${PRINT_LIMITS.lines} lines` };
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines: PricedLine[] = [];
  let photos = 0;
  for (const c of cart) {
    const product = byId.get(c.productId);
    if (!product?.active) return { ok: false, error: "Có sản phẩm in vừa ngừng bán, tải lại trang", en: "A print product is no longer offered, reload the page" };
    const qty = Math.trunc(Number(c.qty));
    if (!Number.isFinite(qty) || qty < 1 || qty > PRINT_LIMITS.qty) return { ok: false, error: `Số lượng từ 1 đến ${PRINT_LIMITS.qty}`, en: `Quantity must be 1 to ${PRINT_LIMITS.qty}` };
    const ids = [...new Set(c.mediaIds)];
    if (ids.some((id) => !albumMedia.has(id))) return { ok: false, error: "Có ảnh không còn trong album, tải lại trang", en: "A photo is no longer in the album, reload the page" };
    const [min, max] = photoRange(product);
    if (ids.length < min || ids.length > max) {
      return min === max
        ? { ok: false, error: `${productTitle(product)} cần đúng ${min} ảnh`, en: `${productTitle(product)} needs exactly ${min} photo${min > 1 ? "s" : ""}` }
        : { ok: false, error: `${productTitle(product)} cần từ ${min} đến ${max} ảnh`, en: `${productTitle(product)} needs ${min} to ${max} photos` };
    }
    photos += ids.length * (product.kind === "album" ? 1 : qty);
    lines.push({ product, mediaIds: ids, qty, amount: product.priceVnd * qty });
  }
  if (photos > PRINT_LIMITS.orderPhotos) return { ok: false, error: `Một đơn tối đa ${PRINT_LIMITS.orderPhotos} ảnh`, en: `An order can have at most ${PRINT_LIMITS.orderPhotos} photos` };
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  return { ok: true, lines, subtotal, ship, total: subtotal + ship, photos };
}

/** Gộp dòng trùng (cùng sản phẩm, cùng ảnh) để khách bấm "Thêm" hai lần chỉ tăng số lượng */
export function addToCart(cart: CartLine[], line: CartLine): CartLine[] {
  const key = (l: CartLine) => `${l.productId}|${[...l.mediaIds].sort().join(",")}`;
  const k = key(line);
  const i = cart.findIndex((l) => key(l) === k);
  if (i < 0) return [...cart, line];
  return cart.map((l, j) => (j === i ? { ...l, qty: Math.min(PRINT_LIMITS.qty, l.qty + line.qty) } : l));
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Mã đơn = nội dung chuyển khoản: "IN" + 6 ký tự dễ đọc (không có 0/O, 1/I) */
export function printOrderCode(random: (n: number) => number = (n) => Math.floor(Math.random() * n)) {
  let s = "IN";
  for (let i = 0; i < 6; i++) s += CODE_CHARS[random(CODE_CHARS.length)];
  return s;
}

export const PRINT_CODE_RE = /^IN[A-HJ-NP-Z2-9]{6}$/;
export const PRINT_TOKEN_RE = /^[A-Za-z0-9_-]{20,40}$/;

/** Danh sách tên file gửi lab: mỗi dòng "Sản phẩm × SL: tên1, tên2" */
export function labList(items: { name: string; qty: number; fileNames: string[] }[]) {
  return items.map((i) => `${i.name} × ${i.qty}: ${i.fileNames.join(", ")}`).join("\n");
}

type MessageOrder = { code: string; totalVnd: number; shipVnd: number; paidAt: Date | null; items: { name: string; qty: number; kind: string; unitPriceVnd: number; mediaIds: string[] }[] };

/** Tin nhắn xác nhận đơn in gửi khách (web và app Studio dùng chung) */
export function printOrderMessage(studio: string, o: MessageOrder, link: string | null) {
  return [
    `${studio} xác nhận đơn in ${o.code}:`,
    ...o.items.map((i) => `• ${i.name} × ${i.qty}${i.kind === "album" ? ` (${i.mediaIds.length} ảnh)` : ""}: ${formatVnd(i.unitPriceVnd * i.qty)}`),
    ...(o.shipVnd ? [`• Phí giao: ${formatVnd(o.shipVnd)}`] : []),
    `Tổng: ${formatVnd(o.totalVnd)}${o.paidAt ? " (đã thanh toán)" : ""}`,
    ...(link && !o.paidAt ? [`Thanh toán & xem đơn: ${link}`] : []),
  ].join("\n");
}
