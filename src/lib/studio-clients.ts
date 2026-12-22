import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { nameKey, phoneKey } from "./studio-finance-rules";

/**
 * Quản lý khách hàng của Studio. Một khách gom lịch, hợp đồng, album, đánh giá của cùng một người.
 * So khớp: cùng số điện thoại (phoneKey) là một khách; không có số thì cùng tên (không phân biệt hoa thường)
 * với một khách cũng chưa có số. Không bao giờ gộp hai số điện thoại khác nhau.
 */

type ClientInput = { name: string | null | undefined; phone?: string | null; email?: string | null; address?: string | null };

/** Tìm khách khớp, không có thì tạo; trả id (null nếu không có tên khách) */
export async function ensureClient(profileId: string, input: ClientInput): Promise<string | null> {
  const name = (input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (!name) return null;
  const key = phoneKey(input.phone);
  let found: { id: string; email: string | null; address: string | null; phone: string | null } | null = null;
  if (key) {
    found = await db.studioClient.findFirst({ where: { profileId, phoneKey: key }, orderBy: { createdAt: "asc" }, select: { id: true, email: true, address: true, phone: true } });
  } else {
    const same = await db.studioClient.findMany({
      where: { profileId, phoneKey: null, name: { equals: name, mode: "insensitive" } },
      take: 2,
      select: { id: true, name: true, email: true, address: true, phone: true },
    });
    // Hai khách trùng tên: không đoán, tạo khách mới để thợ tự gộp
    if (same.length === 1 && nameKey(same[0].name) === nameKey(name)) found = same[0];
  }
  if (found) {
    // Bổ sung thông tin còn thiếu (không ghi đè thông tin thợ đã sửa)
    const patch = {
      ...(!found.email && input.email ? { email: input.email.slice(0, 160) } : {}),
      ...(!found.address && input.address ? { address: input.address.slice(0, 300) } : {}),
    };
    if (Object.keys(patch).length) await db.studioClient.update({ where: { id: found.id }, data: patch });
    return found.id;
  }
  try {
    const created = await db.studioClient.create({
      data: {
        profileId,
        name,
        phone: input.phone?.trim().slice(0, 30) || null,
        phoneKey: key,
        email: input.email?.trim().slice(0, 160) || null,
        address: input.address?.trim().slice(0, 300) || null,
      },
      select: { id: true },
    });
    return created.id;
  } catch (e) {
    // Hai lượt cùng tạo khách cho một số (hai lịch lưu cùng lúc): lượt sau dùng khách lượt trước vừa tạo
    if (key && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const row = await db.studioClient.findFirst({ where: { profileId, phoneKey: key }, select: { id: true } });
      if (row) return row.id;
    }
    throw e;
  }
}

/** Gắn một lịch vào khách (sau khi lưu lịch); bỏ qua lịch bận riêng / không có tên khách */
export async function linkBookingClient(bookingId: string) {
  const b = await db.studioBooking.findUnique({ where: { id: bookingId }, select: { profileId: true, isBlock: true, clientName: true, clientPhone: true, clientId: true } });
  if (!b || b.isBlock || !b.clientName) return;
  const clientId = await ensureClient(b.profileId, { name: b.clientName, phone: b.clientPhone });
  if (clientId && clientId !== b.clientId) await db.studioBooking.update({ where: { id: bookingId }, data: { clientId } });
}

/** Gắn hợp đồng vào khách: theo lịch hẹn của hợp đồng nếu lịch đã có khách, không thì theo tên / số */
export async function linkContractClient(contractId: string) {
  const c = await db.studioContract.findUnique({
    where: { id: contractId },
    select: { profileId: true, clientId: true, clientName: true, clientPhone: true, clientEmail: true, clientAddress: true, booking: { select: { id: true, clientId: true } } },
  });
  if (!c) return;
  const clientId =
    c.booking?.clientId ?? (await ensureClient(c.profileId, { name: c.clientName, phone: c.clientPhone, email: c.clientEmail, address: c.clientAddress }));
  if (!clientId) return;
  if (clientId !== c.clientId) await db.studioContract.update({ where: { id: contractId }, data: { clientId } });
  if (c.booking && !c.booking.clientId) await db.studioBooking.update({ where: { id: c.booking.id }, data: { clientId } });
}

/**
 * Gắn lịch / hợp đồng cũ chưa có khách (dữ liệu trước khi có Quản lý khách hàng, hoặc lịch khách tự gửi).
 * Gọi khi mở trang Khách hàng; mỗi lần tối đa 300 dòng mỗi loại nên không làm chậm trang.
 */
export function syncClients(profileId: string) {
  // Trang render hai lượt cùng lúc (HTML + RSC) thì chỉ gom một lượt: lượt sau chờ lượt đang chạy
  const running = syncing.get(profileId);
  if (running) return running;
  const p = syncClientsNow(profileId).finally(() => syncing.delete(profileId));
  syncing.set(profileId, p);
  return p;
}

const syncing = new Map<string, Promise<number>>();

async function syncClientsNow(profileId: string) {
  const [bookings, contracts] = await Promise.all([
    db.studioBooking.findMany({
      where: { profileId, clientId: null, isBlock: false, clientName: { not: null } },
      orderBy: { createdAt: "asc" },
      take: 300,
      select: { id: true },
    }),
    db.studioContract.findMany({ where: { profileId, clientId: null }, orderBy: { createdAt: "asc" }, take: 300, select: { id: true } }),
  ]);
  // Tuần tự: hai lịch cùng số điện thoại phải ra cùng một khách
  for (const b of bookings) await linkBookingClient(b.id);
  for (const c of contracts) await linkContractClient(c.id);
  return bookings.length + contracts.length;
}
