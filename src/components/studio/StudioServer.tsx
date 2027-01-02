import "server-only";
import { notFound } from "next/navigation";
import { Suspense, type ComponentProps, type ReactNode } from "react";
import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { getViewerState } from "@/lib/studio-dal";
import { MasonryGallery, type GalleryItem } from "./MasonryGallery";

/**
 * Các mảnh server dùng chung cho trang Studio công khai. Mọi chỗ đọc cookie/phiên đăng nhập đều
 * nằm trong <Suspense> ở đây, bên ngoài "use cache", để phần còn lại của trang vẫn dùng dữ liệu đã cache.
 */

/** metadata JSON của Prisma -> object phẳng chuỗi/số cho Lightbox */
export function toMeta(value: unknown): GalleryItem["metadata"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(value)) if (k !== "takenAt" && k !== "body" && (typeof v === "string" || typeof v === "number")) out[k] = v;
  return out;
}

type GalleryProps = Omit<ComponentProps<typeof MasonryGallery>, "viewer">;

/**
 * Lưới ảnh kèm trạng thái của người xem (đã tim, đã lưu, đã chọn). Trạng thái truyền xuống dạng promise, không chờ ở đây:
 * lưới hiện và bấm xem ảnh được ngay, MasonryGallery tự tô tim / lưu / chọn khi đọc xong cookie.
 */
export function LikedGallery({ albumId, ...props }: GalleryProps & { /** Trang một album: giữ nguyên lưới (và ảnh đang mở) khi album bớt ảnh */ albumId?: string }) {
  const { items } = props;
  const viewer = getViewerState(
    items.map((i) => i.id),
    props.proofingAlbumId
  );
  // Đổi bộ lọc / trang của Khám phá là danh sách khác: dựng lưới mới để nhận trạng thái mới
  return <MasonryGallery key={albumId ?? `${items[0]?.id}-${items.at(-1)?.id}-${items.length}`} {...props} viewer={viewer} />;
}

async function OwnerCheck({ userId, children }: { userId: string; children: ReactNode }) {
  const user = await getCurrentUser();
  if (user?.id !== userId && !hasPermission(user, "studio:edit_any")) notFound();
  return children;
}

/** Chỉ chủ sở hữu đang đăng nhập (hoặc admin có quyền studio:edit_any) mới thấy `children`; người khác nhận 404. */
export function OwnerOnly({ userId, children, fallback }: { userId: string; children: ReactNode; fallback?: ReactNode }) {
  return (
    <Suspense fallback={fallback ?? <GallerySkeleton />}>
      <OwnerCheck userId={userId}>{children}</OwnerCheck>
    </Suspense>
  );
}

/** Chỉ hiện `children` khi người xem là chủ (không 404 nếu không phải) */
async function IfOwnerCheck({ userId, children }: { userId: string; children: ReactNode }) {
  const user = await getCurrentUser();
  return user?.id === userId ? children : null;
}

export function IfOwner({ userId, children }: { userId: string; children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <IfOwnerCheck userId={userId}>{children}</IfOwnerCheck>
    </Suspense>
  );
}

const SKELETON = [4, 3, 5, 3, 4, 5, 3, 4];

export function GallerySkeleton() {
  return (
    <div className="columns-2 gap-3 sm:columns-3 lg:columns-4" aria-busy aria-label="Loading">
      {SKELETON.map((h, i) => (
        <div key={i} className="mb-3 animate-pulse break-inside-avoid rounded-2xl bg-stone-200/80" style={{ aspectRatio: `3 / ${h}` }} />
      ))}
    </div>
  );
}

export function zaloLink(phone: string) {
  return `https://zalo.me/${phone.replace(/\D/g, "")}`;
}
