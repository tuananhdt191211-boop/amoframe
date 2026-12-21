import { describe, expect, it } from "vitest";
import { latestRsvps, phoneKey, rsvpClosed, rsvpClosesAt, rsvpKey } from "@/lib/rsvp";

const at = (s: string) => new Date(`${s}+07:00`);
const wedding = (eventDate: Date, extraEvents: unknown = null) => ({
  eventTitle: "Lễ thành hôn",
  eventDate,
  venueName: "",
  venueAddress: "",
  mapUrl: null,
  eventSide: "both",
  extraEvents,
});

describe("đóng xác nhận tham dự sau ngày cưới", () => {
  const w = wedding(at("2027-03-01T11:00:00"));

  it("đóng lúc 23:59:59 giờ Việt Nam của ngày cưới", () => {
    expect(rsvpClosesAt(w).toISOString()).toBe(at("2027-03-01T23:59:59.999").toISOString());
  });

  it("khách vẫn trả lời được trong chính ngày cưới, kể cả sau giờ lễ", () => {
    expect(rsvpClosed(w, at("2027-03-01T20:00:00").getTime())).toBe(false);
    expect(rsvpClosed(w, at("2027-03-01T23:59:00").getTime())).toBe(false);
  });

  it("sang ngày hôm sau thì đóng", () => {
    expect(rsvpClosed(w, at("2027-03-02T00:00:00").getTime())).toBe(true);
  });

  it("lễ đặt sát nửa đêm (giờ UTC đã sang ngày khác) vẫn tính theo ngày Việt Nam", () => {
    const late = wedding(at("2027-03-01T06:30:00")); // 23:30 UTC ngày 28/02
    expect(rsvpClosesAt(late).toISOString()).toBe(at("2027-03-01T23:59:59.999").toISOString());
  });

  it("nhiều lễ: tính theo lễ muộn nhất", () => {
    const multi = wedding(at("2027-03-01T11:00:00"), [
      { title: "Lễ vu quy", date: at("2027-02-27T09:00:00").toISOString(), venueName: "", venueAddress: "", side: "nha-gai" },
      { title: "Tiệc nhà trai", date: at("2027-03-03T18:00:00").toISOString(), venueName: "", venueAddress: "", side: "nha-trai" },
    ]);
    expect(rsvpClosesAt(multi).toISOString()).toBe(at("2027-03-03T23:59:59.999").toISOString());
    expect(rsvpClosed(multi, at("2027-03-02T10:00:00").getTime())).toBe(false);
  });
});

describe("một khách một câu trả lời", () => {
  it("số điện thoại +84 / 84 / có dấu cách là cùng một số", () => {
    expect(phoneKey("+84 912 345 678")).toBe("0912345678");
    expect(phoneKey("84912345678")).toBe("0912345678");
    expect(phoneKey("0912.345.678")).toBe("0912345678");
  });

  it("ưu tiên mã khách, rồi số điện thoại, rồi tên", () => {
    expect(rsvpKey({ guestId: "g1", phone: "0912345678", name: "An" })).toBe("g:g1");
    expect(rsvpKey({ guestId: null, phone: "0912345678", name: "An" })).toBe("p:0912345678");
    expect(rsvpKey({ guestId: null, phone: "12", name: "An" })).toMatch(/^n:/);
  });

  it("tên khác dấu / hoa thường là cùng một khách", () => {
    expect(rsvpKey({ guestId: null, phone: null, name: "Nguyễn Văn An" })).toBe(rsvpKey({ guestId: null, phone: null, name: "nguyen van  AN" }));
  });

  it("giữ câu trả lời mới nhất và đếm số lần gửi", () => {
    const rows = [
      { guestId: null, phone: "0912345678", name: "An", attending: true, createdAt: new Date(1000) },
      { guestId: null, phone: "+84912345678", name: "An", attending: false, createdAt: new Date(3000) },
      { guestId: null, phone: null, name: "Bình", attending: true, createdAt: new Date(2000) },
    ];
    const out = latestRsvps(rows);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ name: "An", attending: false, times: 2 });
    expect(out[1]).toMatchObject({ name: "Bình", times: 1 });
  });
});
