import { describe, expect, it } from "vitest";
import { cleanSpan, filmSpan, filmStatus, filmTime, notesSrt, notesText, unsentNotes } from "@/lib/film-rules";

const d = (s: string) => new Date(`2027-01-02T${s}:00Z`);

describe("duyệt phim", () => {
  it("hiện mốc giờ", () => {
    expect(filmTime(0)).toBe("0:00");
    expect(filmTime(75.9)).toBe("1:15");
    expect(filmTime(3725)).toBe("1:02:05");
    expect(filmSpan({ startSec: 5, endSec: 12 })).toBe("0:05 – 0:12");
  });

  it("làm sạch mốc trình duyệt gửi lên", () => {
    expect(cleanSpan(12.34, null, 100)).toEqual({ startSec: 12.3, endSec: null });
    expect(cleanSpan(0, 8, 100)).toEqual({ startSec: 0, endSec: 8 });
    // Ngược hoặc quá ngắn thì thành một mốc
    expect(cleanSpan(20, 10, 100)).toEqual({ startSec: 20, endSec: null });
    expect(cleanSpan(20, 20.2, 100)).toEqual({ startSec: 20, endSec: null });
    // Vượt thời lượng
    expect(cleanSpan(90, 500, 100)).toEqual({ startSec: 90, endSec: 101 });
    for (const bad of [-1, "abc", null, undefined, NaN, Infinity]) expect(cleanSpan(bad, null, 100)).toBeNull();
  });

  it("trạng thái phim theo bản mới nhất", () => {
    const open = { approvedAt: null };
    const todo = { doneAt: null };
    const done = { doneAt: d("10:00") };
    expect(filmStatus(open, undefined)).toBe("EMPTY");
    expect(filmStatus(open, { sentAt: null, notes: [] })).toBe("WAITING");
    expect(filmStatus(open, { sentAt: null, notes: [todo] })).toBe("NOTING");
    expect(filmStatus(open, { sentAt: d("09:00"), notes: [todo, done] })).toBe("CHANGES");
    expect(filmStatus(open, { sentAt: d("09:00"), notes: [done] })).toBe("FIXED");
    expect(filmStatus({ approvedAt: d("11:00") }, { sentAt: null, notes: [todo] })).toBe("APPROVED");
  });

  it("đếm góp ý chưa gửi", () => {
    const notes = [
      { updatedAt: d("08:00"), doneAt: null },
      { updatedAt: d("10:00"), doneAt: null },
      { updatedAt: d("10:00"), doneAt: d("11:00") },
    ];
    expect(unsentNotes(null, notes)).toBe(2);
    expect(unsentNotes(d("09:00"), notes)).toBe(1);
    expect(unsentNotes(d("12:00"), notes)).toBe(0);
  });

  const notes = [
    { startSec: 10, endSec: 20, name: "Lan", body: "Bỏ cảnh\nnày", tag: "cut" },
    { startSec: 3661.5, endSec: null, name: "Minh", body: "Sai tên", tag: null },
    { startSec: 15, endSec: null, name: "Minh", body: "Nhạc to", tag: "music" },
  ];

  it("danh sách chép theo thứ tự thời gian", () => {
    expect(notesText(notes)).toBe("0:10 – 0:20  [Cắt bỏ] Bỏ cảnh này (Lan)\n0:15  [Nhạc, tiếng] Nhạc to (Minh)\n1:01:01  Sai tên (Minh)");
  });

  it("file .srt không có khúc chồng nhau", () => {
    expect(notesSrt(notes)).toBe(
      [
        "1\n00:00:10,000 --> 00:00:15,000\n[Cắt bỏ] Bỏ cảnh này\n",
        "2\n00:00:15,000 --> 00:00:18,000\n[Cắt bỏ] Bỏ cảnh này\n[Nhạc, tiếng] Nhạc to\n",
        "3\n00:00:18,000 --> 00:00:20,000\n[Cắt bỏ] Bỏ cảnh này\n",
        "4\n01:01:01,500 --> 01:01:04,500\nSai tên\n",
      ].join("\n"),
    );
  });
});
