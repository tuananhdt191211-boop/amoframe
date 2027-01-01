"use client";
/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/mau */

import Link from "next/link";
import { useState } from "react";
import { Film } from "@/components/motion/Film";
import type { FilmId } from "@/components/motion/films";
import { display } from "./landing-fonts";

type Option = { film: FilmId; name: string; href: string };
type Copy = { groom: string; bride: string; create: string; preview: string; pick: string };

/** Độ dài tên tối đa: vừa bề ngang tờ thiệp, và link ?next= (safeNext nhận tối đa 500 ký tự) */
const MAX = 20;

/**
 * Trang chủ: khách gõ tên hai người, chọn một kiểu mở, phim chạy rồi in đúng tên đó lên thiệp.
 * Nút tạo thiệp mang theo tên đã gõ (?chure= & codau=, đọc ở /dashboard/new) để không phải nhập lại.
 */
export function TryOpening({ options, copy, next, signup }: { options: Option[]; copy: Copy; next: string; signup: string }) {
  const [at, setAt] = useState(0);
  const [groom, setGroom] = useState("");
  const [bride, setBride] = useState("");
  const now = options[at];
  const names = [groom.trim() || "Minh Khang", bride.trim() || "Thu Hà"];

  const q = new URLSearchParams(next.split("?")[1]);
  if (groom.trim()) q.set("chure", groom.trim());
  if (bride.trim()) q.set("codau", bride.trim());
  const create = `${signup}?next=${encodeURIComponent(`${next.split("?")[0]}${q.size ? `?${q}` : ""}`)}`;

  const printed = (
    <span className={`${display.className} hm-try-names`} style={{ "--len": Math.max(names[0].length, names[1].length + 2, 9) } as React.CSSProperties}>
      <span>{names[0]}</span>
      <span>&amp; {names[1]}</span>
    </span>
  );

  return (
    <div className="hm-try">
      <div className="hm-try-side">
        <div className="hm-try-fields">
          <label>
            <span>{copy.groom}</span>
            <input value={groom} onChange={(e) => setGroom(e.target.value)} maxLength={MAX} placeholder="Minh Khang" autoComplete="off" />
          </label>
          <label>
            <span>{copy.bride}</span>
            <input value={bride} onChange={(e) => setBride(e.target.value)} maxLength={MAX} placeholder="Thu Hà" autoComplete="off" />
          </label>
        </div>
        <ul className="hm-try-list" aria-label={copy.pick}>
          {options.map((o, i) => (
            <li key={o.film}>
              <button type="button" aria-pressed={i === at} onClick={() => setAt(i)}>
                <img src={`/phim/${o.film}.webp`} alt="" width={720} height={1280} loading="lazy" />
                <span className={display.className}>{o.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="hm-actions">
          <Link href={create} prefetch={false} className="hm-btn hm-btn-primary">
            {copy.create}
          </Link>
          <Link href={now.href} prefetch={false} className="hm-browse">
            {copy.preview}
          </Link>
        </div>
      </div>
      {/* key: đổi kiểu mở thì phim chạy lại từ đầu; gõ tên chỉ đổi chữ in, không chạy lại */}
      <Film key={now.film} id={now.film} className="hm-try-film" eager>
        {now.film === "cua-do" ? (
          <>
            <img src="/mau/white-lg.webp" alt="" className="object-[50%_85%]" />
            <span className="hm-try-door">{printed}</span>
          </>
        ) : (
          printed
        )}
      </Film>
    </div>
  );
}
