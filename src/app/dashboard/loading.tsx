import { T } from "@/components/T";
import { SkeletonCards } from "@/components/site/RouteSkeleton";

/** Chạm sang trang quản lý khác: header giữ nguyên, phần nội dung hiện khung chờ ngay trong lúc tải */
export default function Loading() {
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        <T vi="Đang tải…" en="Loading…" />
      </span>
      <span className="block h-8 w-1/2 max-w-xs animate-pulse rounded-xl bg-stone-200/70" />
      <span className="mt-3 block h-3.5 w-2/3 max-w-sm animate-pulse rounded-xl bg-stone-200/70" />
      <div className="mt-8">
        <SkeletonCards kind="list" count={5} />
      </div>
    </div>
  );
}
