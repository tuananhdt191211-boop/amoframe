import { formatVnd } from "./plans";

/** Giá mở link gửi một lá thư tay (chủ web chốt 8.000đ, 12/2026). Admin sửa ở /admin/pricing; 0 = miễn phí. */
export const DEFAULT_LETTER_PRICE = 8_000;
const MIN = 1_000;
const MAX = 1_000_000;

export function letterPriceError(n: number) {
  const ok = n === 0 || (Number.isInteger(n) && n >= MIN && n <= MAX && n % 1_000 === 0);
  return ok ? null : `Giá từ ${formatVnd(MIN)} đến ${formatVnd(MAX)}, chẵn nghìn, hoặc 0 để miễn phí`;
}

/** Giá từ chuỗi lưu trong Setting; trống hoặc hỏng thì về giá gốc */
export function parseLetterPrice(raw: string) {
  const n = raw === "" ? DEFAULT_LETTER_PRICE : Number(raw);
  return letterPriceError(n) ? DEFAULT_LETTER_PRICE : n;
}
