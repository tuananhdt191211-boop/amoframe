"use client";

import { useState } from "react";
import { canChiYear, solarToLunar } from "@/lib/lunar";
import type { SiteLang } from "@/lib/site-lang";
import { display } from "./landing-fonts";

/** Ngày cưới mẫu (cùng ngày với thiệp mẫu) */
const SAMPLE = "2027-12-20";

/**
 * Khối ngày cưới như in trên thiệp Việt (thứ, ngày, tháng, dòng "nhằm ngày"), phóng lớn và chọn được ngày:
 * ngày âm tính thật bằng src/lib/lunar.ts, đúng như trên thiệp của khách.
 */
export function LunarDate({ lang, title, label }: { lang: SiteLang; title: string; label: string }) {
  const [value, setValue] = useState(SAMPLE);
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 5));
  const lunar = solarToLunar(day, month, year);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === "en" ? "en-US" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh", ...o }).format(date);

  return (
    <div className="hm-day" data-mo="off">
      <div className="hm-day-ask">
        <h2 className={display.className}>{title}</h2>
        <label>
          <span>{label}</span>
          <input
            type="date"
            value={value}
            min="1950-01-01"
            max="2099-12-31"
            // Đang gõ dở (ô trống, năm chưa đủ bốn số) thì giữ ngày đang hiện
            onChange={(e) => /^(19[5-9]|20\d)\d-/.test(e.target.value) && setValue(e.target.value)}
          />
        </label>
      </div>
      <figure aria-live="polite">
        <div key={value} className={`${display.className} hm-day-sheet`}>
          <span>{part({ weekday: "long" })}</span>
          <strong>{day}</strong>
          <span>{lang === "en" ? part({ month: "long" }) : `Tháng ${month}`}</span>
        </div>
        <figcaption className={display.className}>
          {lang === "en"
            ? `Lunar date: day ${lunar.day}, month ${lunar.month}${lunar.leap ? " (leap)" : ""}, ${canChiYear(lunar.year)}`
            : `Nhằm ngày ${lunar.day} tháng ${lunar.month}${lunar.leap ? " nhuận" : ""} năm ${canChiYear(lunar.year)}`}
        </figcaption>
      </figure>
    </div>
  );
}
