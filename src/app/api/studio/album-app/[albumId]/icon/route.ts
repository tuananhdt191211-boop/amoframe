import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { albumAppInfo } from "@/lib/album-app";
import { getFile } from "@/lib/storage";

const SIZES = new Set([180, 192, 512]);

/**
 * Biểu tượng app của album: ảnh đại diện studio cắt vuông (maskable: thu nhỏ vào vùng an toàn 80% trên nền trắng).
 * Studio chưa có ảnh đại diện thì dùng biểu tượng của trang.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/studio/album-app/[albumId]/icon">) {
  const { albumId } = await ctx.params;
  const url = new URL(req.url);
  const size = Number(url.searchParams.get("s"));
  const maskable = url.searchParams.get("m") === "1";
  if (!SIZES.has(size)) return new Response("Bad size", { status: 400 });
  const a = await albumAppInfo(albumId);
  if (!a) return new Response("Not Found", { status: 404 });

  const src =
    (a.avatarKey && (await getFile(a.avatarKey))) ||
    (await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "public/app/thiep-512.png")));
  const inner = maskable ? Math.round(size * 0.72) : size;
  let img = sharp(src).resize(inner, inner, { fit: "cover", position: "attention" });
  if (maskable) {
    const pad = Math.floor((size - inner) / 2);
    img = sharp(await img.png().toBuffer()).extend({ top: pad, bottom: size - inner - pad, left: pad, right: size - inner - pad, background: "#ffffff" });
  } else {
    // iPhone tự bo góc; nền trắng thay cho phần trong suốt (iOS tô đen)
    img = img.flatten({ background: "#ffffff" });
  }
  const png = await img.png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
  });
}
