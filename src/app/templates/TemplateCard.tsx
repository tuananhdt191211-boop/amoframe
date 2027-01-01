import Link from "next/link";
import { S, T } from "@/components/T";
import { LuxeDevice as Device } from "@/components/site/LuxeDevice";
import { display } from "@/components/site/Brand";
import { hrefIn, type SiteLang } from "@/lib/site-lang";
import { categoryLabel, categoryOf, openingLabel, type Template } from "@/templates";
import { TemplateHeart } from "./TemplateHeart";

/** Ruột một thẻ mẫu trong lưới (thư viện mẫu, trang phong cách); thẻ <li> do nơi gọi dựng. `lang` bỏ trống = theo nút VI / EN */
export function TemplateCard({ t, lang }: { t: Template; lang?: SiteLang }) {
  return (
    <>
      {/* Nút tim nằm ngoài thẻ <a> (không lồng nút trong link) */}
      <TemplateHeart id={t.id} lang={lang ?? "vi"} />
      {/* Không prefetch: mỗi trang xem trước kéo theo ảnh lớn và font của mẫu đó */}
      <Link href={hrefIn(lang ?? "vi", `/templates/${t.id}`)} prefetch={false} className="lx-card outline-none">
        <div className="relative">
          <span className={`lx-badge ${t.premium ? "lx-badge-premium" : "lx-badge-free"}`}>{t.premium ? "Premium" : <S k="free" lang={lang} />}</span>
          <Device t={t}>
            <span className="lx-peek">
              <S k="preview" lang={lang} /> <span aria-hidden>⟶</span>
            </span>
          </Device>
        </div>
        <div className="mt-4 flex items-center gap-2 sm:mt-5">
          {/* Bảng màu của mẫu: nền, màu nhấn, chữ */}
          <span className="flex shrink-0 -space-x-1" aria-hidden>
            {[t.colors.bg, t.colors.accent, t.colors.text].map((color, k) => (
              <span key={k} className="h-3 w-3 rounded-full ring-2 ring-[var(--lx-bg)]" style={{ background: color }} />
            ))}
          </span>
          <p className="min-w-0 truncate text-xs font-semibold text-[var(--lx-gold)]">
            <T lang={lang} vi={`${categoryLabel(categoryOf(t))} · ${openingLabel(t.opening)}`} en={`${categoryLabel(categoryOf(t), "en")} · ${openingLabel(t.opening, "en")}`} />
          </p>
        </div>
        <h2 className={`${display.className} lx-card-name mt-1 text-lg leading-tight sm:mt-1.5 sm:text-xl`}>{t.name}</h2>
        {/* Mô tả mẫu chỉ có tiếng Việt */}
        {lang !== "en" && (
          <p data-l={lang ? undefined : "vi"} className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--lx-dim)] sm:mt-1.5 sm:text-[13px]">
            {t.description}
          </p>
        )}
      </Link>
    </>
  );
}
