import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { T, type L } from "@/components/T";
import { sellerInfo } from "@/lib/settings";

/*
 * Khung chung cho trang pháp lý song ngữ (/terms, /refund-policy): đầu trang, mục lục, các mục đánh số, chân trang.
 * Như /privacy: mỗi đoạn có hai bản trong <T>, mỗi mục chỉ một id. Sửa nội dung thì sửa cả hai bản.
 */

export type Toc = [string, L][];

export function LegalShell({
  title,
  updated,
  intro,
  toc,
  children,
}: {
  title: { vi: ReactNode; en: ReactNode };
  updated: string;
  intro: L;
  toc: Toc;
  children: ReactNode;
}) {
  return (
    <div className="lx-page">
      <SiteHeader />

      <main className="mx-auto max-w-3xl px-5 pb-24 pt-14">
        <h1 className={`${display.className} mt-5 text-4xl leading-tight sm:text-5xl`}>
          <T vi={title.vi} en={title.en} />
        </h1>
        <p className="mt-4 text-sm text-stone-500">
          <T vi="Cập nhật lần cuối:" en="Last updated:" /> {updated}
        </p>
        <p className="mt-6 leading-relaxed text-[var(--lx-ink)]/90">
          <T vi={intro.vi} en={intro.en} />
        </p>

        <nav className="mt-10 rounded-2xl border border-[var(--lx-line)] bg-white p-5" aria-label="Mục lục · Contents">
          <p className="text-xs font-semibold text-[var(--lx-gold)]">
            <T vi="Mục lục" en="Contents" />
          </p>
          <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
            {toc.map(([id, label], i) => (
              <li key={id}>
                <a href={`#${id}`} className="text-stone-500 transition hover:text-[var(--lx-ink)]">
                  {i + 1}. <T vi={label.vi} en={label.en} />
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-12 space-y-12">{children}</div>

        <p className="mt-14 flex flex-wrap gap-x-5 gap-y-1 border-t border-[var(--lx-line)] pt-6 text-sm text-stone-500">
          <Link href="/terms" className="transition hover:text-[var(--lx-ink)]">
            <T vi="Điều khoản sử dụng" en="Terms of use" />
          </Link>
          <Link href="/refund-policy" className="transition hover:text-[var(--lx-ink)]">
            <T vi="Chính sách hoàn tiền" en="Refund policy" />
          </Link>
          <Link href="/privacy" className="transition hover:text-[var(--lx-ink)]">
            <T vi="Chính sách quyền riêng tư" en="Privacy policy" />
          </Link>
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}

export function LegalSection({ toc, n, children }: { toc: Toc; n: number; children: ReactNode }) {
  const [id, title] = toc[n - 1];
  return (
    <section id={id} className="scroll-mt-24 border-t border-[var(--lx-line)] pt-10">
      <h2 className={`${display.className} text-2xl sm:text-3xl`}>
        {n}. <T vi={title.vi} en={title.en} />
      </h2>
      <div className="lx-prose mt-5">{children}</div>
    </section>
  );
}

/** Một đoạn hai ngôn ngữ */
export function P({ vi, en }: { vi: ReactNode; en: ReactNode }) {
  return (
    <p>
      <T vi={vi} en={en} />
    </p>
  );
}

export function Li({ vi, en }: { vi: ReactNode; en: ReactNode }) {
  return (
    <li>
      <T vi={vi} en={en} />
    </li>
  );
}

const linkCls = "text-[var(--lx-gold-hi)] underline underline-offset-4";

/** Người bán + email / Zalo hỗ trợ do admin nhập ở /admin/settings (tab Đăng nhập & hỗ trợ); đọc mỗi request */
async function Seller() {
  await connection();
  const s = await sellerInfo().catch(() => ({ name: null, address: null, taxId: null, email: null, zalo: null }));
  const rows: [L, ReactNode][] = [];
  if (s.name) rows.push([{ vi: "Người bán", en: "Seller" }, s.name]);
  if (s.address) rows.push([{ vi: "Địa chỉ", en: "Address" }, s.address]);
  if (s.taxId) rows.push([{ vi: "Mã số thuế", en: "Tax ID" }, s.taxId]);
  if (s.email)
    rows.push([
      { vi: "Email", en: "Email" },
      <a key="e" href={`mailto:${s.email}`} className={linkCls}>
        {s.email}
      </a>,
    ]);
  if (s.zalo)
    rows.push([
      { vi: "Zalo hỗ trợ", en: "Support on Zalo" },
      <a key="z" href={s.zalo.url} target="_blank" rel="noopener noreferrer" className={linkCls}>
        {s.zalo.phone}
      </a>,
    ]);
  if (!rows.length) return <P vi="Thông tin liên hệ đang được cập nhật và sẽ hiện tại đây." en="Contact details are being updated and will appear here." />;
  return (
    <ul>
      {rows.map(([label, value]) => (
        <li key={label.en}>
          <T vi={label.vi} en={label.en} />: {value}
        </li>
      ))}
    </ul>
  );
}

export function SellerInfo() {
  return (
    <Suspense
      fallback={
        <p className="text-stone-500">
          <T vi="Đang tải thông tin liên hệ…" en="Loading contact details…" />
        </p>
      }
    >
      <Seller />
    </Suspense>
  );
}
