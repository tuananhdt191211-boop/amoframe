import { getFile, isValidKey } from "@/lib/storage";

const TYPES: Record<string, string> = {
  webp: "image/webp",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
};

/**
 * Phát file ảnh/nhạc. Khóa file là duy nhất và không bao giờ bị ghi đè nên cache vĩnh viễn.
 * Hỗ trợ Range request (Safari bắt buộc có để phát nhạc).
 * File Creator Studio (studio/…) và ảnh chứng minh nhận trang (claim/…) luôn 403 ở đây: chúng chỉ phát qua
 * /api/studio/** hoặc /api/admin/claim-images/** có kiểm tra quyền.
 */
export async function GET(req: Request, ctx: RouteContext<"/media/[...key]">) {
  const { key: parts } = await ctx.params;
  const key = parts.join("/");
  if (key.startsWith("studio/") || key.startsWith("claim/")) return new Response("Forbidden", { status: 403 });
  // Video Cộng đồng (tới 1GB) không bao giờ đọc cả file vào bộ nhớ ở đây: phát qua /api/cong-dong/videos/{id}
  if (/^feed\/.+\.(mp4|webm|mov)$/.test(key)) return new Response("Not found", { status: 404 });
  if (!isValidKey(key)) return new Response("Not found", { status: 404 });

  const data = await getFile(key);
  if (!data) return new Response("Not found", { status: 404 });

  const headers: Record<string, string> = {
    "Content-Type": TYPES[key.split(".").pop()!],
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
  };

  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range) {
    const size = data.length;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    return new Response(new Uint8Array(data.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Length": String(data.length) } });
}
