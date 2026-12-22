import "server-only";
import { parseMoney } from "./booking";
import { db } from "./db";
import { both } from "./site-messages";
import { PRINT_LIMITS, canMovePrint, isPrintKind } from "./studio-print-rules";

/** Bảng giá in và xử lý đơn in của thợ: dùng chung cho server action trên web và API của app Amoframe Studio. Nơi gọi đã kiểm tra quyền */

export type PrintState = { ok?: boolean; error?: string };
type Owner = { id: string };

export const clean = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
export const oneLine = (v: unknown, max: number) => clean(v, max).replace(/\s+/g, " ");
const intIn = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.trunc(Number(String(v ?? "").replace(/[^\d]/g, "")));
  return Number.isFinite(n) && n >= min ? Math.min(n, max) : fallback;
};

/** Thêm / sửa sản phẩm trong bảng giá in */
export async function savePrintProductFor(profile: Owner, formData: FormData): Promise<PrintState> {
  const id = String(formData.get("id") ?? "").trim() || null;
  const kind = String(formData.get("kind") ?? "");
  if (!isPrintKind(kind)) return { error: "Chọn loại sản phẩm in" };
  const name = oneLine(formData.get("name"), PRINT_LIMITS.name);
  if (name.length < 2) return { error: "Nhập tên sản phẩm (vd Ảnh in 13x18)" };
  const price = parseMoney(String(formData.get("price") ?? ""));
  if (!price || price < 1000 || price > PRINT_LIMITS.maxPrice) {
    return { error: both(`Giá từ 1.000đ đến ${PRINT_LIMITS.maxPrice.toLocaleString("vi-VN")}đ (gõ tắt được, vd 50k, 1tr2)`, `The price must be 1,000đ to ${PRINT_LIMITS.maxPrice.toLocaleString("vi-VN")}đ (shorthand works, e.g. 50k, 1tr2)`) };
  }
  let minPhotos = 1;
  let maxPhotos = 1;
  if (kind === "album") {
    minPhotos = intIn(formData.get("minPhotos"), 1, PRINT_LIMITS.bookPhotos, 1);
    maxPhotos = intIn(formData.get("maxPhotos"), 1, PRINT_LIMITS.bookPhotos, minPhotos);
    if (maxPhotos < minPhotos) return { error: "Số ảnh tối đa phải lớn hơn hoặc bằng số ảnh tối thiểu" };
  }
  const data = {
    kind,
    name,
    size: oneLine(formData.get("size"), PRINT_LIMITS.size) || null,
    priceVnd: price,
    minPhotos,
    maxPhotos,
    note: clean(formData.get("note"), PRINT_LIMITS.note) || null,
    active: formData.get("active") === "on",
  };
  if (id) {
    const r = await db.studioPrintProduct.updateMany({ where: { id, profileId: profile.id }, data });
    if (!r.count) return { error: "Không tìm thấy sản phẩm" };
  } else {
    const count = await db.studioPrintProduct.count({ where: { profileId: profile.id } });
    if (count >= PRINT_LIMITS.products) return { error: both(`Bảng giá tối đa ${PRINT_LIMITS.products} sản phẩm`, `The price list holds at most ${PRINT_LIMITS.products} products`) };
    await db.studioPrintProduct.create({ data: { ...data, profileId: profile.id, sortOrder: count } });
  }
  return { ok: true };
}

/** Cách giao ảnh in + lưu ý trên trang đặt in */
export async function savePrintSettingsFor(profile: Owner, formData: FormData): Promise<PrintState> {
  const mode = String(formData.get("ship") ?? "none");
  const printPickup = formData.get("pickup") === "on";
  let printShipVnd: number | null = null;
  if (mode === "free") printShipVnd = 0;
  else if (mode === "fee") {
    const fee = parseMoney(String(formData.get("shipFee") ?? ""));
    if (!fee || fee > PRINT_LIMITS.maxShip) return { error: "Nhập phí giao hàng (vd 30k), hoặc chọn giao miễn phí" };
    printShipVnd = fee;
  }
  if (printShipVnd === null && !printPickup) return { error: "Bật ít nhất một cách nhận ảnh: giao tận nơi hoặc nhận tại studio" };
  await db.creatorProfile.update({
    where: { id: profile.id },
    data: { printShipVnd, printPickup, printNote: clean(formData.get("note"), PRINT_LIMITS.note) || null },
  });
  return { ok: true };
}

/** Đưa sản phẩm lên / xuống một bậc trong bảng giá */
export async function movePrintProductFor(profile: Owner, id: string, dir: -1 | 1) {
  const list = await db.studioPrintProduct.findMany({ where: { profileId: profile.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const i = list.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db.$transaction(list.map((p, n) => db.studioPrintProduct.update({ where: { id: p.id }, data: { sortOrder: n } })));
}

export async function setPrintStatusFor(profile: Owner, orderId: string, to: string) {
  const o = await db.studioPrintOrder.findFirst({ where: { id: orderId, profileId: profile.id }, select: { status: true } });
  if (!o || !canMovePrint(o.status, to)) return;
  // Điều kiện theo trạng thái cũ: hai lần bấm cùng lúc không ghi chồng nhau
  await db.studioPrintOrder.updateMany({ where: { id: orderId, profileId: profile.id, status: o.status }, data: { status: to } });
}

export async function setPrintPaidFor(profile: Owner, orderId: string, paid: boolean) {
  await db.studioPrintOrder.updateMany({
    where: { id: orderId, profileId: profile.id, ...(paid ? { paidAt: null } : { paidAt: { not: null } }) },
    data: { paidAt: paid ? new Date() : null },
  });
}
