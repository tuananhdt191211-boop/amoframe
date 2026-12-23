import { describe, expect, it } from "vitest";
import { eventsFor, extraEventsToForm } from "@/lib/events";
import { latestRsvps, peopleByEvent, phoneKey, rsvpClosed, rsvpClosedWhy, rsvpClosesAt, rsvpKey } from "@/lib/rsvp";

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

describe("chủ thiệp tự chốt danh sách khách", () => {
  const w = wedding(at("2027-03-01T11:00:00"));
  const until = at("2027-02-20T23:59:59.999");

  it("đóng sau hạn đã đặt, còn trong hạn thì vẫn nhận", () => {
    expect(rsvpClosedWhy({ ...w, rsvpUntil: until }, at("2027-02-20T20:00:00").getTime())).toBeNull();
    expect(rsvpClosedWhy({ ...w, rsvpUntil: until }, at("2027-02-21T00:00:00").getTime())).toBe("early");
  });

  it("qua ngày cưới thì báo lễ đã diễn ra, hạn đặt muộn hơn ngày cưới không kéo dài thêm", () => {
    expect(rsvpClosedWhy({ ...w, rsvpUntil: until }, at("2027-03-02T00:00:00").getTime())).toBe("past");
    expect(rsvpClosesAt({ ...w, rsvpUntil: at("2027-04-01T00:00:00") })).toEqual(rsvpClosesAt(w));
  });
});

describe("khách dự lễ nào", () => {
  const extra = (title: string, day: string, id?: string) => ({ ...(id ? { id } : {}), title, date: at(`${day}T09:00:00`).toISOString(), venueName: "", venueAddress: "", side: "both" });
  const list = (extras: unknown) => eventsFor(wedding(at("2027-03-01T11:00:00"), extras)).list;

  it("đếm người theo từng lễ; người chưa rõ lễ đếm riêng, người không đến không tính", () => {
    const events = list([extra("Lễ Vu Quy", "2027-02-27", "eab")]);
    const out = peopleByEvent(events, [
      { attendance: "ATTENDING", guestCount: 2, events: ["main", "eab"] },
      { attendance: "ATTENDING", guestCount: 3, events: ["eab"] },
      { attendance: "ATTENDING", guestCount: 4, events: [] },
      { attendance: "ATTENDING", guestCount: 1, events: ["le-da-xoa"] },
      { attendance: "MAYBE", guestCount: 5, events: ["main"] },
      { attendance: "DECLINED", guestCount: 0, events: [] },
    ]);
    expect(out.events.map((e) => [e.event.id, e.people])).toEqual([["eab", 5], ["main", 2]]);
    expect(out.unknown).toBe(5);
  });

  it("lễ cũ chưa có mã được mã theo vị trí; mã đã lưu giữ nguyên khi xóa lễ đứng trước", () => {
    expect(list([extra("A", "2027-02-01"), extra("B", "2027-02-02")]).map((e) => e.id)).toEqual(["x0", "x1", "main"]);
    expect(list([extra("B", "2027-02-02", "x1")]).map((e) => e.id)).toEqual(["x1", "main"]);
  });

  it("form chỉ mang mã đã lưu, để bản nháp cũ trong trình duyệt không bị coi là lệch", () => {
    expect(JSON.parse(extraEventsToForm([extra("A", "2027-02-01")]))[0]).not.toHaveProperty("id");
    expect(JSON.parse(extraEventsToForm([extra("A", "2027-02-01", "eab")]))[0].id).toBe("eab");
  });
});
