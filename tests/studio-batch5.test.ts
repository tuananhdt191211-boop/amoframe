import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined }) }));

import { albumAccess } from "@/lib/studio-access";
import { checklistLines, appointmentOpen, isEmail, mapsUrl } from "@/lib/appointment-rules";
import { daysLeft, expiryFromDay, expiryStages, isAlbumExpired, lastOpenDay, parseExpiry } from "@/lib/studio-expiry";
import { changePct, csvCell, reportYears, toCsv, yearReport, type ReportEntry } from "@/lib/studio-report";
import { wmPlacement, wmSettings, wmWidth } from "@/lib/studio-watermark";

const DAY = 86_400_000;

describe("đóng logo", () => {
  it("cài đặt sai / cũ về giá trị hợp lệ", () => {
    expect(wmSettings({})).toEqual({ position: "se", scale: 22, opacity: 100 });
    expect(wmSettings({ watermarkPosition: "xx", watermarkScale: 99, watermarkOpacity: 1 })).toEqual({ position: "se", scale: 40, opacity: 20 });
    expect(wmSettings({ watermarkPosition: "c", watermarkScale: 15.4, watermarkOpacity: 55 })).toEqual({ position: "c", scale: 15, opacity: 55 });
  });

  it("logo không nhỏ hơn 120px và không rộng hơn ảnh", () => {
    expect(wmWidth(1800, 22)).toBe(396);
    expect(wmWidth(400, 10)).toBe(120);
    expect(wmWidth(100, 10)).toBe(100);
  });

  it("9 vị trí cách mép 3% cạnh ngắn, không tràn ra ngoài", () => {
    // ảnh 1800×1200: lề 36px
    expect(wmPlacement(1800, 1200, 400, 100, "se")).toEqual({ left: 1364, top: 1064 });
    expect(wmPlacement(1800, 1200, 400, 100, "nw")).toEqual({ left: 36, top: 36 });
    expect(wmPlacement(1800, 1200, 400, 100, "c")).toEqual({ left: 700, top: 550 });
    expect(wmPlacement(1800, 1200, 400, 100, "n")).toEqual({ left: 700, top: 36 });
    expect(wmPlacement(1800, 1200, 400, 100, "w")).toEqual({ left: 36, top: 550 });
    expect(wmPlacement(1800, 1200, 400, 100, "s")).toEqual({ left: 700, top: 1064 });
    expect(wmPlacement(300, 200, 300, 50, "e")).toEqual({ left: 0, top: 75 });
  });
});

describe("hạn bàn giao album", () => {
  it("ngày cuối còn mở ↔ thời điểm khóa (00:00 hôm sau giờ VN)", () => {
    const at = expiryFromDay("2027-01-31")!;
    expect(at.toISOString()).toBe("2027-01-31T17:00:00.000Z");
    expect(lastOpenDay(at)).toBe("2027-01-31");
    expect(expiryFromDay("2027-13-01")).toBeNull();
    expect(expiryFromDay("hôm nay")).toBeNull();
  });

  it("còn mấy ngày / đã khóa", () => {
    const at = expiryFromDay("2027-01-31")!;
    expect(daysLeft(null)).toBeNull();
    expect(daysLeft(at, at.getTime() - 3 * 3600_000)).toBe(1); // 21:00 ngày cuối
    expect(daysLeft(at, at.getTime() - 7 * DAY)).toBe(7);
    expect(daysLeft(at, at.getTime())).toBe(0);
    expect(isAlbumExpired(at, at.getTime() - 1)).toBe(false);
    expect(isAlbumExpired(at, at.getTime())).toBe(true);
    expect(isAlbumExpired(null)).toBe(false);
  });

  it("ô nhập: trống = không hạn, ngày đã qua / quá 3 năm bị chặn", () => {
    const now = Date.parse("2027-01-10T05:00:00Z");
    expect(parseExpiry("", now)).toEqual({ ok: true, value: null });
    expect(parseExpiry("2027-01-10", now)).toEqual({ ok: true, value: expiryFromDay("2027-01-10") });
    expect(parseExpiry("2027-01-09", now).ok).toBe(false);
    expect(parseExpiry("2031-01-01", now).ok).toBe(false);
    expect(parseExpiry("abc", now).ok).toBe(false);
  });

  it("mốc nhắc lúc cron 20:00: khách 7 ngày / 1 ngày, thợ 3 ngày, vừa khóa", () => {
    const at = expiryFromDay("2027-01-31")!;
    const cron = (daysBefore: number) => at.getTime() - daysBefore * DAY - 4 * 3600_000; // 20:00 giờ VN
    expect(expiryStages(at, cron(7))).toEqual(["client7"]);
    expect(expiryStages(at, cron(3))).toEqual(["owner3"]);
    expect(expiryStages(at, cron(1))).toEqual(["client1"]);
    expect(expiryStages(at, cron(0))).toEqual(["client1"]); // tối ngày cuối: cùng khóa, PushLog không gửi lại
    expect(expiryStages(at, cron(-1))).toEqual(["locked"]);
    expect(expiryStages(at, cron(5))).toEqual([]);
    expect(expiryStages(at, cron(-3))).toEqual([]);
  });

  it("khách không mở được album quá hạn, chủ vẫn mở", async () => {
    const album = { id: "a1", visibility: "PUBLIC" as const, expiresAt: new Date(Date.now() - 1000), profile: { userId: "chu", isPublic: true, user: { blockedAt: null } } };
    expect(await albumAccess(album, null)).toEqual({ canView: false, isOwner: false, canManage: false, expired: true });
    expect((await albumAccess(album, { id: "chu", role: "USER", permissions: [] })).canView).toBe(true);
    expect((await albumAccess({ ...album, expiresAt: new Date(Date.now() + DAY) }, null)).canView).toBe(true);
  });
});

describe("link lịch hẹn", () => {
  it("danh sách chuẩn bị: bỏ gạch đầu dòng, dòng trống, giới hạn dòng", () => {
    expect(checklistLines("- Mang áo dài\n\n• Đến sớm 15 phút\n2) Sạc pin  ")).toEqual(["Mang áo dài", "Đến sớm 15 phút", "Sạc pin"]);
    expect(checklistLines(null)).toEqual([]);
    expect(checklistLines(Array.from({ length: 30 }, (_, i) => `Việc ${i}`).join("\n"))).toHaveLength(15);
  });

  it("còn xác nhận / dời được khi chưa hủy, chưa xong, chưa qua giờ", () => {
    const end = new Date(Date.now() + 3600_000);
    expect(appointmentOpen({ status: "CONFIRMED", endAt: end })).toBe(true);
    expect(appointmentOpen({ status: "REQUEST", endAt: end })).toBe(true);
    expect(appointmentOpen({ status: "CANCELLED", endAt: end })).toBe(false);
    expect(appointmentOpen({ status: "CONFIRMED", endAt: new Date(Date.now() - 1) })).toBe(false);
  });

  it("email và bản đồ", () => {
    expect(isEmail("lan@gmail.com")).toBe(true);
    expect(isEmail("lan@gmail")).toBe(false);
    expect(mapsUrl("Nhà hàng Riverside, Q.7")).toBe("https://www.google.com/maps/search/?api=1&query=Nh%C3%A0%20h%C3%A0ng%20Riverside%2C%20Q.7");
  });
});

describe("báo cáo năm và CSV", () => {
  const e = (month: string, kind: "in" | "out", amount: number, extra: Partial<ReportEntry> = {}): ReportEntry => ({
    source: "ledger",
    kind,
    amount,
    day: `${month}-05`,
    month,
    label: "",
    category: kind === "in" ? "show" : "staff",
    client: null,
    ...extra,
  });
  const lan = { id: "c1", name: "Lan" };
  const entries = [
    e("2026-01", "in", 5_000_000, { source: "payment", client: lan }),
    e("2026-02", "in", 2_000_000, { source: "deposit", client: lan }),
    e("2026-05", "in", 300_000, { source: "print", client: { id: "c2", name: "Minh" } }),
    e("2026-05", "out", 1_000_000),
    e("2026-11", "out", 500_000, { category: "travel" }),
    e("2025-03", "in", 4_000_000),
  ];

  it("cộng theo quý, tháng, nguồn thu, hạng mục chi và khách", () => {
    const r = yearReport(entries, 2026);
    expect(r.total).toEqual({ in: 7_300_000, out: 1_500_000, profit: 5_800_000 });
    expect(r.quarters.map((q) => q.profit)).toEqual([7_000_000, -700_000, 0, -500_000]);
    expect(r.months[4]).toEqual({ month: "2026-05", in: 300_000, out: 1_000_000, profit: -700_000 });
    expect(r.incomeBy.map((g) => [g.key, g.amount])).toEqual([["payment", 5_000_000], ["deposit", 2_000_000], ["print", 300_000]]);
    expect(r.expenseBy.map((g) => g.key)).toEqual(["out:staff", "out:travel"]);
    expect(r.topClients.map((c) => [c.label, c.amount, c.count])).toEqual([["Lan", 7_000_000, 2], ["Minh", 300_000, 1]]);
    expect(yearReport(entries, 2025).total.in).toBe(4_000_000);
  });

  it("năm có dữ liệu và % so với năm trước", () => {
    expect(reportYears(entries, 2026)).toEqual([2026, 2025]);
    expect(reportYears([], 2027)).toEqual([2027]);
    expect(changePct(150, 100)).toBe(50);
    expect(changePct(50, 100)).toBe(-50);
    expect(changePct(10, 0)).toBeNull();
  });

  it("CSV: BOM, ngoặc kép, chặn công thức Excel, số giữ nguyên", () => {
    expect(csvCell('Album "Đà Lạt", 2 cuốn')).toBe('"Album ""Đà Lạt"", 2 cuốn"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1")).toBe("-1");
    expect(csvCell("+84 912 345 678")).toBe("+84 912 345 678");
    expect(csvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(csvCell("-2+3+cmd")).toBe("'-2+3+cmd");
    expect(csvCell(-1500)).toBe("-1500");
    expect(csvCell(null)).toBe("");
    expect(csvCell("dòng 1\r\ndòng 2")).toBe('"dòng 1\ndòng 2"');
    expect(toCsv(["Tên", "Tiền"], [["Lan", 5000]])).toBe("\uFEFFTên,Tiền\r\nLan,5000\r\n");
  });
});
