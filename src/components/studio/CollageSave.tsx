"use client";

import { useState } from "react";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import type { CollageDesign } from "@/lib/studio-collage";
import { renderCollage } from "./collage-export";
import { detect, saveBlob } from "./SaveAlbum";

/**
 * Tải ảnh ghép về máy. iPhone: vẽ xong phải chạm thêm một lần để mở bảng chia sẻ (share chỉ chạy ngay trong cú chạm),
 * trong đó có "Lưu hình ảnh" vào Ảnh. Máy khác tải thẳng file JPEG.
 */
export function CollageSave({ design, originals, name, className = "btn-secondary" }: { design: CollageDesign; originals: string[]; name: string; className?: string }) {
  const tr = useTr();
  const [state, setState] = useState<{ step: "idle" | "error" } | { step: "busy"; done: number } | { step: "ready"; file: File; of: CollageDesign }>({ step: "idle" });
  const ready = state.step === "ready" && state.of === design ? state.file : null;

  const run = async () => {
    if (ready) {
      try {
        await navigator.share({ files: [ready] });
      } catch {
        // Khách đóng bảng chia sẻ: giữ file để chạm lại
      }
      return;
    }
    setState({ step: "busy", done: 0 });
    try {
      const blob = await renderCollage(design, new Set(originals), (done) => setState({ step: "busy", done }));
      const file = new File([blob], `${name}.jpg`, { type: "image/jpeg" });
      if (detect() === "ios" && navigator.canShare?.({ files: [file] })) return setState({ step: "ready", file, of: design });
      saveBlob(blob, file.name);
      setState({ step: "idle" });
    } catch {
      setState({ step: "error" });
    }
  };

  return (
    <button type="button" onClick={run} disabled={state.step === "busy"} className={`${className} disabled:opacity-60`}>
      <Icon name="download" />{" "}
      {state.step === "busy"
        ? tr(`Đang ghép ${state.done}/${design.ids.length}…`, `Rendering ${state.done}/${design.ids.length}…`)
        : ready
          ? tr("Chạm để lưu vào Ảnh", "Tap to save to Photos")
          : state.step === "error"
            ? tr("Chưa tải được, thử lại", "Could not save, try again")
            : tr("Tải về", "Download")}
    </button>
  );
}
