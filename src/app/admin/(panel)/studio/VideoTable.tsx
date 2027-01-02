/* eslint-disable @next/next/no-img-element -- ảnh bìa video qua route có kiểm tra quyền */
import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { adminRemoveStudioVideo } from "@/app/actions/admin-studio";
import { PROVIDER_LABEL, formatDuration, studioVideoUrl, videoThumb, type VideoProvider } from "@/lib/studio-video";
import { PromptButton } from "../PromptButton";
import { Empty, Pill, bytesLabel, dateTimeFmt } from "../ui";

/** Phần select dùng chung cho bảng video (trang chi tiết Studio và bộ lọc "Video mới") */
export const ADMIN_VIDEO_SELECT = {
  id: true,
  provider: true,
  ref: true,
  title: true,
  url: true,
  posterKey: true,
  sizeBytes: true,
  durationSec: true,
  ready: true,
  createdAt: true,
  album: { select: { slug: true, title: true, visibility: true, profile: { select: { id: true, username: true, displayName: true } } } },
} satisfies Prisma.StudioAlbumVideoSelect;

export type AdminVideoRow = Prisma.StudioAlbumVideoGetPayload<{ select: typeof ADMIN_VIDEO_SELECT }>;

const VIS = { PUBLIC: ["Công khai", "green"], PASSCODE: ["Mã PIN", "amber"], PRIVATE: ["Riêng tư", "stone"] } as const;

/** Bảng video Studio cho kiểm duyệt: xem (mở tab mới), gỡ kèm lý do (studio:manage) */
export function VideoTable({ videos, canManage, showStudio = false }: { videos: AdminVideoRow[]; canManage: boolean; showStudio?: boolean }) {
  if (!videos.length) return <Empty>Chưa có video</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-sm">
        <thead className="text-xs uppercase text-stone-500">
          <tr>
            <th className="py-2">Video</th>
            {showStudio && <th className="py-2">Studio</th>}
            <th className="py-2">Album</th>
            <th className="py-2 text-right">Dung lượng</th>
            <th className="py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {videos.map((v) => {
            const thumb = videoThumb({ id: v.id, provider: v.provider, ref: v.ref, poster: !!v.posterKey });
            const open = v.provider === "upload" ? studioVideoUrl(v.id) : v.url;
            return (
              <tr key={v.id}>
                <td className="py-2">
                  <a href={open} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3">
                    <span className="relative h-11 w-20 shrink-0 overflow-hidden rounded-lg bg-stone-900">
                      {thumb && <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />}
                      <span className="absolute inset-0 flex items-center justify-center text-xs text-white/90"><Icon name="play" /></span>
                    </span>
                    <span className="min-w-0">
                      <span className="block max-w-[16rem] truncate font-semibold hover:underline">{v.title ?? "Video không tên"}</span>
                      <span className="block text-xs text-stone-500">
                        {v.provider === "upload" ? "Tải lên" : (PROVIDER_LABEL[v.provider as VideoProvider] ?? v.provider)}
                        {v.durationSec ? ` · ${formatDuration(v.durationSec)}` : ""} · {dateTimeFmt.format(v.createdAt)}
                        {!v.ready && " · chưa tải xong"}
                      </span>
                    </span>
                  </a>
                </td>
                {showStudio && (
                  <td className="py-2">
                    <Link href={`/admin/studio/${v.album.profile.id}`} className="font-semibold hover:underline">
                      {v.album.profile.displayName}
                    </Link>
                    <p className="text-xs text-stone-500">@{v.album.profile.username}</p>
                  </td>
                )}
                <td className="py-2">
                  <a href={`/studio/${v.album.profile.username}/${v.album.slug}#video`} target="_blank" rel="noopener" className="hover:underline">
                    {v.album.title}
                  </a>
                  <p className="mt-0.5">
                    <Pill tone={VIS[v.album.visibility][1]}>{VIS[v.album.visibility][0]}</Pill>
                  </p>
                </td>
                <td className="py-2 text-right tabular-nums">{v.provider === "upload" ? bytesLabel(v.sizeBytes) : "—"}</td>
                <td className="py-2 text-right">
                  {canManage && (
                    <PromptButton
                      tone="danger"
                      required
                      action={adminRemoveStudioVideo.bind(null, v.id)}
                      question={"Gỡ video này khỏi album? File tải lên bị xóa hẳn khỏi kho, không khôi phục được.\nLý do (ghi vào nhật ký):"}
                    >
                      Gỡ video
                    </PromptButton>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
