import "server-only";
import { isDayKey, parseMoney } from "./booking";
import { db } from "./db";
import { LEDGER_LIMITS, isCategory, isLedgerKind } from "./studio-finance-rules";
import { invalid, type FormState } from "./validation";

/** Ghi một khoản thu / chi của Studio `profile` (đã kiểm tra quyền); dùng chung cho form web và API của app */
export async function saveLedgerFor(profile: { id: string }, raw: Record<string, string>): Promise<FormState> {
  const errors: Record<string, string[]> = {};
  const kind = isLedgerKind(raw.kind) ? raw.kind : null;
  if (!kind) errors.kind = ["Chọn thu hoặc chi"];
  const amount = parseMoney(raw.amountVnd);
  if (amount == null || Number.isNaN(amount) || amount <= 0) errors.amountVnd = ["Nhập số tiền, gõ kiểu 500000, 500k hoặc 2tr"];
  else if (amount > LEDGER_LIMITS.maxAmount) errors.amountVnd = ["Số tiền quá lớn"];
  if (kind && !isCategory(kind, raw.category)) errors.category = ["Chọn hạng mục"];
  if (!isDayKey(raw.day)) errors.day = ["Chọn ngày"];
  if (Object.keys(errors).length) return invalid(errors, raw);

  const clientId = raw.clientId?.trim() || null;
  if (clientId && !(await db.studioClient.count({ where: { id: clientId, profileId: profile.id } }))) return invalid({ clientId: ["Không tìm thấy khách"] }, raw);
  await db.studioLedger.create({
    data: { profileId: profile.id, kind: kind!, amountVnd: amount!, category: raw.category, day: raw.day, note: (raw.note ?? "").replace(/\r\n/g, "\n").trim().slice(0, LEDGER_LIMITS.note) || null, clientId },
  });
  return { ok: true, message: kind === "in" ? "Đã ghi khoản thu" : "Đã ghi khoản chi" };
}
