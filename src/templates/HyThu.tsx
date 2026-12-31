import "./hy-thu.css";

type Letter = {
  font: string;
  groom: string;
  bride: string;
  initials: string;
  date: string;
  title?: string;
  salutation?: string;
  guest?: string;
  hint?: string;
};

/** Shared artwork for the invitation and its smaller gallery cover. */
export function HyThu({ font, groom, bride, initials, date, title, salutation, guest, hint }: Letter) {
  const length = groom.length + bride.length + 2;
  return (
    <span className="hy-scene">
      <span className="hy-bouquet" aria-hidden />
      <span className="hy-bouquet hy-bottom" aria-hidden />
      <span className="hy-content">
        <span className="hy-heading">
          {title && <span className="hy-label">{title}</span>}
          <span className={`hy-names ${font}`} style={{ fontSize: `min(${Math.min(14, Math.max(7, 138 / length))}cqw, 8cqh, 78px)` }}>
            {groom} <i>&amp;</i> {bride}
          </span>
          <span className="hy-date">{date}</span>
        </span>
        <span className="hy-envelope" aria-hidden>
          <span className="hy-letter"><span className={font} style={{ fontSize: `${Math.min(1.48, 48 / length)}em` }}>{groom} &amp; {bride}</span>{date}</span>
          <span className="hy-pocket" />
          <span className="hy-flap" />
          <span className="hy-wax"><span>{initials}</span></span>
        </span>
        {guest && <span className="hy-guest">
          <span className="hy-label">{salutation}</span>
          <span className="hy-recipient">{guest}</span>
          <span className="hy-hint">✧　{hint}　✧</span>
        </span>}
      </span>
    </span>
  );
}
