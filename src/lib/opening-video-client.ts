"use client";

import { MAX_OPENING_SOURCE_BYTES, MAX_OPENING_VIDEO_BYTES, OPENING_VIDEO_SECONDS } from "./opening-video-shared";

/**
 * Nén video mở thiệp ngay trên trình duyệt (mediabunny + WebCodecs, không cần ffmpeg ở máy chủ):
 * MP4 H.264, cạnh dài ≤ 1280px, 30 hình/giây, ≤ OPENING_VIDEO_SECONDS giây, bỏ tiếng (nhạc của thiệp phát thay).
 * Video iPhone (HEVC .mov) cũng được đổi sang H.264 nên mọi điện thoại của khách đều phát được.
 * Trả kèm ảnh chờ: khung hình ở giây thứ 0.4, WebP.
 */

export class VideoPrepError extends Error {}

export type PreparedVideo = { video: Blob; poster: Blob | null; seconds: number; width: number; height: number };

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export async function prepareOpeningVideo(file: File, onProgress?: (p: number) => void, tr: (vi: string, en: string) => string = (vi) => vi): Promise<PreparedVideo> {
  if (file.size > MAX_OPENING_SOURCE_BYTES) throw new VideoPrepError(tr("Video gốc quá lớn (tối đa 600MB)", "The original video is too large (600MB max)"));
  if (typeof VideoEncoder === "undefined") {
    throw new VideoPrepError(
      tr("Trình duyệt này chưa nén được video. Hãy dùng Chrome, Edge hoặc Safari bản mới.", "This browser can't compress video. Please use a recent Chrome, Edge or Safari."),
    );
  }
  const mb = await import("mediabunny");
  if (!(await mb.canEncodeVideo("avc"))) {
    throw new VideoPrepError(tr("Máy này không nén được video H.264. Hãy thử trên máy tính hoặc điện thoại khác.", "This device can't encode H.264 video. Please try another device."));
  }

  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  let track: Awaited<ReturnType<typeof input.getPrimaryVideoTrack>>;
  try {
    track = await input.getPrimaryVideoTrack();
  } catch {
    track = null;
  }
  if (!track) throw new VideoPrepError(tr("Không đọc được file video này. Hãy chọn video MP4 hoặc MOV.", "Couldn't read this video. Please choose an MP4 or MOV file."));
  if (!(await track.canDecode())) {
    throw new VideoPrepError(tr("Trình duyệt này không mở được định dạng video này. Hãy thử Safari (video iPhone) hoặc Chrome.", "This browser can't open this video format. Try Safari (iPhone videos) or Chrome."));
  }

  const duration = await input.computeDuration();
  const seconds = Math.min(duration, OPENING_VIDEO_SECONDS);
  // Cạnh dài 1280px, cạnh ngắn ≤ 720px, giữ tỉ lệ (dọc hay ngang đều được)
  const w0 = track.displayWidth;
  const h0 = track.displayHeight;
  const scale = Math.min(1, 1280 / Math.max(w0, h0), 720 / Math.min(w0, h0));
  const width = even(w0 * scale);
  const height = even(h0 * scale);
  // ~2.4 Mbps cho 15 giây ≈ 4.5MB; video ngắn hơn được chất lượng cao hơn nhưng vẫn dưới 8MB
  const bitrate = Math.min(4_000_000, Math.floor((MAX_OPENING_VIDEO_BYTES * 0.8 * 8) / Math.max(seconds, 1)));

  const target = new mb.BufferTarget();
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const conversion = await mb.Conversion.init({
    input,
    output,
    tracks: "primary",
    video: { codec: "avc", width, height, fit: "fill", frameRate: 30, bitrate },
    copy: false,
    audio: { discard: true },
    trim: { start: 0, end: seconds },
  });
  if (!conversion.isValid) throw new VideoPrepError(tr("Không nén được video này. Hãy thử một video khác.", "Couldn't compress this video. Please try another one."));
  conversion.onProgress = (p) => onProgress?.(p);
  await conversion.execute();
  if (!target.buffer) throw new VideoPrepError(tr("Nén video thất bại", "Video compression failed"));
  const video = new Blob([target.buffer], { type: "video/mp4" });
  if (video.size > MAX_OPENING_VIDEO_BYTES) throw new VideoPrepError(tr("Video sau khi nén vẫn quá lớn. Hãy chọn đoạn ngắn hơn.", "The compressed video is still too large. Please choose a shorter clip."));

  return { video, poster: await grabPoster(video).catch(() => null), seconds, width, height };
}

/** Khung hình ở 0.4 giây làm ảnh chờ (hiện trước khi video tải xong, và khi máy khách tắt tự phát) */
function grabPoster(video: Blob): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(video);
    const el = document.createElement("video");
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    const done = (b: Blob | null) => {
      URL.revokeObjectURL(url);
      resolve(b);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("poster"));
    };
    el.onloadeddata = () => {
      el.currentTime = Math.min(0.4, (el.duration || 1) / 2);
    };
    el.onseeked = () => {
      const c = document.createElement("canvas");
      c.width = el.videoWidth;
      c.height = el.videoHeight;
      c.getContext("2d")?.drawImage(el, 0, 0);
      c.toBlob(done, "image/webp", 0.82);
    };
    el.src = url;
  });
}
