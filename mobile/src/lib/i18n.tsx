import { solarToLunar } from "@web/lunar";
import { getLocales } from "expo-localization";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { setApiLang } from "./api";
import { storage } from "./storage";

export type Lang = "vi" | "en";
export type Text = { vi: string; en: string };

const WEEKDAY = { vi: ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"], en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] };
const MONTH_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const parts = (key: string) => key.split("-").map(Number) as [number, number, number];

/** Ngày là chuỗi "YYYY-MM-DD" giờ Việt Nam: tính thẳng trên chuỗi, không phụ thuộc múi giờ của máy và bộ Intl của Hermes */
function makeI18n(lang: Lang) {
  const t = (vi: string, en: string) => (lang === "en" ? en : vi);
  const group = (n: number) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+$)/g, lang === "en" ? "," : ".");
  const num = (n: number) => `${n < 0 ? "-" : ""}${group(n)}`;
  const decimal = (n: number) => String(Math.round(n * 10) / 10).replace(".", lang === "en" ? "." : ",");
  return {
    lang,
    t,
    num,
    vnd: (n: number) => `${num(n)}đ`,
    /** 12.500.000 → "12,5tr" / "12.5M" */
    short: (n: number) => (Math.abs(n) >= 1e6 ? decimal(n / 1e6) + t("tr", "M") : Math.abs(n) >= 1e3 ? decimal(n / 1e3) + "k" : num(n)),
    /** "22/12", có năm nếu khác năm đang xem */
    dm: (key: string) => {
      const [, m, d] = parts(key);
      return `${d}/${m}`;
    },
    /** "Thứ ba, 22 tháng 12" */
    longDay: (key: string) => {
      const [y, m, d] = parts(key);
      const w = WEEKDAY[lang][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      return lang === "en" ? `${w}, ${d} ${MONTH_EN[m - 1]}` : `${w}, ${d} tháng ${m}`;
    },
    lunar: (key: string) => {
      const [y, m, d] = parts(key);
      const l = solarToLunar(d, m, y);
      return `${t("âm lịch", "lunar")} ${l.day}/${l.month}`;
    },
    month: (key: string) => {
      const [y, m] = parts(key);
      return lang === "en" ? `${MONTH_EN[m - 1]} ${y}` : `Tháng ${m}, ${y}`;
    },
    monthShort: (key: string) => {
      const [, m] = parts(key);
      return lang === "en" ? MONTH_EN[m - 1].slice(0, 3) : `Th ${m}`;
    },
  };
}

type I18n = ReturnType<typeof makeI18n> & { setLang: (l: Lang) => void };
const Ctx = createContext<I18n | null>(null);
const KEY = "lang";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang | null>(null);
  const apply = (l: Lang) => {
    setApiLang(l);
    set(l);
  };
  useEffect(() => {
    void storage.get(KEY).then((s) => apply(s === "vi" || s === "en" ? s : getLocales()[0]?.languageCode === "vi" ? "vi" : "en"));
  }, []);
  if (!lang) return null;
  const setLang = (l: Lang) => {
    apply(l);
    void storage.set(KEY, l);
  };
  return <Ctx.Provider value={{ ...makeI18n(lang), setLang }}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const c = useContext(Ctx);
  if (!c) throw new Error("useI18n phải nằm trong I18nProvider");
  return c;
}
