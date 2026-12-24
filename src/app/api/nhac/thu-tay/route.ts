import { getLibraryTracks } from "@/lib/music";

/** Kho nhạc chung cho trình soạn thư tay (không cần đăng nhập, chỉ tải khi mở danh sách nhạc) */
export async function GET() {
  const tracks = (await getLibraryTracks()).map(({ id, title, artist, src }) => ({ id, title, artist, src }));
  return Response.json({ tracks }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
