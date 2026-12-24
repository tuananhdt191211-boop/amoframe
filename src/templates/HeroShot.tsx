import type { CSSProperties, ReactNode } from "react";
import { AnimatedText } from "./AnimatedText";
import { beVietnam } from "./fonts";
import { Photo, type HeroProps } from "./Heroes";
import { dateParts } from "./HeroesVN";
import { nameFit } from "./name-fit";

/**
 * Bộ "Ảnh cưới" (layout `anhcuoi`): một khung chữ gọn, để ảnh của hai bạn làm chủ. `Template.shot` chọn kiểu bìa:
 * full (ảnh kín màn hình), matted (ảnh đặt trong lề giấy), offset (hai ảnh lệch nhau), half (ảnh trên, chữ dưới),
 * strip (dải màu dọc mang tên bên ảnh), headline (tên thật to, ảnh tràn đáy).
 */
export type Shot = "full" | "matted" | "offset" | "half" | "strip" | "headline";

/** Ảnh cắt gọn trong khung thay vì hiện trọn trên nền mờ; ảnh ngang trong khung dọc màn hình điện thoại (0,69) vẫn hiện trọn */
const MAX_CROP = 0.62;
const COL = "min(100vw, 32rem)";

export function ShotHero({ template: t, groomName, brideName, shortDate, images, timeText, lang }: HeroProps) {
  const { d, m, y, wd } = dateParts(shortDate, lang);
  const names = [groomName, brideName];
  const date = `${wd}, ${d}.${m}.${y}`;
  const fit = (max: string, room: string): CSSProperties => ({ fontSize: nameFit(names, max, room) });
  const line = (i: number, prefix = ""): ReactNode => (
    <span className="block whitespace-nowrap">
      <AnimatedText text={prefix + names[i]} delay={0.5 + i * 0.4} />
    </span>
  );
  const meta = (className = "") => (
    <p className={`sc-line fade-up ${className}`} style={{ animationDelay: "1.3s" }}>
      <span>{date}</span>
      {timeText && <span>{timeText}</span>}
    </p>
  );
  const root = (className: string, children: ReactNode) => (
    <header className={`await-open sc ${beVietnam.className} relative left-1/2 min-h-[100svh] w-screen -translate-x-1/2 overflow-hidden ${className}`}>{children}</header>
  );

  switch (t.shot) {
    case "matted":
      return root(
        "flex flex-col items-center justify-center gap-7 py-6 text-center",
        <>
          <div className="sc-pic w-[min(calc(100vw-3rem),30rem,42svh)] overflow-hidden">
            <Photo maxCrop={MAX_CROP} src={images[0]} className="sc-zoom aspect-[2/3] w-full" />
          </div>
          <div>
            <h1 className={t.nameFont} style={fit("3.2rem", `${COL} - 3rem`)}>
              {line(0)}
              {line(1, "& ")}
            </h1>
            <p className="fade-up mt-5 text-[0.82rem]" style={{ animationDelay: "1.3s" }}>
              {date}
              {timeText && <span className="block pt-1.5">{timeText}</span>}
            </p>
          </div>
        </>,
      );
    case "offset":
      return root(
        "flex items-center justify-center",
        <div className="flex min-h-[100svh] w-full max-w-lg flex-col justify-between gap-6 pb-[4.5rem] text-left">
          <div className="relative h-[64svh]">
            <div className="sc-pic absolute bottom-[14%] left-[24%] right-0 top-0 overflow-hidden">
              <Photo maxCrop={MAX_CROP} src={images[0]} className="sc-zoom h-full w-full" />
            </div>
            <div className="sc-pic absolute bottom-0 left-6 h-[38%] w-[38%] overflow-hidden outline outline-[var(--bg)]" style={{ animationDelay: "0.35s" }}>
              <Photo maxCrop={MAX_CROP} src={images[1] ?? images[0]} className="h-full w-full" />
            </div>
            <p className="fade-up absolute left-6 top-8 text-[0.82rem] [writing-mode:vertical-rl]" style={{ animationDelay: "1.1s" }}>
              {d}.{m}.{y}
            </p>
          </div>
          <div className="px-6">
            <h1 className={t.nameFont} style={fit("3.2rem", `${COL} - 3rem`)}>
              {line(0)}
              {line(1, "& ")}
            </h1>
            {meta("sc-rule mt-6")}
          </div>
        </div>,
      );
    case "half":
      return root(
        "flex flex-col text-left",
        <>
          <div className="sc-pic h-[64svh] overflow-hidden">
            <Photo maxCrop={MAX_CROP} src={images[0]} className="sc-zoom h-full w-full" />
          </div>
          <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-between px-7 pb-[4.5rem] pt-8">
            <h1 className={t.nameFont} style={fit("3.4rem", `${COL} - 3.5rem`)}>
              {line(0)}
              {line(1, "& ")}
            </h1>
            {meta("sc-rule mt-6")}
          </div>
        </>,
      );
    case "strip":
      return root(
        "flex",
        <>
          <div className="flex w-[27%] shrink-0 items-center justify-center bg-[var(--panel)] text-white sm:w-[30%]">
            {/* Tên chạy dọc, đọc từ dưới lên */}
            <h1 className={`${t.nameFont} rotate-180 whitespace-nowrap [writing-mode:vertical-rl]`} style={{ fontSize: nameFit([`${groomName} & ${brideName}`], "3.1rem", "88svh", 0.56) }}>
              <AnimatedText text={`${groomName} & ${brideName}`} delay={0.5} />
            </h1>
          </div>
          <div className="flex min-w-0 flex-1 flex-col text-left">
            <div className="sc-pic min-h-0 flex-1 overflow-hidden">
              <Photo maxCrop={MAX_CROP} src={images[0]} className="sc-zoom h-[calc(100svh-7.5rem)] w-full" />
            </div>
            <div className="h-[7.5rem] px-6 pt-6">{meta("w-full")}</div>
          </div>
        </>,
      );
    case "headline":
      return root(
        "flex flex-col text-left",
        <>
          <div className="mx-auto w-full max-w-lg px-6 pb-7 pt-12">
            <h1 className={t.nameFont} style={{ ...fit("4.9rem", `${COL} - 3rem`), lineHeight: 1.06 }}>
              {line(0)}
              {line(1)}
            </h1>
            {meta("sc-rule mt-6")}
          </div>
          <div className="sc-pic relative min-h-[52svh] flex-1 overflow-hidden">
            <Photo maxCrop={MAX_CROP} src={images[0]} className="sc-zoom absolute inset-0" />
          </div>
        </>,
      );
    default:
      return root(
        "sc-on-photo flex flex-col justify-end text-left text-white",
        <>
          <Photo maxCrop={MAX_CROP} src={images[0]} className="sc-zoom absolute inset-0" />
          <span className="absolute inset-0 bg-[linear-gradient(transparent_46%,color-mix(in_oklab,var(--env)_82%,transparent)_90%)]" aria-hidden />
          <div className="relative mx-auto w-full max-w-lg px-7 pb-[4.75rem]">
            <h1 className={t.nameFont} style={fit("4rem", `${COL} - 3.5rem`)}>
              {line(0)}
              {line(1)}
            </h1>
            {meta("sc-rule mt-7")}
          </div>
        </>,
      );
  }
}
