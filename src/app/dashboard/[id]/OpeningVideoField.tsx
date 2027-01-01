"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useTr } from "@/components/useSiteLang";
import { Icon } from "@/components/MenuIcon";
import { OPENING_VIDEO_SECONDS } from "@/lib/opening-video-shared";
import { VideoPrepError, prepareOpeningVideo } from "@/lib/opening-video-client";

type Props = {
  weddingId: string;
  /** URL video hiện tại (/media/…) hoặc null */
  videoUrl: string | null;
  posterUrl: string | null;
  /** Gói hiện tại có video mở thiệp không (PLANS.videoOpening) */
  allowed: boolean;
  /** Câu mời nâng cấp + link (gói chưa có video) */
  upgrade?: { text: string; href: string };
};

type Phase = { kind: "idle" } | { kind: "work"; label: string; pct: number } | { kind: "error"; message: string };

/**
 * Video mở thiệp: chọn video → nén trên trình duyệt (H.264, ≤15 giây, không tiếng) → tải lên → xem trước.
 * Khách mở thiệp sẽ thấy video chạy toàn màn hình, tên hai bạn và ngày cưới hiện trên video.
 */
export function OpeningVideoField({ weddingId, videoUrl, posterUrl, allowed, upgrade }: Props) {
  const tr = useTr();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const busy = phase.kind === "work";
  const api = `/api/weddings/${weddingId}/opening-video`;

  async function readError(res: Response) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return body?.error ?? tr("Tải video lên thất bại, vui lòng thử lại", "Upload failed, please try again");
  }

  async function onFile(file: File) {
    try {
      setPhase({ kind: "work", label: tr("Đang nén video…", "Compressing…"), pct: 0 });
      const prepared = await prepareOpeningVideo(file, (p) => setPhase({ kind: "work", label: tr("Đang nén video…", "Compressing…"), pct: Math.round(p * 85) }), tr);
      setPhase({ kind: "work", label: tr("Đang tải lên…", "Uploading…"), pct: 88 });

      const pre = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "presign", sizeBytes: prepared.video.size }) });
      if (!pre.ok) throw new Error(await readError(pre));
      const plan = (await pre.json()) as { mode: "direct" } | { mode: "presigned"; key: string; uploadUrl: string; contentType: string };

      const form = new FormData();
      if (prepared.poster) form.append("poster", prepared.poster, "poster.webp");
      if (plan.mode === "presigned") {
        const put = await fetch(plan.uploadUrl, { method: "PUT", headers: { "content-type": plan.contentType }, body: prepared.video });
        if (!put.ok) throw new Error(tr("Không tải được video lên kho lưu trữ", "Couldn't upload the video to storage"));
        form.append("key", plan.key);
      } else {
        form.append("video", prepared.video, "opening.mp4");
      }
      setPhase({ kind: "work", label: tr("Đang lưu…", "Saving…"), pct: 96 });
      const done = await fetch(api, { method: "POST", body: form });
      if (!done.ok) throw new Error(await readError(done));
      setPhase({ kind: "idle" });
      router.refresh();
    } catch (err) {
      setPhase({ kind: "error", message: err instanceof VideoPrepError || err instanceof Error ? err.message : String(err) });
    }
  }

  async function remove() {
    if (!confirm(tr("Gỡ video mở thiệp? Thiệp sẽ dùng lại màn mở đầu của mẫu.", "Remove the opening video? The invitation goes back to the template's opening."))) return;
    setPhase({ kind: "work", label: tr("Đang gỡ…", "Removing…"), pct: 50 });
    const res = await fetch(api, { method: "DELETE" });
    if (!res.ok) return setPhase({ kind: "error", message: await readError(res) });
    setPhase({ kind: "idle" });
    router.refresh();
  }

  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_12rem]">
      <div>
        <ul className="space-y-1.5 text-sm text-stone-600">
          <li>
            {tr(
              `Chọn một đoạn pre-wedding, hậu trường hay phóng sự. Hệ thống giữ ${OPENING_VIDEO_SECONDS} giây đầu, tự nén và bỏ tiếng (nhạc của thiệp phát thay).`,
              `Pick a pre-wedding, behind-the-scenes or film clip. We keep the first ${OPENING_VIDEO_SECONDS} seconds, compress it and drop the sound (the invitation's music plays instead).`,
            )}
          </li>
          <li>{tr("Video dọc (quay điện thoại) đẹp nhất trên điện thoại của khách.", "Vertical (phone) video looks best on guests' phones.")}</li>
          <li>{tr("Tên hai bạn và ngày cưới hiện trên video, khách chạm để mở thiệp.", "Your names and date appear over the video; guests tap to open.")}</li>
        </ul>

        {!allowed ? (
          upgrade && (
            <Link href={upgrade.href} className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-stone-900/10 px-4 py-3.5 text-sm text-stone-800 transition-colors hover:border-stone-900/30">
              <span>{upgrade.text}</span>
              <span className="br-arrow" aria-hidden>
                <Icon name="arrowRight" />
              </span>
            </Link>
          )
        ) : (
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button type="button" className="btn-primary text-sm" disabled={busy} onClick={() => input.current?.click()}>
              <Icon name="camera" /> {videoUrl ? tr("Đổi video", "Replace video") : tr("Chọn video", "Choose a video")}
            </button>
            {videoUrl && (
              <button type="button" className="btn-secondary text-sm" disabled={busy} onClick={remove}>
                {tr("Gỡ video", "Remove")}
              </button>
            )}
            <input
              ref={input}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void onFile(f);
              }}
            />
          </div>
        )}

        {phase.kind === "work" && (
          <div className="mt-4" role="status" aria-live="polite">
            <div className="flex justify-between text-xs text-stone-500">
              <span>{phase.label}</span>
              <span className="tabular-nums">{phase.pct}%</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-stone-900/[0.07]">
              <div className="h-full rounded-full bg-stone-900 transition-[width] duration-500" style={{ width: `${phase.pct}%` }} />
            </div>
            <p className="mt-2 text-xs text-stone-500">{tr("Giữ trang này mở cho tới khi xong.", "Keep this page open until it finishes.")}</p>
          </div>
        )}
        {phase.kind === "error" && (
          <p className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800" role="alert">
            {phase.message}
          </p>
        )}
      </div>

      {/* Xem trước kiểu màn hình điện thoại */}
      <div className="relative mx-auto aspect-[9/16] w-40 overflow-hidden rounded-2xl bg-stone-900 ring-1 ring-stone-900/10 sm:w-full">
        {videoUrl ? (
          <video src={videoUrl} poster={posterUrl ?? undefined} muted loop autoPlay playsInline className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full place-content-center px-4 text-center text-xs text-white/50">
            <span className="mx-auto mb-2 text-2xl">
              <Icon name="camera" />
            </span>
            {tr("Chưa có video", "No video yet")}
          </span>
        )}
      </div>
    </div>
  );
}
