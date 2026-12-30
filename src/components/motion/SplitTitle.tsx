import { Fragment, type CSSProperties } from "react";

/** Tiêu đề lớn: từng chữ trồi lên sau một vạch cắt (motion.css, .mo-word). Chữ vẫn là chữ thường cho máy tìm kiếm và trình đọc. */
export function SplitTitle({ text }: { text: string }) {
  return text.split(" ").map((w, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="mo-word" style={{ "--i": i } as CSSProperties}>
        <span>{w}</span>
      </span>
    </Fragment>
  ));
}
