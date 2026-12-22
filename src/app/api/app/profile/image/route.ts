import { POST as upload, DELETE as remove } from "@/app/api/studio/profile/images/route";
import { ApiError, appRoute, appUser } from "@/lib/app-api";

/** Ảnh đại diện / ảnh bìa / logo watermark: app gửi thẳng byte (?kind=&type=), xử lý bằng đúng route của web */
async function pass(res: Response) {
  if (res.ok) return { ok: true };
  const { error } = (await res.json().catch(() => ({}))) as { error?: string };
  throw new ApiError(error ?? "Tải lên thất bại", res.status);
}

export async function POST(request: Request) {
  return appRoute(request, async () => {
    await appUser();
    const q = new URL(request.url).searchParams;
    const form = new FormData();
    form.append("kind", q.get("kind") ?? "");
    form.append("file", new File([await request.arrayBuffer()], "photo", { type: q.get("type") ?? "image/jpeg" }));
    return pass(await upload(new Request(request.url, { method: "POST", body: form })));
  });
}

export async function DELETE(request: Request) {
  return appRoute(request, async () => {
    await appUser();
    return pass(await remove(new Request(request.url, { method: "DELETE" })));
  });
}
