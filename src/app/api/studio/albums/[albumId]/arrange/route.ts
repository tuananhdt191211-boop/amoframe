import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { arrangeAlbum } from "@/lib/studio-arrange";
import { ownedStudioAlbum } from "@/lib/studio-ingest";
import { STUDIO_FEED_TAG, studioAlbumTag, studioProfileTag } from "@/lib/studio-tags";

/** Hết một lượt tải: đưa ảnh mới vào đúng chỗ theo cách xếp của album (upload-queue gọi) */
export async function POST(_request: Request, context: { params: Promise<{ albumId: string }> }) {
  const user = await getCurrentUser();
  const album = user && (await ownedStudioAlbum((await context.params).albumId, user));
  if (!album) return NextResponse.json({ ok: false }, { status: 404 });
  const moved = await arrangeAlbum(album.id);
  if (moved) {
    revalidateTag(studioAlbumTag(album.id), { expire: 0 });
    revalidateTag(studioProfileTag(album.profile.username), { expire: 0 });
    if (album.visibility === "PUBLIC") revalidateTag(STUDIO_FEED_TAG, { expire: 0 });
  }
  return NextResponse.json({ ok: true, moved });
}
