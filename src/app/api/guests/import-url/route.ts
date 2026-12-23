import { getCurrentUser } from "@/lib/dal";
import { parseCsvMatrix, parseDocTextToGuests, parseRowsToGuests } from "@/lib/guest-import";
import { hit } from "@/lib/rate-limit";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";

const NO_ACCESS = "Không đọc được file. Mở file trên Google, bấm Chia sẻ, chọn “Bất kỳ ai có đường liên kết” rồi thử lại.";

/** Tải bản xuất văn bản của file Google; null khi file chưa mở quyền xem cho người có link (Google trả trang đăng nhập) */
async function exportText(url: string) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const text = await res.text();
  return !res.ok || /^\s*<(!doctype )?html/i.test(text) ? null : text;
}

export async function POST(req: Request) {
  const lang = await getSiteLang();
  const fail = (message: string, status = 400) => Response.json({ error: msgIn(lang, message) }, { status });
  try {
    const user = await getCurrentUser();
    if (!user) return fail("Vui lòng đăng nhập lại", 401);
    if (!hit(`guest-import:${user.id}`, 30, 10 * 60_000)) return fail("Bạn thao tác quá nhiều, vui lòng thử lại sau.", 429);

    const body = (await req.json()) as { url?: string };
    const rawUrl = String(body.url ?? "").trim();
    if (!rawUrl) return fail("Vui lòng dán link Google Sheets hoặc Google Docs");

    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    } catch {
      return fail("Đường link không hợp lệ");
    }
    if (url.hostname !== "docs.google.com") return fail("Chỉ hỗ trợ link từ docs.google.com (Google Sheets hoặc Google Docs)");

    const sheetId = url.pathname.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{10,})/)?.[1];
    if (sheetId) {
      const gid = [url.searchParams.get("gid"), url.hash.match(/gid=(\d+)/)?.[1]].find((g) => g && /^\d+$/.test(g));
      const text = await exportText(`https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gid ? `&gid=${gid}` : ""}`);
      if (text === null) return fail(NO_ACCESS);
      return Response.json({ ok: true, source: "sheets", guests: parseRowsToGuests(parseCsvMatrix(text)) });
    }

    const docId = url.pathname.match(/\/document\/(?:u\/\d+\/)?d\/([\w-]{10,})/)?.[1];
    if (docId) {
      const text = await exportText(`https://docs.google.com/document/d/${docId}/export?format=txt`);
      if (text === null) return fail(NO_ACCESS);
      return Response.json({ ok: true, source: "docs", guests: parseDocTextToGuests(text) });
    }

    return fail("Link này không phải Google Sheets hoặc Google Docs. Hãy mở file rồi sao chép link trên thanh địa chỉ.");
  } catch (err) {
    console.error(err);
    return fail("Không đọc được file từ Google, vui lòng thử lại", 502);
  }
}
