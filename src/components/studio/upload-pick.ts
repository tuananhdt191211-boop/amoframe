"use client";

import { wallClock } from "@/lib/album-order";

/** Ảnh đang có trong album: at = giờ chụp trên máy ảnh (wallClock), null khi không rõ */
export type AlbumFile = { id: string; name: string; at: number | null };

const PHOTO_EXT = /\.(jpe?g|png|webp|avif)$/i;
const PHOTO_TYPE = /^image\/(jpeg|png|webp|avif)$/;

export const isPhotoFile = (f: File) => PHOTO_TYPE.test(f.type);

const EXT_TYPE: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };
/** File thiếu loại nhưng đuôi là ảnh: gắn lại loại để máy chủ nhận */
export function typed(f: File) {
  if (f.type || !PHOTO_EXT.test(f.name)) return f;
  return new File([f], f.name, { type: EXT_TYPE[f.name.split(".").pop()!.toLowerCase()], lastModified: f.lastModified });
}

const IGNORE = /^(\.|Thumbs\.db$|desktop\.ini$)/i;

/** Mọi file trong lượt kéo thả, đi cả vào thư mục con */
export async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  // Phải lấy entry ngay trong sự kiện thả, sau await đầu tiên là trình duyệt xóa mất
  const entries = [...dt.items].flatMap((i) => (i.kind === "file" ? [i.webkitGetAsEntry?.() ?? i.getAsFile()] : []));
  const out: File[] = [];
  const walk = async (e: FileSystemEntry) => {
    if (IGNORE.test(e.name)) return;
    if (e.isFile) {
      const f = await new Promise<File | null>((ok) => (e as FileSystemFileEntry).file(ok, () => ok(null)));
      if (f) out.push(typed(f));
    } else if (e.isDirectory) {
      const reader = (e as FileSystemDirectoryEntry).createReader();
      // readEntries trả từng đợt ~100 mục, gọi tới khi rỗng
      for (;;) {
        const part = await new Promise<FileSystemEntry[]>((ok) => reader.readEntries(ok, () => ok([])));
        if (!part.length) break;
        for (const x of part) await walk(x);
      }
    }
  };
  for (const e of entries) {
    if (e instanceof File) out.push(typed(e));
    else if (e) await walk(e);
  }
  return out;
}

const stem = (name: string) => name.replace(/\.[^.]+$/, "").toLowerCase();

async function shotTime(f: File): Promise<number | null> {
  try {
    const { default: exifr } = await import("exifr");
    const d = (await exifr.parse(f, ["DateTimeOriginal"]))?.DateTimeOriginal;
    return d instanceof Date && !Number.isNaN(+d) ? wallClock(d) : null;
  } catch {
    return null;
  }
}

/**
 * File nào là ảnh đang có trong album: cùng tên (không kể đuôi) và không khác giờ chụp. Hai máy đánh số trùng nhau
 * (DSC_0001 của hai thẻ) có giờ chụp khác nên không bị coi là trùng. Trả chỉ số file → id ảnh, mỗi ảnh ghép một file.
 */
export async function findSameFiles(files: File[], have: AlbumFile[], readTime: (f: File) => Promise<number | null> = shotTime) {
  const byName = new Map<string, AlbumFile[]>();
  for (const h of have) byName.set(stem(h.name), [...(byName.get(stem(h.name)) ?? []), h]);
  const out = new Map<number, string>();
  const used = new Set<string>();
  for (const [i, f] of files.entries()) {
    const list = byName.get(stem(f.name))?.filter((h) => !used.has(h.id));
    if (!list?.length) continue;
    const at = list.some((h) => h.at !== null) ? await readTime(f) : null;
    const hit = list.find((h) => h.at !== null && h.at === at) ?? list.find((h) => h.at === null || at === null);
    if (!hit) continue;
    used.add(hit.id);
    out.set(i, hit.id);
  }
  return out;
}
