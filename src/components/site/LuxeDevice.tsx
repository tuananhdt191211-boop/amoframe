import type { ReactNode } from "react";
import type { Template } from "@/templates";
import { TemplateCover } from "@/templates/TemplateCover";

/** Khung điện thoại kim loại chứa ảnh thu nhỏ của một mẫu (kiểu trong src/app/luxe.css, lớp lx-device) */
export function LuxeDevice({ t, children }: { t: Template; children?: ReactNode }) {
  return (
    <div className="lx-device">
      <div className="lx-screen">
        <div className="lx-thumb">
          <TemplateCover template={t} />
        </div>
        {children}
      </div>
    </div>
  );
}
