import "server-only";
import { db } from "./db";
import { arrange, cameraOf, readOrder, readSections, readShifts, shotAt, type Shot } from "./album-order";

export const toShot = (m: { id: string; fileName: string | null; metadata: unknown; sortOrder: number; createdAt: Date; sectionId: string | null }): Shot => ({
  id: m.id,
  fileName: m.fileName,
  at: shotAt(m.metadata),
  camera: cameraOf(m.metadata),
  sortOrder: m.sortOrder,
  createdAt: +m.createdAt,
  sectionId: m.sectionId,
});

/** Tính lại thứ tự và phần của mọi ảnh trong album theo cài đặt hiện tại, chỉ ghi những ảnh thay đổi. Nơi gọi lo quyền và làm mới cache */
export async function arrangeAlbum(albumId: string) {
  return db.$transaction(async (tx) => {
    // Hai lượt xếp cùng album chạy lần lượt (ba ảnh cuối có thể xong gần như cùng lúc)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`album-order:${albumId}`}))`;
    const album = await tx.studioAlbum.findUnique({ where: { id: albumId }, select: { photoOrder: true, sections: true, cameraShifts: true } });
    if (!album) return 0;
    const order = readOrder(album.photoOrder);
    const sections = readSections(album.sections);
    const rows = await tx.studioMedia.findMany({ where: { albumId }, select: { id: true, fileName: true, metadata: true, sortOrder: true, createdAt: true, sectionId: true } });
    const old = new Map(rows.map((r) => [r.id, r]));
    // "Mới tải lên trước", không chia phần: trả hết về 0 để ảnh tải sau tự đứng đầu như cũ
    const flat = order === "NEW" && !sections.length;
    const changed = arrange(rows.map(toShot), { order, sections, shifts: readShifts(album.cameraShifts) })
      .map((s, i) => ({ id: s.id, rank: flat ? 0 : i + 1, sectionId: s.sectionId }))
      .filter((s) => old.get(s.id)!.sortOrder !== s.rank || old.get(s.id)!.sectionId !== s.sectionId);
    if (changed.length) {
      await tx.$executeRaw`UPDATE "StudioMedia" m SET "sortOrder" = v.rank, "sectionId" = NULLIF(v.section, '')
        FROM unnest(${changed.map((c) => c.id)}::text[], ${changed.map((c) => c.rank)}::int[], ${changed.map((c) => c.sectionId ?? "")}::text[]) AS v(id, rank, section)
        WHERE m."id" = v.id AND m."albumId" = ${albumId}`;
    }
    return changed.length;
  });
}
