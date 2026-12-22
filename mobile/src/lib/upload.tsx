import type { AppAlbumDetail } from "@web/app-types";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { createContext, useContext, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useToast } from "@/components/toast";
import { Txt } from "@/components/ui";
import { errorText, request } from "./api";
import { setCached } from "./data";
import { useI18n } from "./i18n";
import { storage } from "./storage";
import { useColors } from "./theme";

/**
 * Tải ảnh từ máy lên album, dùng đúng luồng tải ảnh lớn của web (src/lib/studio-photo-upload.ts):
 * start → đẩy thẳng lên kho (link ký sẵn) hoặc từng khúc → finish. Hai ảnh một lúc, ảnh lỗi không chặn ảnh khác.
 */

type Start = { ticket: string } & ({ mode: "presigned"; uploadUrl: string; contentType: string } | { mode: "chunks"; chunkUrl: string; chunkSize: number });
type Job = { title: string; total: number; done: number };
type Target = { id: string; title: string };

/** Giữ bản gốc: tắt sẵn như form trên web vì tốn dung lượng Studio; bật ở màn Studio */
export const KEEP_ORIGINAL = "keep-original";

const Ctx = createContext<{ job: Job | null; pick: (album: Target) => Promise<void> } | null>(null);
export function useUpload() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useUpload phải nằm trong UploadProvider");
  return c;
}

/** Web cho sẵn file; iOS / Android đọc từng khúc từ đĩa nên ảnh 100MB cũng không nạp hết vào RAM */
function openAsset(asset: ImagePicker.ImagePickerAsset) {
  if (asset.file) {
    const f = asset.file;
    return { size: f.size, slice: async (from: number, n: number) => new Uint8Array(await f.slice(from, from + n).arrayBuffer()), put: async (url: string, type: string) => (await fetch(url, { method: "PUT", headers: { "Content-Type": type }, body: f })).status, close: () => {} };
  }
  const f = new File(asset.uri);
  const handle = f.open();
  return {
    size: f.size ?? asset.fileSize ?? 0,
    slice: async (from: number, n: number) => {
      handle.offset = from;
      return handle.readBytes(n);
    },
    put: async (url: string, type: string) => (await f.upload(url, { httpMethod: "PUT", headers: { "Content-Type": type } })).status,
    close: () => handle.close(),
  };
}

async function sendPhoto(albumId: string, asset: ImagePicker.ImagePickerAsset, keepOriginal: boolean) {
  const media = `/api/studio/albums/${albumId}/media`;
  const src = openAsset(asset);
  try {
    const start = await request<Start>("POST", `${media}/start`, { name: asset.fileName ?? asset.uri.split("/").pop() ?? "", type: asset.mimeType ?? "image/jpeg", size: src.size });
    try {
      if (start.mode === "presigned") {
        const status = await src.put(start.uploadUrl, start.contentType);
        if (status < 200 || status > 299) throw new Error(`PUT ${status}`);
      } else {
        // Máy chủ báo lại số byte đã có: mất mạng giữa chừng thì gửi tiếp đúng chỗ
        for (let at = 0, tries = 0; at < src.size; ) {
          try {
            const { size } = await request<{ size: number }>("PUT", `${start.chunkUrl}?t=${encodeURIComponent(start.ticket)}&offset=${at}`, await src.slice(at, start.chunkSize), 120_000);
            tries = size > at ? 0 : tries + 1;
            at = size;
            if (tries > 3) throw new Error("stuck");
          } catch (e) {
            if (++tries > 3) throw e;
          }
        }
      }
      await request("POST", `${media}/finish`, { ticket: start.ticket, keepOriginal }, 120_000);
    } catch (e) {
      void request("DELETE", `${media}/finish?t=${encodeURIComponent(start.ticket)}`).catch(() => {});
      throw e;
    }
  } finally {
    src.close();
  }
}

export function UploadProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const { t } = useI18n();
  const [job, setJob] = useState<Job | null>(null);

  const pick = async (album: Target) => {
    if (job) return toast(t("Đang tải một lượt ảnh khác, chờ xong đã nhé.", "Another upload is still running."));
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      orderedSelection: true,
      quality: 1,
      // HEIC của iPhone đổi thành JPEG: máy chủ chỉ nhận JPG, PNG, WebP, AVIF
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (res.canceled || !res.assets.length) return;
    const keepOriginal = (await storage.get(KEEP_ORIGINAL)) === "on";
    const queue = [...res.assets];
    const total = queue.length;
    let failed = 0;
    let reason = "";
    setJob({ title: album.title, total, done: 0 });
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        await sendPhoto(album.id, next, keepOriginal).catch((e) => {
          failed++;
          reason = errorText(e);
        });
        setJob((j) => j && { ...j, done: j.done + 1 });
      }
    };
    await Promise.all([worker(), worker()]);
    await request<AppAlbumDetail>("GET", `/api/app/albums/${album.id}`)
      .then((a) => setCached(`albums/${album.id}`, a))
      .catch(() => {});
    setJob(null);
    toast(failed ? t(`${failed} ảnh chưa tải được: ${reason}`, `${failed} photos failed: ${reason}`) : t(`Đã tải ${total} ảnh lên ${album.title}`, `Uploaded ${total} photos to ${album.title}`));
  };

  return <Ctx.Provider value={{ job, pick }}>{children}</Ctx.Provider>;
}

/** Thanh tiến độ tải ảnh, nằm ngay trên thanh tab và trong màn album */
export function UploadDock() {
  const { job } = useUpload();
  const c = useColors();
  const { t } = useI18n();
  if (!job) return null;
  return (
    <View role="progressbar" aria-valuemin={0} aria-valuemax={job.total} aria-valuenow={job.done} style={{ backgroundColor: c.soft, paddingHorizontal: 20, paddingVertical: 11, gap: 7 }}>
      <Txt size={14} weight="medium" lines={1}>
        {t(`Đang tải ảnh ${job.done}/${job.total} lên ${job.title}`, `Uploading ${job.done}/${job.total} to ${job.title}`)}
      </Txt>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: c.line }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: c.red, width: `${(job.done / job.total) * 100}%` }} />
      </View>
    </View>
  );
}
