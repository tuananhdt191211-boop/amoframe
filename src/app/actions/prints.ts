"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUser, requireUser } from "@/lib/dal";
import { clean, movePrintProductFor, oneLine, savePrintProductFor, savePrintSettingsFor, setPrintPaidFor, setPrintStatusFor, type PrintState } from "@/lib/print-save";
import { db } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { both, stateIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { ACCESS_ALBUM_SELECT, albumAccess, getOrCreateVisitorId, readVisitorId } from "@/lib/studio-access";
import { ensureClient } from "@/lib/studio-clients";
import { phoneKey } from "@/lib/studio-finance-rules";
import {
  PRINT_LIMITS,
  PRINT_TOKEN_RE,
  pricePrintCart,
  printOrderCode,
  productTitle,
  pushNewPrintOrder,
  type CartLine,
} from "@/lib/studio-prints";
import { isCreatorRole } from "@/lib/studio-tags";

/**
 * Đặt in ảnh (src/lib/studio-print-rules.ts). Server action là endpoint công khai nên mỗi hàm tự kiểm tra quyền:
 * thợ chỉ đụng tới bảng giá / đơn của Studio mình; khách đặt được khi xem được album (albumAccess) và album bật allowPrints,
 * và chỉ hủy được đơn của chính trình duyệt mình (cookie vid) khi thợ chưa nhận.
 */

async function myProfile() {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true } });
  if (!profile || !isCreatorRole(profile.role)) redirect("/dashboard/studio");
  return profile;
}

// ===== Thợ: bảng giá in =====

export async function savePrintProduct(_prev: PrintState, formData: FormData): Promise<PrintState> {
  const state = await savePrintProductFor(await myProfile(), formData);
  if (state.ok) refresh();
  return stateIn(await getSiteLang(), state);
}

export async function deletePrintProduct(id: string) {
  const profile = await myProfile();
  await db.studioPrintProduct.deleteMany({ where: { id, profileId: profile.id } });
  refresh();
}

/** Đưa sản phẩm lên / xuống một bậc trong bảng giá */
export async function movePrintProduct(id: string, dir: -1 | 1) {
  await movePrintProductFor(await myProfile(), id, dir);
  refresh();
}

/** Cách giao ảnh in + lưu ý trên trang đặt in */
export async function savePrintSettings(_prev: PrintState, formData: FormData): Promise<PrintState> {
  const state = await savePrintSettingsFor(await myProfile(), formData);
  if (state.ok) refresh();
  return stateIn(await getSiteLang(), state);
}

// ===== Thợ: xử lý đơn =====

export async function setPrintStatus(orderId: string, to: string) {
  await setPrintStatusFor(await myProfile(), orderId, to);
  refresh();
}

export async function setPrintPaid(orderId: string, paid: boolean) {
  await setPrintPaidFor(await myProfile(), orderId, paid);
  refresh();
}

// ===== Khách: đặt đơn =====

export type PlaceOrderInput = {
  cart: CartLine[];
  name: string;
  phone: string;
  delivery: "ship" | "pickup";
  address?: string;
  note?: string;
  /** Bẫy bot: ô ẩn, người thật để trống */
  website?: string;
};

export type PlaceOrderResult = { ok: true; token: string } | { ok: false; error: string };

export async function placePrintOrder(albumId: string, input: PlaceOrderInput): Promise<PlaceOrderResult> {
  return stateIn(await getSiteLang(), await placePrintOrderIn(albumId, input));
}

async function placePrintOrderIn(albumId: string, input: PlaceOrderInput): Promise<PlaceOrderResult> {
  if (input?.website) return { ok: false, error: "Không gửi được đơn, thử lại sau" };
  if (!hit(`print-order:${await clientIp()}`, 6, 60 * 60_000)) return { ok: false, error: "Bạn đặt quá nhiều đơn, thử lại sau ít phút" };
  const album = await db.studioAlbum.findUnique({
    where: { id: String(albumId) },
    select: {
      ...ACCESS_ALBUM_SELECT,
      allowPrints: true,
      profile: { select: { ...ACCESS_ALBUM_SELECT.profile.select, id: true, printShipVnd: true, printPickup: true } },
    },
  });
  const user = await getCurrentUser();
  if (!album || !album.allowPrints || !(await albumAccess(album, user)).canView) return { ok: false, error: "Album này không nhận đặt in" };
  const p = album.profile;

  const name = oneLine(input.name, 80);
  if (name.length < 2) return { ok: false, error: "Nhập tên người nhận" };
  const phone = oneLine(input.phone, 30);
  const key = phoneKey(phone);
  if (!key || key.length < 9 || key.length > 11) return { ok: false, error: "Số điện thoại chưa đúng" };
  const delivery = input.delivery === "ship" ? "ship" : "pickup";
  if (delivery === "ship" && p.printShipVnd === null) return { ok: false, error: "Studio không giao tận nơi, chọn nhận tại studio" };
  if (delivery === "pickup" && !p.printPickup) return { ok: false, error: "Studio chỉ giao tận nơi, nhập địa chỉ nhận" };
  const address = clean(input.address, PRINT_LIMITS.address);
  if (delivery === "ship" && address.length < 8) return { ok: false, error: "Nhập địa chỉ giao hàng đầy đủ" };

  const [products, media] = await Promise.all([
    db.studioPrintProduct.findMany({ where: { profileId: p.id, active: true } }),
    db.studioMedia.findMany({ where: { albumId: album.id, hiddenAt: null }, select: { id: true, fileName: true } }),
  ]);
  const cart = (Array.isArray(input.cart) ? input.cart : []).map((c) => ({
    productId: String(c?.productId ?? ""),
    mediaIds: Array.isArray(c?.mediaIds) ? c.mediaIds.map(String).slice(0, PRINT_LIMITS.bookPhotos + 1) : [],
    qty: Number(c?.qty),
  }));
  const priced = pricePrintCart(cart, products, new Set(media.map((m) => m.id)), delivery === "ship" ? (p.printShipVnd ?? 0) : 0);
  if (!priced.ok) return { ok: false, error: both(priced.error, priced.en) };

  const visitorId = await getOrCreateVisitorId();
  const open = await db.studioPrintOrder.count({ where: { albumId: album.id, visitorId, status: "NEW" } });
  if (open >= PRINT_LIMITS.openPerVisitor) {
    return { ok: false, error: both(`Bạn đang có ${open} đơn chờ studio xác nhận. Chờ studio xử lý, hoặc hủy bớt đơn cũ bên dưới.`, `You have ${open} orders waiting for the studio. Wait for them, or cancel an old one below.`) };
  }

  const fileName = new Map(media.map((m) => [m.id, m.fileName ?? m.id]));
  const clientId = await ensureClient(p.id, { name, phone, address: delivery === "ship" ? address : null }).catch(() => null);
  const token = randomBytes(18).toString("base64url");
  const data = {
    profileId: p.id,
    albumId: album.id,
    clientId,
    visitorId,
    token,
    customerName: name,
    phone,
    delivery,
    address: delivery === "ship" ? address : null,
    note: clean(input.note, PRINT_LIMITS.orderNote) || null,
    subtotalVnd: priced.subtotal,
    shipVnd: priced.ship,
    totalVnd: priced.total,
    items: {
      create: priced.lines.map((l, i) => ({
        productId: l.product.id,
        kind: l.product.kind,
        name: productTitle(l.product),
        unitPriceVnd: l.product.priceVnd,
        qty: l.qty,
        mediaIds: l.mediaIds,
        fileNames: l.mediaIds.map((id) => fileName.get(id)!),
        sortOrder: i,
      })),
    },
  };
  // Mã đơn trùng (rất hiếm): thử mã khác
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const order = await db.studioPrintOrder.create({ data: { ...data, code: printOrderCode() }, select: { id: true } });
      after(() => pushNewPrintOrder(order.id));
      return { ok: true, token };
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  return { ok: false, error: "Không gửi được đơn, thử lại sau" };
}

/** Khách hủy đơn của mình khi studio chưa xác nhận */
export async function cancelPrintOrder(token: string): Promise<PrintState> {
  return stateIn(await getSiteLang(), await cancelPrintOrderIn(token));
}

async function cancelPrintOrderIn(token: string): Promise<PrintState> {
  if (!PRINT_TOKEN_RE.test(String(token))) return { error: "Không tìm thấy đơn" };
  const visitorId = await readVisitorId();
  if (!visitorId) return { error: "Chỉ trình duyệt đã đặt đơn mới hủy được" };
  const r = await db.studioPrintOrder.updateMany({ where: { token, visitorId, status: "NEW" }, data: { status: "CANCELLED" } });
  if (!r.count) return { error: "Studio đã nhận đơn này, nhắn studio nếu cần đổi" };
  refresh();
  return { ok: true };
}

