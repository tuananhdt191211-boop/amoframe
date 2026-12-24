/* eslint-disable @next/next/no-img-element -- ảnh đã nén hai cỡ lúc tải lên */
import type { CSSProperties, ReactNode } from "react";
import { photoUrl } from "@/lib/media";
import { SITE_NAME } from "@/lib/site";
import "./book.css";
import { Days } from "./Days";
import { LAYOUTS, coverSlots, designOf, type BookColor, type BookDesign, type FontKey } from "./designs";
import { FONTS } from "./fonts";
import { coverShots, dateDots, facesOf, type Book, type Face, type PhotoMap, type Shot } from "./model";

/**
 * Một mặt giấy của photobook. Ảnh thu nhỏ, bản xem trước và sách người nhận mở đều dùng chung,
 * mọi kích thước tính theo em (1em = 1% bề ngang trang) nên đừng dùng px hay đơn vị màn hình ở đây và trong book.css.
 */
type Edit = {
  /** Ô đang chọn; -1 = không ô nào */
  active: number;
  onPick: (slot: number) => void;
  label: (slot: number) => string;
};
type Props = { book: Book; photos: PhotoMap; face: Face; /** Ảnh cỡ nhỏ cho lưới */ thumb?: boolean; edit?: Edit };

const font = (k: FontKey, size: number): { className: string; style: CSSProperties } => ({ className: FONTS[k].cls, style: { fontSize: `${size * FONTS[k].k}em` } });
/** Thu chữ khi dài hơn `n` ký tự để tên và tiêu đề không tràn */
const fit = (size: number, n: number, text: string) => Math.round(size * Math.min(1, n / Math.max(1, text.length)) * 100) / 100;
const names = (b: Book, sep = " & ") => [b.nameA, b.nameB].filter(Boolean).join(sep);

export function BookPage({ book, photos, face, thumb = false, edit }: Props) {
  const { design, color } = designOf(book.designId);
  const vars = { "--cover": color.cover, "--on": color.on, "--paper": color.paper, "--ink": color.ink, "--accent": color.accent } as CSSProperties;
  const ctx: Ctx = { book, photos, design, color, thumb, edit };
  const hard = face.t === "cover" || face.t === "back";
  return (
    <div className={`pb pb-${design.key} ${hard ? "pb-hard" : `pb-sheet pb-s-${design.sheet}`}`} style={vars}>
      <div className="pb-in">{draw(face, ctx)}</div>
    </div>
  );
}

type Ctx = { book: Book; photos: PhotoMap; design: BookDesign; color: BookColor; thumb: boolean; edit?: Edit };

function draw(face: Face, x: Ctx): ReactNode {
  switch (face.t) {
    case "cover":
      return <Cover {...x} />;
    case "back":
      return (
        <div className="pb-back">
          <span {...font(x.design.title, 7)}>{names(x.book)}</span>
          <small>{SITE_NAME}</small>
        </div>
      );
    case "end":
      return <div className="pb-end" aria-hidden />;
    case "title":
      return <TitlePage {...x} />;
    case "days":
      return <DaysPage {...x} />;
    case "letter":
      return <LetterPage {...x} />;
    case "page":
      return <PhotoPage {...x} i={face.i} />;
  }
}

/** Một ô ảnh: ảnh cắt theo điểm người dùng chỉnh, viền theo kiểu sách. Khi sửa, ô bấm được để đổi ảnh. */
function Photo({ x, shot, slot, box, cls = "", bare = false }: { x: Ctx; shot: Shot | null; slot: number; box?: CSSProperties; cls?: string; bare?: boolean }) {
  const p = shot && x.photos[shot.id];
  const pos = `${shot?.x ?? 50}% ${shot?.y ?? 38}%`;
  const inside = (
    <span className="pb-crop">
      {p ? (
        <img
          src={photoUrl(p.key, x.thumb ? "sm" : "lg")}
          srcSet={x.thumb ? undefined : `${photoUrl(p.key, "sm")} 640w, ${photoUrl(p.key, "lg")} 1800w`}
          sizes={x.thumb ? undefined : "(min-width: 900px) 45vw, 95vw"}
          alt=""
          loading={x.thumb ? "lazy" : undefined}
          decoding="async"
          draggable={false}
          style={{ objectPosition: pos, transformOrigin: pos, transform: shot.z ? `scale(${shot.z})` : undefined }}
        />
      ) : (
        <span className="pb-empty" aria-hidden>＋</span>
      )}
    </span>
  );
  const className = `pb-ph ${bare ? "" : `pb-f-${x.design.frame}`} ${cls}`;
  if (!x.edit) return p ? <span className={className} style={box}>{inside}</span> : null;
  const { active, onPick, label } = x.edit;
  return (
    <button type="button" className={`${className} pb-pick`} style={box} aria-pressed={active === slot} aria-label={label(slot)} onClick={() => onPick(slot)}>
      {inside}
    </button>
  );
}

function PhotoPage(x: Ctx & { i: number }) {
  const page = x.book.pages[x.i];
  if (!page) return null;
  const { boxes, text, spots } = LAYOUTS[page.k];
  const full = page.k === "full";
  const { stickers } = x.design;
  // Trang nào dán hình gì là cố định theo số trang, mở lại vẫn y như cũ
  const stuck = stickers.length && (!boxes.length || page.s.some((s) => s && x.photos[s.id])) ? spots.filter((_, n) => n === 0 || (x.i + n) % 2 === 0) : [];
  const size = page.k === "words" ? (page.t.length > 180 ? 5 : 6.2) : 4.5;
  return (
    <>
      {page.k === "strip" && <span className="pb-strip" aria-hidden />}
      {boxes.map(([left, top, width, height, r], n) => (
        <Photo
          key={n}
          x={x}
          shot={page.s[n] ?? null}
          slot={n}
          bare={full || page.k === "strip"}
          cls={full ? "pb-full" : ""}
          box={{ left: `${left}em`, top: `${top}em`, width: `${width}em`, height: `${height}em`, rotate: x.design.tilt && r ? `${r}deg` : undefined, zIndex: n + 1 }}
        />
      ))}
      {stuck.map(([left, top, w, r], n) => (
        <img key={n} src={stickers[(x.i * 2 + n) % stickers.length]} alt="" className="pb-stick" loading="lazy" draggable={false} style={{ left: `${left}em`, top: `${top}em`, width: `${w}em`, rotate: `${r}deg` }} />
      ))}
      {page.t && (
        <p className={`pb-text pb-t-${page.k}`} style={{ left: `${text[0]}em`, top: `${text[1]}em`, width: `${text[2]}em`, height: `${text[3]}em` }}>
          <span {...font(x.design.hand, size)}>{page.t}</span>
        </p>
      )}
      <span className="pb-folio" aria-hidden>{x.i + 1}</span>
    </>
  );
}

function TitlePage({ book, design }: Ctx) {
  const who = names(book);
  return (
    <div className="pb-title">
      <span className="pb-mark" aria-hidden />
      {book.title && <h2 {...font(design.title, fit(11, 15, book.title))}>{book.title}</h2>}
      {who && <p {...font(design.hand, 6)}>{who}</p>}
      {book.since && <p className="pb-date">{dateDots(book.since)}</p>}
      {book.note && <p className="pb-note"><span {...font(design.hand, 4.6)}>{book.note}</span></p>}
    </div>
  );
}

function DaysPage({ book, design }: Ctx) {
  return (
    <div className="pb-days">
      <Heart />
      {book.since ? (
        <>
          <p {...font(design.title, 19)}><Days since={book.since} /></p>
          <p {...font(design.hand, 5)}>ngày bên nhau</p>
          <p className="pb-date">từ {dateDots(book.since)}</p>
        </>
      ) : (
        <p {...font(design.title, fit(10, 16, names(book)))}>{names(book)}</p>
      )}
    </div>
  );
}

function LetterPage({ book, design }: Ctx) {
  const n = book.letter.length + book.letter.split("\n").length * 22;
  return (
    <div className="pb-letter">
      <p {...font(design.hand, n > 620 ? 3.7 : n > 420 ? 4.2 : n > 240 ? 4.8 : 5.6)}>{book.letter}</p>
      <p className="pb-sign"><span {...font(design.title, fit(7.4, 16, names(book)))}>{names(book)}</span></p>
      <span className="pb-mark" aria-hidden />
    </div>
  );
}

const Heart = () => (
  <svg viewBox="0 0 24 24" className="pb-heart-ico" fill="currentColor" aria-hidden>
    <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.9 1.2 5.4 3 1.5-1.8 3.3-3 5.4-3 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z" />
  </svg>
);

/* ───────────── Bìa ───────────── */

function Cover(x: Ctx) {
  const { book, design } = x;
  const shots = coverShots(book);
  const pic = (cls: string, bare = true, slot = 0) => <Photo key={slot} x={x} shot={shots[slot] ?? null} slot={slot} cls={cls} bare={bare} />;
  const who = names(book);
  const title = (size: number, n = 14) => (book.title ? <h2 {...font(design.title, fit(size, n, book.title))}>{book.title}</h2> : null);
  const date = book.since ? dateDots(book.since) : "";
  const sticker = (i: number, style: CSSProperties) => <img src={design.stickers[i]} alt="" className="pb-stick" draggable={false} style={style} />;

  switch (design.key) {
    case "linen":
      return <div className="cv-linen">{pic("cv-inset")}{title(9.4)}<p>{who}</p><small>{date}</small></div>;
    case "booth":
      return (
        <div className="cv-booth">
          <div className="cv-strip">
            {Array.from({ length: coverSlots(design) }, (_, i) => pic("", true, i))}
            <span {...font("mali", 3)}>{date || who}</span>
          </div>
          <div className="cv-side">{title(10.5, 9)}<p {...font(design.hand, 4.6)}>{who}</p></div>
          {sticker(1, { left: "8em", top: "3em", width: "19em", rotate: "-14deg" })}
          {sticker(2, { left: "70em", top: "14em", width: "20em", rotate: "10deg" })}
          {sticker(4, { left: "68em", top: "106em", width: "21em", rotate: "-8deg" })}
        </div>
      );
    case "magazine":
      return (
        <div className="cv-mag">
          {pic("pb-full")}
          <b {...font("anton", 31)}>LOVE</b>
          <span className="cv-issue">Số đặc biệt{date && ` · ${date}`}</span>
          <div className="cv-lines">{title(12.5, 14)}<p>{who}</p><small>Chuyện tình được kể bằng ảnh</small></div>
          <i className="cv-bar" aria-hidden />
        </div>
      );
    case "scrap":
      return (
        <div className="cv-scrap">
          {pic("cv-taped pb-f-tape")}
          <div className="cv-label">{title(9.4, 16)}<p {...font(design.hand, 5)}>{who}{date && `, ${date}`}</p></div>
          {sticker(0, { left: "70em", top: "78em", width: "25em", rotate: "9deg" })}
          {sticker(1, { left: "3em", top: "6em", width: "19em", rotate: "-16deg" })}
        </div>
      );
    case "polaroid":
      return (
        <div className="cv-pola">
          <span className="cv-shade" aria-hidden />
          <div className="cv-card">{pic("")}<span {...font("dancing", fit(7, 14, who))}>{who}</span></div>
          {title(10.5, 15)}
          <small>{date}</small>
          {sticker(0, { left: "72em", top: "11em", width: "19em", rotate: "14deg" })}
          {sticker(2, { left: "4em", top: "76em", width: "17em", rotate: "-18deg" })}
        </div>
      );
    case "film":
      return (
        <div className="cv-film">
          <div className="cv-neg">{pic("")}<em {...font("vt323", 5)}>{date.replaceAll(".", " ")}</em></div>
          {title(13, 14)}
          <p {...font(design.hand, 4.2)}>{who}</p>
          <small>AMO 400 · 36 KIỂU</small>
        </div>
      );
    case "news":
      return (
        <div className="cv-news">
          <header><span>Số 01</span><span>{date || "Số đặc biệt"}</span><span>Giá: một cái ôm</span></header>
          <b {...font("prata", 10.6)}>Tin Yêu Nhật Báo</b>
          {title(9, 18)}
          {pic("")}
          <div className="cv-cols">
            <p>{book.note || "Tòa soạn xác nhận: hai người trong ảnh đang rất hạnh phúc."}</p>
            <p>Phóng viên ghi nhận {who || "hai bạn"} vẫn nắm tay nhau suốt buổi. Toàn bộ hình ảnh ở các trang trong.</p>
          </div>
        </div>
      );
    case "heart":
      return (
        <div className="cv-heart">
          {pic("cv-heartpic")}
          {title(10.5, 16)}
          <p {...font("dancing", 6)}>{who}</p>
          <small>{date}</small>
        </div>
      );
    case "minimal":
      return <div className="cv-min"><small>{date}</small>{pic("")}<div>{title(6.6, 26)}<p>{who}</p></div></div>;
    case "floral":
      return (
        <div className="cv-floral">
          {pic("cv-arch")}
          {title(12, 15)}
          <p {...font("cormorant", 5)}>{who}</p>
          {sticker(0, { left: "2em", top: "66em", width: "36em", rotate: "-12deg" })}
          {sticker(2, { left: "62em", top: "62em", width: "36em", rotate: "8deg" })}
          {sticker(1, { left: "66em", top: "4em", width: "25em", rotate: "20deg" })}
        </div>
      );
    case "silk":
      return (
        <div className="cv-silk">
          <span className="cv-gold" aria-hidden />
          {pic("cv-oval")}
          {title(9.4, 15)}
          <p {...font("garamond", 5.4)}>{who}</p>
          <small>{date}</small>
        </div>
      );
    case "music":
      return (
        <div className="cv-music">
          <small>Đang phát</small>
          {pic("cv-art")}
          <div className="cv-song"><div>{title(7, 18)}<p {...font(design.hand, 4.4)}>{who}</p></div><Heart /></div>
          <span className="cv-time" aria-hidden><i /></span>
          <span className="cv-mins" aria-hidden><span>5:20</span><span>13:14</span></span>
          <svg viewBox="0 0 120 30" className="cv-ctl" fill="currentColor" aria-hidden>
            <path d="M10 8v14h3V8zM29 8 15 15l14 7zM91 8v14l14-7zM107 8v14h3V8z" />
            <circle cx="60" cy="15" r="14" />
            <path d="M54.5 8.5h4v13h-4zM61.5 8.5h4v13h-4z" fill="var(--cover)" />
          </svg>
        </div>
      );
  }
}

/** Bìa sách làm ảnh thu nhỏ trong bộ sưu tập và trang quản lý */
export function BookCover({ book, photos }: { book: Book; photos: PhotoMap }) {
  return <BookPage book={book} photos={photos} face={facesOf(book.pages.length)[0]} thumb />;
}
