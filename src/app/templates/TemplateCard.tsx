import Link from "next/link";
import { S, T } from "@/components/T";
import { display } from "@/components/site/Brand";
import { hrefIn, type SiteLang } from "@/lib/site-lang";
import { openingLabel, type Template } from "@/templates";
import { TemplateCover } from "@/templates/TemplateCover";
import { playOf } from "./play-of";
import { TemplateHeart } from "./TemplateHeart";

/** Một thẻ mẫu trong lưới (thư viện mẫu, trang phong cách, mẫu gần giống). `lang` bỏ trống = theo nút VI / EN */
export function TemplateCard({ t, lang, as: H = "h2" }: { t: Template; lang?: SiteLang; as?: "h2" | "h3" }) {
  return (
    <div className="lx-card">
      <div className="lx-cover" {...playOf(t)}>
        <TemplateCover template={t} />
      </div>
      <div className="lx-caption">
        <H className={`${display.className} lx-card-name`}>
          {/* Không prefetch: mỗi trang xem trước kéo theo ảnh lớn và font của mẫu đó. Vùng bấm phủ cả thẻ (::after) */}
          <Link href={hrefIn(lang ?? "vi", `/templates/${t.id}`)} prefetch={false}>
            {t.name}
          </Link>
        </H>
        <TemplateHeart id={t.id} lang={lang ?? "vi"} />
        <p>
          <T lang={lang} vi={openingLabel(t.opening)} en={openingLabel(t.opening, "en")} />
          <span className={t.premium ? undefined : "is-free"}>{t.premium ? "Premium" : <S k="free" lang={lang} />}</span>
        </p>
      </div>
    </div>
  );
}
