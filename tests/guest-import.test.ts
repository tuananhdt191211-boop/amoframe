import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { parseCsvMatrix, parseOfficeFile, parseRowsToGuests } from "@/lib/guest-import";

async function xlsx(sheet: string, strings: string[] = []) {
  const zip = new JSZip();
  zip.file("xl/worksheets/sheet1.xml", `<worksheet><cols><col min="1"/></cols><sheetData>${sheet}</sheetData></worksheet>`);
  zip.file("xl/sharedStrings.xml", `<sst>${strings.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`);
  return new File([await zip.generateAsync({ type: "arraybuffer" })], "khach.xlsx");
}

async function docx(body: string) {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document><w:body>${body}</w:body></w:document>`);
  return new File([await zip.generateAsync({ type: "arraybuffer" })], "khach.docx");
}

describe("nhập khách từ bảng", () => {
  it("bỏ dòng tựa phía trên, nhận đúng cột theo tiêu đề", () => {
    const out = parseRowsToGuests([
      ["DANH SÁCH KHÁCH MỜI", "", ""],
      ["STT", "Khách của", "Tên khách mời", "Nhóm", "Số điện thoại", "Ghi chú"],
      ["1", "Nhà gái", "Chị Lan", "Đồng nghiệp", "0901 234 567", "Ăn chay"],
    ]);
    expect(out).toEqual([{ name: "Chị Lan", group: "Đồng nghiệp", phone: "0901234567", side: "bride", note: "Ăn chay" }]);
  });

  it("không có tiêu đề: tự nhận số điện thoại, bên và nhóm", () => {
    expect(parseRowsToGuests([["1", "Anh Nam", "0912345678", "nhà trai", "Bạn đại học"]])).toEqual([
      { name: "Anh Nam", phone: "0912345678", side: "groom", group: "Bạn đại học" },
    ]);
  });

  it("CSV ngăn bằng dấu chấm phẩy (Excel tiếng Việt) và dấu phẩy trong ngoặc kép", () => {
    expect(parseCsvMatrix('\uFEFFTên;Nhóm\r\n"Nam, Lan";Họ hàng')).toEqual([["Tên", "Nhóm"], ["Nam, Lan", "Họ hàng"]]);
    expect(parseCsvMatrix('Tên,Nhóm\n"Nam, Lan",Họ hàng')).toEqual([["Tên", "Nhóm"], ["Nam, Lan", "Họ hàng"]]);
  });
});

describe("nhập khách từ file", () => {
  it("Excel: ô trống có định dạng không nuốt ô kế bên, số điện thoại được trả lại số 0 đầu", async () => {
    const file = await xlsx(
      `<row r="1"/><row r="2"><c r="A2" s="1"/><c r="B2" t="s"><v>0</v></c><c r="C2" t="s"><v>1</v></c></row>` +
        `<row r="3"><c r="A3" s="1"/><c r="B3" t="s"><v>2</v></c><c r="C3"><v>912345678</v></c></row>`,
      ["Tên khách", "SĐT", "Anh Tú &amp; chị Mai"],
    );
    expect(await parseOfficeFile(file)).toEqual([{ name: "Anh Tú & chị Mai", phone: "0912345678" }]);
  });

  it("Word: đọc bảng, hoặc từng dòng khi không có bảng", async () => {
    const cell = (t: string) => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
    const table = await docx(`<w:tbl><w:tr>${cell("Tên")}${cell("Nhóm")}</w:tr><w:tr>${cell("Bác Hùng")}${cell("Họ hàng")}</w:tr></w:tbl>`);
    expect(await parseOfficeFile(table)).toEqual([{ name: "Bác Hùng", group: "Họ hàng" }]);
    const lines = await docx(`<w:p><w:r><w:t>1. Cô Ba</w:t></w:r></w:p><w:p><w:r><w:t>2. Chú Tư</w:t></w:r></w:p>`);
    expect((await parseOfficeFile(lines)).map((g) => g.name)).toEqual(["Cô Ba", "Chú Tư"]);
  });
});
