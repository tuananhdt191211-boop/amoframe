import JSZip from "jszip";
import { isSide, type Side } from "@/lib/events";
import { GUEST_LIMITS, nameKey } from "@/lib/guests";

export type SmartParsedGuest = {
  name: string;
  group?: string;
  phone?: string;
  side?: Side;
  note?: string;
};

const PHONE_RE = /^\+?[\d\s.\-()]{8,20}$/;

function cleanPhone(raw: string): string | undefined {
  let digits = raw.replace(/[^\d+]/g, "");
  // Excel lưu số điện thoại dạng số nên mất số 0 đầu: 912345678 → 0912345678
  if (/^[35789]\d{8}$/.test(digits)) digits = `0${digits}`;
  return digits.length >= 8 ? digits.slice(0, GUEST_LIMITS.phone) : undefined;
}

function parseSideValue(raw: string): Side | undefined {
  const k = nameKey(raw);
  if (!k) return undefined;
  if (isSide(k)) return k;
  if (k.includes("trai") || k.includes("groom") || k.includes("chu re")) return "groom";
  if (k.includes("gai") || k.includes("bride") || k.includes("co dau")) return "bride";
  if (k.includes("chung") || k.includes("hai") || k.includes("both")) return "both";
  return undefined;
}

function isHeaderWord(s: string): boolean {
  const k = nameKey(s);
  return /^(stt|no|#|ten|ho ten|ho va ten|khach|khach moi|ten khach|name|guest|guest name|full name)$/.test(k);
}

/** Excel tiếng Việt xuất CSV ngăn cột bằng ";", bản tiếng Anh bằng ",": lấy dấu xuất hiện nhiều nhất ở dòng đầu (ngoài ngoặc kép) */
function csvDelimiter(text: string): string {
  const line = text.replace(/"[^"]*"/g, "").split(/\r?\n/).find((l) => l.trim()) ?? "";
  const count = (d: string) => line.split(d).length - 1;
  return [",", ";", "\t"].reduce((best, d) => (count(d) > count(best) ? d : best));
}

/** Đọc nội dung CSV chuẩn RFC-4180 (hỗ trợ ô có dấu phẩy và xuống dòng trong ngoặc kép) */
export function parseCsvMatrix(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const text = csv.replace(/^\uFEFF/, "");
  const delimiter = csvDelimiter(text);

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.length > 0));
}

/** Chuyển bảng 2 chiều (từ Google Sheets, Excel, CSV, bảng Word) thành danh sách khách thông minh */
export function parseRowsToGuests(rows: string[][]): SmartParsedGuest[] {
  if (!rows.length) return [];

  let startRow = 0;
  let colName = -1;
  let colGroup = -1;
  let colPhone = -1;
  let colSide = -1;
  let colNote = -1;
  let colFb = -1;

  // Nhận diện dòng tiêu đề nếu có
  // Trên dòng tiêu đề hay có vài dòng tựa ("DANH SÁCH KHÁCH MỜI"), nên tìm trong 10 dòng đầu: dòng có từ 2 ô là tên cột
  const isHeaderCell = (h: string) =>
    /^(stt|ten|ho ten|ho va ten|khach|khach moi|ten khach( moi)?|name|guest|guest name|full name|nhom( khach)?|group|sdt|so dien thoai|dien thoai|phone( number)?|zalo|ben|nha|side|ghi chu|note)$/.test(h);
  const keysOf = (row: string[] | undefined) => (row ?? []).map((c) => nameKey(c ?? ""));
  let headerRow = rows.slice(0, 10).findIndex((r) => keysOf(r).filter(isHeaderCell).length >= 2);
  if (headerRow < 0 && keysOf(rows[0]).some(isHeaderCell)) headerRow = 0;
  const first = keysOf(rows[headerRow]);
  const hasHeader = headerRow >= 0;

  if (hasHeader) {
    startRow = headerRow + 1;
    // Ưu tiên cột ghi rõ "tên"; "khách" có thể là "Khách của" (bên nào) hay "Số khách"
    colName = first.findIndex((h) => /(^| )(ten|name)( |$)/.test(h) && !/nhom|group/.test(h));
    if (colName < 0) colName = first.findIndex((h) => /^(khach|khach moi|guest|guests)$/.test(h));
    first.forEach((h, idx) => {
      if (idx === colName) return;
      if (colGroup < 0 && /(nhom|group|quan he|relation)/.test(h)) colGroup = idx;
      else if (colPhone < 0 && /(sdt|dien thoai|phone|tel|zalo|mobile)/.test(h)) colPhone = idx;
      else if (colSide < 0 && /(^| )(ben|nha|side|family)( |$)|^khach cua$/.test(h)) colSide = idx;
      else if (colFb < 0 && /(facebook|messenger|fb|link fb)/.test(h)) colFb = idx;
      else if (colNote < 0 && /(ghi chu|note|remark)/.test(h)) colNote = idx;
    });
  }

  const out: SmartParsedGuest[] = [];
  for (let r = startRow; r < rows.length; r++) {
    const cols = rows[r];
    if (!cols.some(Boolean)) continue;

    if (hasHeader && colName >= 0) {
      const rawName = (cols[colName] ?? "").replace(/^(\d{1,4}[.)]\s*|[-•*]\s+)/, "").trim();
      if (!rawName || isHeaderWord(rawName)) continue;
      const g: SmartParsedGuest = { name: rawName.slice(0, GUEST_LIMITS.name) };
      if (colGroup >= 0 && cols[colGroup]) g.group = cols[colGroup].slice(0, GUEST_LIMITS.group);
      if (colPhone >= 0 && cols[colPhone]) g.phone = cleanPhone(cols[colPhone]);
      if (colSide >= 0 && cols[colSide]) g.side = parseSideValue(cols[colSide]);
      const notes = [colFb >= 0 ? cols[colFb] : "", colNote >= 0 ? cols[colNote] : ""].filter(Boolean).join(" · ");
      if (notes) g.note = notes.slice(0, GUEST_LIMITS.note);
      out.push(g);
    } else {
      // Không có dòng tiêu đề: tự phân loại từng cột theo định dạng nội dung
      const cells = cols.filter(Boolean);
      if (!cells.length) continue;
      // Bỏ qua cột đầu nếu chỉ là số thứ tự (1, 2, 3...)
      let idx = 0;
      if (cells.length > 1 && /^\d{1,4}[.)]?$/.test(cells[0])) idx = 1;
      const rawName = (cells[idx] ?? "").replace(/^(\d{1,4}[.)]\s*|[-•*]\s+)/, "").trim();
      if (!rawName || isHeaderWord(rawName)) continue;

      const g: SmartParsedGuest = { name: rawName.slice(0, GUEST_LIMITS.name) };
      for (const c of cells.slice(idx + 1)) {
        if (!g.phone && PHONE_RE.test(c)) {
          g.phone = cleanPhone(c);
          continue;
        }
        const sideVal = parseSideValue(c);
        if (!g.side && sideVal) {
          g.side = sideVal;
          continue;
        }
        if (/^(https?:\/\/|m\.me\/|fb\.com\/)/i.test(c)) {
          g.note = (g.note ? `${g.note} · ${c}` : c).slice(0, GUEST_LIMITS.note);
          continue;
        }
        if (!g.group) {
          g.group = c.slice(0, GUEST_LIMITS.group);
        } else if (!g.note) {
          g.note = c.slice(0, GUEST_LIMITS.note);
        }
      }
      out.push(g);
    }
  }
  return out;
}

/** Đọc văn bản từ Google Docs hoặc file .txt / .docx */
export function parseDocTextToGuests(text: string): SmartParsedGuest[] {
  const matrix: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const cols = trimmed
      .split(/\t|\s*\|\s*|\s*;\s*|\s+-\s+/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (cols.length) matrix.push(cols);
  }
  return parseRowsToGuests(matrix);
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    // Cuối cùng, để "&amp;lt;" không bị giải mã hai lần
    .replace(/&amp;/g, "&");
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, "").toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

async function parseXlsxBuffer(buf: ArrayBuffer): Promise<SmartParsedGuest[]> {
  const zip = await JSZip.loadAsync(buf);

  // 1. Đọc bảng chuỗi dùng chung (sharedStrings.xml)
  const sharedStrings: string[] = [];
  const ssFile = zip.file("xl/sharedStrings.xml");
  if (ssFile) {
    const ssXml = await ssFile.async("string");
    const siMatches = ssXml.match(/<si[\s>][\s\S]*?<\/si>/g) ?? [];
    for (const si of siMatches) {
      const tMatches = si.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) ?? [];
      const joined = tMatches.map((t) => decodeXml(t.replace(/<[^>]+>/g, ""))).join("");
      sharedStrings.push(joined);
    }
  }

  // 2. Đọc lần lượt các sheet, lấy sheet đầu tiên có khách
  const sheetNames = Object.keys(zip.files)
    .filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(f))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  for (const name of sheetNames) {
    const guests = parseRowsToGuests(sheetMatrix(await zip.file(name)!.async("string"), sharedStrings));
    if (guests.length) return guests;
  }
  return [];
}

function sheetMatrix(sheetXml: string, sharedStrings: string[]): string[][] {
  // Dòng / ô trống có định dạng viết dạng tự đóng (<c r="A1" s="1"/>): phải bắt trước, không thì nuốt luôn ô kế tiếp
  const rowMatches = sheetXml.match(/<row\b[^>]*\/>|<row[\s>][\s\S]*?<\/row>/g) ?? [];
  const matrix: string[][] = [];

  for (const rowXml of rowMatches) {
    const row: string[] = [];
    const cellMatches = rowXml.match(/<c\b[^>]*\/>|<c\b[\s\S]*?<\/c>/g) ?? [];
    for (const cXml of cellMatches) {
      const refMatch = cXml.match(/\br="([A-Z]+\d+)"/i);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : row.length;
      const typeMatch = cXml.match(/\bt="([^"]+)"/);
      const cellType = typeMatch?.[1] ?? "";

      let val = "";
      if (cellType === "inlineStr") {
        const tMatches = cXml.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) ?? [];
        val = tMatches.map((t) => decodeXml(t.replace(/<[^>]+>/g, ""))).join("");
      } else {
        const vMatch = cXml.match(/<v>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? decodeXml(vMatch[1]) : "";
        if (cellType === "s" && rawV !== "") {
          val = sharedStrings[Number(rawV)] ?? "";
        } else {
          val = rawV;
        }
      }
      row[colIdx] = val.trim();
    }
    if (row.some(Boolean)) matrix.push(Array.from(row, (c) => c ?? ""));
  }
  return matrix;
}

async function parseDocxBuffer(buf: ArrayBuffer): Promise<SmartParsedGuest[]> {
  const zip = await JSZip.loadAsync(buf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return [];

  const xml = await docFile.async("string");
  const matrix: string[][] = [];

  // Ưu tiên đọc bảng trong file Word nếu có
  const tables = xml.match(/<w:tbl\b[\s\S]*?<\/w:tbl>/g) ?? [];
  for (const tbl of tables) {
    const trs = tbl.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) ?? [];
    for (const tr of trs) {
      const tcs = tr.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) ?? [];
      const row = tcs.map((tc) => {
        const ts = tc.match(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g) ?? [];
        return ts.map((t) => decodeXml(t.replace(/<[^>]+>/g, ""))).join("").trim();
      });
      if (row.some(Boolean)) matrix.push(row);
    }
  }
  if (matrix.length > 0) return parseRowsToGuests(matrix);

  // Nếu không có bảng, đọc từng đoạn văn bản
  const paras = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  const lines: string[] = [];
  for (const p of paras) {
    const ts = p.match(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g) ?? [];
    const line = ts.map((t) => decodeXml(t.replace(/<[^>]+>/g, ""))).join("").trim();
    if (line) lines.push(line);
  }
  return parseDocTextToGuests(lines.join("\n"));
}

/** Đọc file Excel (.xlsx, .csv) hoặc Word (.docx, .txt) ngay trên trình duyệt */
export async function parseOfficeFile(file: File): Promise<SmartParsedGuest[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv")) {
    return parseRowsToGuests(parseCsvMatrix(await file.text()));
  }
  if (name.endsWith(".txt")) {
    return parseDocTextToGuests(await file.text());
  }
  if (name.endsWith(".xlsx")) {
    return parseXlsxBuffer(await file.arrayBuffer());
  }
  if (name.endsWith(".docx")) {
    return parseDocxBuffer(await file.arrayBuffer());
  }
  throw new Error("Chỉ hỗ trợ file Excel (.xlsx, .csv) hoặc Word (.docx, .txt). Nếu là file .xls/.doc cũ, hãy lưu sang .xlsx/.docx.");
}
