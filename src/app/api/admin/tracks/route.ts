import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { titleFromFilename } from "@/lib/tracks";
import { UploadError, saveLibraryTrack } from "@/lib/uploads";

/** Admin thêm một bài vào kho nhạc chung (mỗi request một file; tên bài lấy từ tên file, sửa sau ở /admin/music) */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!hasPermission(user, "music:manage")) return Response.json({ error: "Không có quyền" }, { status: 403 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new UploadError("Thiếu file nhạc");
    const category = String(form.get("category") ?? "").trim().slice(0, 60) || null;
    const track = await saveLibraryTrack(file, { title: titleFromFilename(file.name), category });
    return Response.json({ ok: true, id: track.id });
  } catch (err) {
    if (err instanceof UploadError) return Response.json({ error: err.message }, { status: err.status });
    console.error(err);
    return Response.json({ error: "Có lỗi xảy ra, vui lòng thử lại" }, { status: 500 });
  }
}
