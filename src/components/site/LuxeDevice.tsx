import type { ReactNode } from "react";
import type { Template } from "@/templates";
import { TemplateCover } from "@/templates/TemplateCover";

/** Ảnh thu nhỏ của một mẫu, phẳng như tờ thiệp in (kiểu trong src/app/luxe.css, lớp lx-device) */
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
