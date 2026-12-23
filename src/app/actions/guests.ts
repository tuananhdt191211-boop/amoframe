"use server";

import { randomInt } from "node:crypto";
import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { getMyWedding } from "@/lib/dal";
import { isSide } from "@/lib/events";
import { GUEST_LIMITS, nameKey, parseGuestText } from "@/lib/guests";
import { getSiteLang } from "@/lib/site-lang-server";
import { both, stateIn } from "@/lib/site-messages";

export type GuestActionState = { ok?: boolean; message?: string; error?: string; /** Số khách vừa nhập từ file (addSmartGuests) */ added?: number };

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const newToken = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

const text = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "") || null;

/** Dán nhiều khách một lần (mỗi dòng một khách). Bỏ qua tên đã có trong danh sách. */
export async function addGuests(weddingId: string, prev: GuestActionState, formData: FormData): Promise<GuestActionState> {
  return stateIn(await getSiteLang(), await addGuestsIn(weddingId, prev, formData));
}

async function addGuestsIn(weddingId: string, _prev: GuestActionState, formData: FormData): Promise<GuestActionState> {
  const wedding = await getMyWedding(weddingId);
  const parsed = parseGuestText(String(formData.get("text") ?? ""));
  if (!parsed.length) return { error: "Hãy nhập ít nhất một tên khách (mỗi dòng một khách)" };
  if (parsed.length > GUEST_LIMITS.perPaste) return { error: both(`Mỗi lần thêm tối đa ${GUEST_LIMITS.perPaste} khách, hãy chia nhỏ danh sách`, `You can add at most ${GUEST_LIMITS.perPaste} guests at a time, split the list`) };

  const sideRaw = formData.get("side");
  const side = isSide(sideRaw) ? sideRaw : "both";
  const group = text(formData.get("group"), GUEST_LIMITS.group);

  const existing = await db.guest.findMany({ where: { weddingId: wedding.id }, select: { name: true } });
  if (existing.length >= GUEST_LIMITS.perWedding) return { error: both(`Danh sách đã đủ ${GUEST_LIMITS.perWedding} khách`, `The list already has ${GUEST_LIMITS.perWedding} guests`) };
  const seen = new Set(existing.map((g) => nameKey(g.name)));
  const fresh = parsed.filter((g) => {
    const k = nameKey(g.name);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const room = GUEST_LIMITS.perWedding - existing.length;
  const rows = fresh.slice(0, room).map((g) => ({
    weddingId: wedding.id,
    token: newToken(),
    name: g.name,
    side,
    group: g.group ?? group,
    phone: g.phone ?? null,
  }));
  // Mã trùng (rất hiếm) thì bỏ dòng đó qua skipDuplicates; báo đúng số đã thêm
  const { count } = rows.length ? await db.guest.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };

  const skipped = parsed.length - count;
  refresh();
  return {
    ok: true,
    message: both(
      `Đã thêm ${count} khách${skipped ? ` · bỏ qua ${skipped} tên trùng${fresh.length > room ? " hoặc vượt giới hạn" : ""}` : ""}`,
      `Added ${count} guest${count === 1 ? "" : "s"}${skipped ? ` · skipped ${skipped} duplicate${fresh.length > room ? " or over-limit" : ""} name${skipped === 1 ? "" : "s"}` : ""}`,
    ),
  };
}

export async function updateGuest(weddingId: string, guestId: string, prev: GuestActionState, formData: FormData): Promise<GuestActionState> {
  return stateIn(await getSiteLang(), await updateGuestIn(weddingId, guestId, prev, formData));
}

async function updateGuestIn(weddingId: string, guestId: string, _prev: GuestActionState, formData: FormData): Promise<GuestActionState> {
  const wedding = await getMyWedding(weddingId);
  const name = text(formData.get("name"), GUEST_LIMITS.name);
  if (!name) return { error: "Tên khách không được để trống" };
  const sideRaw = formData.get("side");
  const { count } = await db.guest.updateMany({
    where: { id: guestId, weddingId: wedding.id },
    data: {
      name,
      side: isSide(sideRaw) ? sideRaw : "both",
      group: text(formData.get("group"), GUEST_LIMITS.group),
      phone: text(formData.get("phone"), GUEST_LIMITS.phone),
      note: text(formData.get("note"), GUEST_LIMITS.note),
    },
  });
  if (!count) return { error: "Không tìm thấy khách" };
  refresh();
  return { ok: true, message: "Đã lưu" };
}

const cleanIds = (ids: string[]) => ids.filter((x) => typeof x === "string").slice(0, GUEST_LIMITS.perWedding);

/** Đánh dấu đã gửi / chưa gửi (gọi sau khi chủ thiệp sao chép hoặc chia sẻ lời mời) */
export async function markGuestsSent(weddingId: string, ids: string[], sent: boolean) {
  const wedding = await getMyWedding(weddingId);
  await db.guest.updateMany({
    where: { id: { in: cleanIds(ids) }, weddingId: wedding.id, ...(sent ? { sentAt: null } : {}) },
    data: { sentAt: sent ? new Date() : null },
  });
  refresh();
}

export async function deleteGuests(weddingId: string, ids: string[]) {
  const wedding = await getMyWedding(weddingId);
  await db.guest.deleteMany({ where: { id: { in: cleanIds(ids) }, weddingId: wedding.id } });
  refresh();
}


export type SmartGuestInput = {
  name: string;
  group?: string;
  phone?: string;
  side?: string;
  note?: string;
};

/** Nhập danh sách khách đã phân tích từ Google Sheets, Google Docs, Excel hoặc Word */
export async function addSmartGuests(
  weddingId: string,
  items: SmartGuestInput[],
  defaultGroup?: string | null,
  defaultSide?: string,
): Promise<GuestActionState> {
  return stateIn(await getSiteLang(), await addSmartGuestsIn(weddingId, items, defaultGroup, defaultSide));
}

async function addSmartGuestsIn(
  weddingId: string,
  items: SmartGuestInput[],
  defaultGroup?: string | null,
  defaultSide?: string,
): Promise<GuestActionState> {
  const wedding = await getMyWedding(weddingId);
  if (!Array.isArray(items) || items.length === 0) {
    return { error: "Không có khách nào hợp lệ để thêm" };
  }

  const fallbackSide = isSide(defaultSide) ? defaultSide : "both";
  const fallbackGroup = (defaultGroup ?? "").trim().slice(0, GUEST_LIMITS.group) || null;

  const existing = await db.guest.findMany({ where: { weddingId: wedding.id }, select: { name: true } });
  if (existing.length >= GUEST_LIMITS.perWedding) {
    return {
      error: both(
        `Danh sách đã đủ ${GUEST_LIMITS.perWedding} khách`,
        `The list already has ${GUEST_LIMITS.perWedding} guests`,
      ),
    };
  }

  const seen = new Set(existing.map((g) => nameKey(g.name)));
  const rows: {
    weddingId: string;
    token: string;
    name: string;
    side: string;
    group: string | null;
    phone: string | null;
    note: string | null;
  }[] = [];

  for (const item of items.slice(0, GUEST_LIMITS.perPaste)) {
    const cleanName = String(item.name ?? "").trim().slice(0, GUEST_LIMITS.name);
    if (!cleanName) continue;
    const k = nameKey(cleanName);
    if (seen.has(k)) continue;
    seen.add(k);

    rows.push({
      weddingId: wedding.id,
      token: newToken(),
      name: cleanName,
      side: item.side && isSide(item.side) ? item.side : fallbackSide,
      group: (item.group ?? "").trim().slice(0, GUEST_LIMITS.group) || fallbackGroup,
      phone: (item.phone ?? "").replace(/[^\d+]/g, "").slice(0, GUEST_LIMITS.phone) || null,
      note: (item.note ?? "").trim().slice(0, GUEST_LIMITS.note) || null,
    });
  }

  const room = GUEST_LIMITS.perWedding - existing.length;
  const toInsert = rows.slice(0, room);
  const { count } = toInsert.length ? await db.guest.createMany({ data: toInsert, skipDuplicates: true }) : { count: 0 };
  const skipped = items.length - count;

  refresh();
  return {
    ok: true,
    added: count,
    message: both(
      `Đã nhập ${count} khách${skipped > 0 ? ` · bỏ qua ${skipped} dòng trùng hoặc trống` : ""}`,
      `Imported ${count} guest${count === 1 ? "" : "s"}${skipped > 0 ? ` · skipped ${skipped} duplicate or empty row${skipped === 1 ? "" : "s"}` : ""}`,
    ),
  };
}
