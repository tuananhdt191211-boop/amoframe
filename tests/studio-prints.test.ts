import { describe, expect, it } from "vitest";
import {
  PRINT_CODE_RE,
  PRINT_LIMITS,
  addToCart,
  canMovePrint,
  labList,
  nextPrintStatus,
  photoRange,
  pricePrintCart,
  printOrderCode,
  printOwes,
  printPaid,
  type PrintProductRule,
} from "@/lib/studio-print-rules";

const p = (over: Partial<PrintProductRule>): PrintProductRule => ({ id: "p1", kind: "print", name: "Ảnh in", size: "13x18", priceVnd: 15_000, minPhotos: 1, maxPhotos: 1, active: true, ...over });
const print = p({});
const frame = p({ id: "f1", kind: "frame", name: "Khung gỗ", size: "30x45", priceVnd: 350_000 });
const book = p({ id: "b1", kind: "album", name: "Album ép gỗ", size: "25x25", priceVnd: 1_200_000, minPhotos: 3, maxPhotos: 5 });
const products = [print, frame, book];
const media = new Set(["m1", "m2", "m3", "m4", "m5", "m6"]);

describe("photoRange", () => {
  it("ảnh lẻ và khung luôn đúng 1 ảnh dù cài số khác", () => {
    expect(photoRange(p({ minPhotos: 4, maxPhotos: 9 }))).toEqual([1, 1]);
    expect(photoRange(frame)).toEqual([1, 1]);
  });
  it("album dùng min..max, max không nhỏ hơn min", () => {
    expect(photoRange(book)).toEqual([3, 5]);
    expect(photoRange(p({ kind: "album", minPhotos: 10, maxPhotos: 4 }))).toEqual([10, 10]);
    expect(photoRange(p({ kind: "album", minPhotos: 0, maxPhotos: 0 }))).toEqual([1, 1]);
  });
});

describe("pricePrintCart", () => {
  it("tính tiền theo bảng giá của server, cộng phí giao", () => {
    const r = pricePrintCart(
      [
        { productId: "p1", mediaIds: ["m1"], qty: 3 },
        { productId: "f1", mediaIds: ["m2"], qty: 1 },
        { productId: "b1", mediaIds: ["m1", "m3", "m4"], qty: 2 },
      ],
      products,
      media,
      30_000,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.subtotal).toBe(3 * 15_000 + 350_000 + 2 * 1_200_000);
    expect(r.ship).toBe(30_000);
    expect(r.total).toBe(r.subtotal + 30_000);
    // Ảnh lẻ tính theo số tấm, album tính số ảnh một lần
    expect(r.photos).toBe(3 + 1 + 3);
  });

  it("từ chối giỏ trống, sản phẩm ngừng bán, ảnh không thuộc album", () => {
    expect(pricePrintCart([], products, media, 0).ok).toBe(false);
    expect(pricePrintCart([{ productId: "x", mediaIds: ["m1"], qty: 1 }], products, media, 0).ok).toBe(false);
    expect(pricePrintCart([{ productId: "p1", mediaIds: ["m1"], qty: 1 }], [p({ active: false })], media, 0).ok).toBe(false);
    expect(pricePrintCart([{ productId: "p1", mediaIds: ["khac"], qty: 1 }], products, media, 0).ok).toBe(false);
  });

  it("kiểm tra số lượng và số ảnh của từng dòng", () => {
    for (const qty of [0, -1, 1.5 * 0, PRINT_LIMITS.qty + 1, Number.NaN]) {
      expect(pricePrintCart([{ productId: "p1", mediaIds: ["m1"], qty }], products, media, 0).ok).toBe(false);
    }
    // 1.9 bị cắt về 1, không làm tròn lên
    const r = pricePrintCart([{ productId: "p1", mediaIds: ["m1"], qty: 1.9 }], products, media, 0);
    expect(r.ok && r.total).toBe(15_000);
    expect(pricePrintCart([{ productId: "p1", mediaIds: ["m1", "m2"], qty: 1 }], products, media, 0).ok).toBe(false);
    expect(pricePrintCart([{ productId: "b1", mediaIds: ["m1", "m2"], qty: 1 }], products, media, 0).ok).toBe(false);
    expect(pricePrintCart([{ productId: "b1", mediaIds: ["m1", "m2", "m3", "m4", "m5", "m6"], qty: 1 }], products, media, 0).ok).toBe(false);
  });

  it("ảnh trùng trong một cuốn chỉ tính một lần", () => {
    const r = pricePrintCart([{ productId: "b1", mediaIds: ["m1", "m1", "m2", "m2"], qty: 1 }], products, media, 0);
    expect(r.ok).toBe(false);
  });

  it("giới hạn tổng số ảnh một đơn", () => {
    const many = new Set(Array.from({ length: PRINT_LIMITS.lines }, (_, i) => `x${i}`));
    const cart = [...many].map((id) => ({ productId: "p1", mediaIds: [id], qty: PRINT_LIMITS.qty }));
    expect(pricePrintCart(cart, products, many, 0).ok).toBe(false);
  });

  it("báo lỗi có bản tiếng Anh", () => {
    const r = pricePrintCart([], products, media, 0);
    expect(!r.ok && r.en).toBeTruthy();
  });
});

describe("addToCart", () => {
  it("gộp dòng trùng sản phẩm + ảnh (không phân biệt thứ tự ảnh), không vượt số lượng tối đa", () => {
    let c = addToCart([], { productId: "p1", mediaIds: ["m1"], qty: 1 });
    c = addToCart(c, { productId: "p1", mediaIds: ["m1"], qty: 2 });
    c = addToCart(c, { productId: "f1", mediaIds: ["m1"], qty: 1 });
    expect(c).toEqual([
      { productId: "p1", mediaIds: ["m1"], qty: 3 },
      { productId: "f1", mediaIds: ["m1"], qty: 1 },
    ]);
    c = addToCart([{ productId: "b1", mediaIds: ["m2", "m1", "m3"], qty: PRINT_LIMITS.qty }], { productId: "b1", mediaIds: ["m1", "m2", "m3"], qty: 5 });
    expect(c).toHaveLength(1);
    expect(c[0].qty).toBe(PRINT_LIMITS.qty);
  });
});

describe("trạng thái đơn", () => {
  it("đi tuần tự tới Đã giao", () => {
    expect(nextPrintStatus("NEW")).toBe("CONFIRMED");
    expect(nextPrintStatus("READY")).toBe("DONE");
    expect(nextPrintStatus("DONE")).toBeNull();
    expect(nextPrintStatus("CANCELLED")).toBeNull();
  });
  it("hủy được khi chưa giao, đơn hủy chỉ mở lại về Mới", () => {
    expect(canMovePrint("PRINTING", "CANCELLED")).toBe(true);
    expect(canMovePrint("DONE", "CANCELLED")).toBe(false);
    expect(canMovePrint("CANCELLED", "NEW")).toBe(true);
    expect(canMovePrint("CANCELLED", "DONE")).toBe(false);
    expect(canMovePrint("NEW", "NEW")).toBe(false);
    expect(canMovePrint("NEW", "LẠ")).toBe(false);
    // Sửa khi bấm nhầm: lùi một bước được
    expect(canMovePrint("READY", "PRINTING")).toBe(true);
  });
  it("công nợ chỉ tính đơn đã nhận làm, chưa trả, chưa hủy; tiền thu bỏ đơn đã hủy", () => {
    const paid = new Date();
    expect(printOwes({ status: "NEW", paidAt: null })).toBe(false);
    expect(printOwes({ status: "CONFIRMED", paidAt: null })).toBe(true);
    expect(printOwes({ status: "DONE", paidAt: paid })).toBe(false);
    expect(printOwes({ status: "CANCELLED", paidAt: null })).toBe(false);
    expect(printPaid({ status: "NEW", paidAt: paid })).toBe(true);
    expect(printPaid({ status: "CANCELLED", paidAt: paid })).toBe(false);
  });
});

describe("mã đơn và danh sách gửi lab", () => {
  it("mã đơn IN + 6 ký tự dễ đọc", () => {
    for (let i = 0; i < 200; i++) expect(printOrderCode()).toMatch(PRINT_CODE_RE);
    expect(printOrderCode(() => 0)).toBe("INAAAAAA");
    expect(PRINT_CODE_RE.test("IN0OI1AB")).toBe(false);
  });
  it("mỗi dòng một sản phẩm với tên file", () => {
    expect(labList([{ name: "Ảnh in · 13x18", qty: 2, fileNames: ["IMG_1.jpg"] }, { name: "Album", qty: 1, fileNames: ["a.jpg", "b.jpg"] }])).toBe("Ảnh in · 13x18 × 2: IMG_1.jpg\nAlbum × 1: a.jpg, b.jpg");
  });
});
