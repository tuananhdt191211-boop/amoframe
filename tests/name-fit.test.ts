import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { nameFit } from "@/templates/name-fit";

describe("cỡ chữ tên cặp đôi", () => {
  const div = (s: string) => Number(/\/ ([\d.]+)\)\)$/.exec(s)![1]);
  it("tên càng dài chữ càng nhỏ, theo tên dài nhất", () => {
    expect(div(nameFit(["Hà", "Nguyễn Hoàng Phương Anh"], "3rem", "10rem"))).toBeGreaterThan(div(nameFit(["Hà", "Minh Khang"], "3rem", "10rem")));
    expect(nameFit(["Thu Hà", "Minh Khang"], "3rem", "10rem")).toBe(nameFit(["Minh Khang", "Thu Hà"], "3rem", "10rem"));
  });
  it("dấu tổ hợp không bị tính thành nhiều chữ", () => {
    expect(nameFit(["Nguyễn Thị Hường".normalize("NFD")], "3rem", "10rem")).toBe(nameFit(["Nguyễn Thị Hường"], "3rem", "10rem"));
  });
  it("tên trống không chia cho 0", () => expect(div(nameFit(["", ""], "3rem", "10rem"))).toBeGreaterThan(1));
});

// Đọc thẳng mã nguồn: các file mẫu nhập next/font, không chạy được trong Vitest
it("bộ Ảnh cưới: 24 mẫu, mỗi cặp màn mở và kiểu bìa đúng một lần, mỗi màn mở một mẫu miễn phí", () => {
  const src = fs.readFileSync("src/templates/catalog-shot.ts", "utf8");
  const rows = [...src.matchAll(/^ {2}\{ id: "[^"]+".*?o: "(\w+)", s: "(\w+)"/gm)];
  expect(rows.length).toBe(24);
  expect(new Set(rows.map((r) => `${r[1]}/${r[2]}`)).size).toBe(24);
  expect(new Set(rows.filter((r) => r[0].includes("free: true")).map((r) => r[1])).size).toBe(4);
});
