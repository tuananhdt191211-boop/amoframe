"use client";

import type { CSSProperties, ReactNode } from "react";
import { FlowerPic } from "./Decor";
import { BreakableSeal } from "./Europe";
import type { Flower } from "./flowers";
import { useOpening, type OpeningProps } from "./Opening";
import { useInvText } from "./InvLang";

/**
 * Màn mở đầu phong cách châu Âu, đặt trên mặt bàn vải lanh có hoa thật:
 * - seal: phong bì giấy cotton niêm sáp. Chạm con dấu: sáp nứt đôi rơi xuống, nắp phong bì lật mở,
 *   tấm thiệp trượt ra, phong bì rơi khỏi màn hình và tấm thiệp tiến ra giữa.
 * - vellum: tấm thiệp in phủ giấy lụa, buộc ruy băng satin và dấu sáp. Chạm: dấu nứt, ruy băng tuột
 *   sang hai bên, tờ lụa nhấc lên để lộ tấm thiệp.
 * Dùng useOpening như các màn khác (khóa cuộn, phát OPEN_EVENT trong cú chạm để phát nhạc).
 */
export function EuropeOpening(props: OpeningProps) {
  return props.kind === "vellum" ? <Vellum {...props} /> : <SealEnvelope {...props} />;
}

const DEFAULT_FLOWERS: Flower[] = ["rose-cream", "peony-blush", "fern"];

type Stage = ReturnType<typeof useOpening>["stage"];

/** Mặt bàn: nền vải lanh, ánh nắng, hoa thật đặt ở hai góc */
function Table({ stage, flowers, children }: { stage: Stage; flowers: Flower[]; children: ReactNode }) {
  const [a, b, c] = [flowers[0], flowers[1 % flowers.length], flowers[2 % flowers.length]];
  return (
    <div
      className={`eu-linen op-on-light op-fit fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6 text-center text-[var(--text)] transition-opacity duration-700 ${
        stage !== "closed" ? "is-open" : ""
      } ${stage === "leaving" ? "opacity-0" : ""}`}
    >
      <div className="eu-sunlight" aria-hidden />
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <FlowerPic name={c} className="eu-object eu-fade absolute -right-10 -top-8 w-40 rotate-[200deg] sm:w-56" style={{ animationDelay: "0.2s" }} />
        <FlowerPic name={a} className="eu-object eu-fade absolute -right-14 top-10 w-44 rotate-[20deg] sm:w-60" style={{ animationDelay: "0.35s" }} />
        <FlowerPic name={b} className="eu-object eu-fade absolute -bottom-10 -left-12 w-48 -rotate-12 sm:w-64" style={{ animationDelay: "0.5s" }} />
        <FlowerPic name={c} className="eu-object eu-fade absolute -left-14 bottom-28 w-36 rotate-[35deg] sm:w-48" style={{ animationDelay: "0.6s" }} />
      </div>
      {children}
    </div>
  );
}

function Invite({ headingFont, nameFont, guestName, delay }: { headingFont: string; nameFont: string; guestName?: string; delay: number }) {
  const tx = useInvText();
  return (
    <div className="eu-fade relative mt-8 min-h-16" style={{ animationDelay: `${delay}s` }}>
      <p className={`${headingFont} eu-spaced op-soft text-xs font-semibold`}>{tx.invited}</p>
      <p className={`${nameFont} mt-1 text-3xl text-[var(--accent)]`}>{guestName || tx.dearGuest}</p>
    </div>
  );
}

function Hint({ children, delay }: { children: ReactNode; delay: number }) {
  return (
    <p className="eu-fade pulse-text op-soft relative mt-6 text-[11px] font-semibold uppercase tracking-[0.3em]" style={{ animationDelay: `${delay}s` }}>
      {children}
    </p>
  );
}

/** Nội dung in trên tấm thiệp (dùng cho cả hai màn) */
function CardFace({ headingFont, nameFont, groomName, brideName, dateText, small }: OpeningProps & { small?: boolean }) {
  const tx = useInvText();
  return (
    <div className="absolute inset-[6%] flex flex-col items-center justify-center border border-[color-mix(in_oklab,var(--accent)_35%,transparent)] px-3 text-[var(--text)]">
      <p className={`${headingFont} eu-spaced op-soft font-semibold ${small ? "text-[8px]" : "text-[10px]"}`}>{tx.invitation}</p>
      <p className={`${headingFont} eu-spaced mt-3 ${small ? "text-sm" : "text-lg"} leading-snug`}>{groomName}</p>
      <p className={`${nameFont} ${small ? "text-xl" : "text-3xl"} leading-none text-[var(--accent)]`}>&amp;</p>
      <p className={`${headingFont} eu-spaced ${small ? "text-sm" : "text-lg"} leading-snug`}>{brideName}</p>
      <span className="my-3 h-px w-10 bg-[var(--accent)] opacity-60" />
      <p className={`${headingFont} op-soft font-semibold ${small ? "text-[9px]" : "text-xs"} tracking-[0.35em]`}>{dateText}</p>
    </div>
  );
}

/* ---------------- Phong bì niêm sáp ---------------- */

function SealEnvelope(props: OpeningProps) {
  const tx = useInvText();
  const { headingFont, nameFont, groomName, brideName, dateText, guestName } = props;
  const { stage, open } = useOpening(3000, 3800);
  if (stage === "open") return null;
  const flowers = props.flowers?.length ? props.flowers : DEFAULT_FLOWERS;
  const sprig = flowers.find((f) => f === "fern" || f === "leaf-dark" || f === "anemone-leaf") ?? flowers[flowers.length - 1];

  return (
    <Table stage={stage} flowers={flowers}>
      <div className="eu-leave relative">
        <p className={`${headingFont} eu-spaced eu-fade op-soft text-xs font-semibold`}>{tx.invitation}</p>
      </div>

      <div className="eu-stage eu-enter relative mt-10" style={{ animationDelay: "0.15s" }}>
        <div className="eu-env">
          {/* Lòng phong bì: giấy + lớp lót trơn nhuộm màu sáp (lộ ra khi mở nắp) */}
          <div className="eu-env-back eu-paper eu-env-drop">
            <div className="eu-liner eu-liner-back" />
          </div>

          <div className="eu-env-card eu-env-card-out eu-paper eu-card-shadow">
            <CardFace {...props} small />
          </div>

          {/* Túi phong bì: hai cánh bên + cánh đáy bằng giấy cotton thật, nếp gấp đổ bóng lên nhau */}
          <div className="eu-env-front eu-env-drop" aria-hidden>
            <div className="eu-fold eu-fold-side">
              <div className="eu-face eu-paper eu-face-l" />
            </div>
            <div className="eu-fold eu-fold-side">
              <div className="eu-face eu-paper eu-face-r" />
            </div>
            <div className="eu-fold eu-fold-bottom">
              <div className="eu-face eu-paper eu-face-b" />
            </div>
            <div className="eu-env-light" />
          </div>

          {/* Nắp phong bì: mặt ngoài giấy, mặt trong có lót hoa */}
          <div className="eu-flap-holder eu-env-drop">
            <div className="eu-env-flap" aria-hidden>
              <div className="eu-flap-out">
                <div className="eu-face eu-paper eu-face-flap" />
              </div>
              <div className="eu-flap-in">
                <div className="eu-face eu-paper eu-face-flap">
                  <div className="eu-liner eu-liner-flap" />
                </div>
              </div>
            </div>
          </div>

          <button type="button" onClick={open} aria-label={tx.breakSeal} className="eu-env-seal cursor-pointer">
            <FlowerPic name={sprig} className="eu-sprig pointer-events-none absolute -left-[55%] -top-[35%] w-[120%] -rotate-[35deg] drop-shadow" />
            <FlowerPic name={flowers[0]} className="eu-sprig pointer-events-none absolute -right-[38%] -top-[18%] w-[70%] rotate-12 drop-shadow" />
            <span className="eu-halo" />
            <span className="eu-halo" />
            <BreakableSeal
              id="eu-env-seal"
              groomName={groomName}
              brideName={brideName}
              font={headingFont}
              design={props.sealDesign}
              finish={props.sealFinish}
              className="h-full w-full"
            />
          </button>
        </div>
      </div>

      <div className="eu-leave relative">
        <div className="eu-fade relative mt-10" style={{ animationDelay: "0.7s" }}>
          {/* Mỗi tên giữ trọn một dòng: không để "THU / HÀ" bị ngắt giữa tên */}
          <p className={`${headingFont} eu-spaced text-balance text-xl font-medium leading-relaxed sm:text-2xl`}>
            <span className="whitespace-nowrap">{groomName}</span>
            <span className={`${nameFont} mx-3 text-3xl normal-case tracking-normal text-[var(--accent)]`}>&amp;</span>
            <span className="whitespace-nowrap">{brideName}</span>
          </p>
          <p className={`${headingFont} op-soft mt-2 text-sm font-semibold tracking-[0.4em]`}>{dateText}</p>
        </div>
        <Invite headingFont={headingFont} nameFont={nameFont} guestName={guestName} delay={0.9} />
        <Hint delay={1.2}>{tx.tapWaxSeal}</Hint>
      </div>
    </Table>
  );
}

/* ---------------- Giấy lụa + ruy băng satin ---------------- */

function Vellum(props: OpeningProps) {
  const tx = useInvText();
  const { headingFont, nameFont, groomName, brideName, dateText, guestName } = props;
  const { stage, open } = useOpening(2700, 3500);
  if (stage === "open") return null;
  const flowers = props.flowers?.length ? props.flowers : DEFAULT_FLOWERS;

  return (
    <Table stage={stage} flowers={flowers}>
      <div className="eu-vellum-stage eu-enter relative" style={{ animationDelay: "0.1s" }}>
        <div className="eu-v-card-wrap relative">
          <button
            type="button"
            onClick={open}
            aria-label={tx.untieRibbon}
            className="eu-v-card eu-paper eu-card-shadow relative block cursor-pointer rounded-[2px]"
          >
            <div className="eu-under-vellum absolute inset-0">
              <CardFace {...props} />
            </div>
            {/* Tờ giấy lụa in tên, phủ lên thiệp */}
            <span className="eu-v-sheet absolute flex flex-col items-center justify-start pt-[18%]">
              <span className={`${headingFont} eu-spaced op-soft text-[10px] font-semibold`}>Save the date</span>
              <span className={`${nameFont} mt-3 text-4xl leading-tight text-[var(--accent)]`}>
                {groomName.trim().split(/\s+/).pop()}
                <span className="mx-2 text-2xl">&amp;</span>
                {brideName.trim().split(/\s+/).pop()}
              </span>
            </span>
            <span className="eu-ribbon eu-ribbon-l absolute" style={{ "--ribbon": "var(--seal)" } as CSSProperties} />
            <span className="eu-ribbon eu-ribbon-r absolute" style={{ "--ribbon": "var(--seal)" } as CSSProperties} />
            <span className="eu-v-seal absolute">
              <span className="eu-halo" />
              <span className="eu-halo" />
              <BreakableSeal
                id="eu-v-seal"
                groomName={groomName}
                brideName={brideName}
                font={headingFont}
                design={props.sealDesign}
                finish={props.sealFinish}
                className="h-full w-full"
              />
            </span>
          </button>
        </div>
      </div>
      <div className="eu-leave relative">
        <Invite headingFont={headingFont} nameFont={nameFont} guestName={guestName} delay={0.6} />
        <p className={`${headingFont} eu-fade op-soft relative mt-1 text-xs font-semibold tracking-[0.4em]`} style={{ animationDelay: "0.8s" }}>
          {dateText}
        </p>
        <Hint delay={1}>{tx.tapRibbon}</Hint>
      </div>
    </Table>
  );
}
