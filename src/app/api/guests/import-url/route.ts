import { getCurrentUser } from "@/lib/dal";
import { parseCsvMatrix, parseDocTextToGuests, parseRowsToGuests } from "@/lib/guest-import";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return Response.json({ error: msgIn(await getSiteLang(), "Vui lòng đăng nhập lại") }, { status: 401 });
    }

    const body = (await req.json()) as { url?: string };
    const rawUrl = String(body.url ?? "").trim();
    if (!rawUrl) {
      return Response.json({ error: "Vui lòng dán link Google Sheets hoặc Google Docs" }, { status: 400 });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return Response.json({ error: "Đường link không hợp lệ" }, { status: 400 });
    }

    if (parsedUrl.hostname !== "docs.google.com") {
      return Response.json(
        { error: "Chỉ hỗ trợ link từ docs.google.com (Google Sheets hoặc Google Docs)" },
        { status: 400 },
      );
    }

    const sheetMatch = parsedUrl.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    const docMatch = parsedUrl.pathname.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);

    if (sheetMatch) {
      const sheetId = sheetMatch[1];
      const gid =
        parsedUrl.searchParams.get("gid") ||
        parsedUrl.hash.match(/gid=(\d+)/)?.[1] ||
        "";
      const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
      const res = await fetch(exportUrl, { cache: "no-store" });
      const text = await res.text();

      if (!res.ok || /^\s*<!doctype html/i.test(text) || /^\s*<html/i.test(text)) {
        return Response.json(
          {
            error:
              "Không đọc được Google Sheet. Hãy mở file → bấm Chia sẻ → chọn 'Bất kỳ ai có đường liên kết' (Người xem) rồi thử lại.",
          },
          { status: 400 },
        );
      }

      const guests = parseRowsToGuests(parseCsvMatrix(text));
      return Response.json({ ok: true, source: "sheets", guests });
    }

    if (docMatch) {
      const docId = docMatch[1];
      const exportUrl = `https://docs.google.com/document/d/${docId}/export?format=txt`;
      const res = await fetch(exportUrl, { cache: "no-store" });
      const text = await res.text();

      if (!res.ok || /^\s*<!doctype html/i.test(text) || /^\s*<html/i.test(text)) {
        return Response.json(
          {
            error:
              "Không đọc được Google Docs. Hãy mở file → bấm Chia sẻ → chọn 'Bất kỳ ai có đường liên kết' (Người xem) rồi thử lại.",
          },
          { status: 400 },
        );
      }

      const guests = parseDocTextToGuests(text);
      return Response.json({ ok: true, source: "docs", guests });
    }

    return Response.json(
      { error: "Link không đúng định dạng Google Sheets (/spreadsheets/d/...) hoặc Google Docs (/document/d/...)" },
      { status: 400 },
    );
  } catch (err) {
    console.error(err);
    return Response.json({ error: msgIn(await getSiteLang(), "Có lỗi xảy ra, vui lòng thử lại") }, { status: 500 });
  }
}
