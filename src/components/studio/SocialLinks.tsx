import { Icon } from "@/components/MenuIcon";
import type { ReactNode } from "react";
import { LINK_KINDS, LINK_META, linkLabel, type LinkKind } from "@/lib/studio-links";

/** Biểu tượng mạng xã hội (SVG đơn sắc, theo màu chữ) */
export function SocialIcon({ kind, className = "h-5 w-5" }: { kind: LinkKind | "zalo"; className?: string }) {
  const p = { viewBox: "0 0 24 24", className, "aria-hidden": true } as const;
  switch (kind) {
    case "instagram":
      return (
        <svg {...p} fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "facebook":
      return (
        <svg {...p} fill="currentColor">
          <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg {...p} fill="currentColor">
          <path d="M16.6 3c.3 2.2 1.6 3.6 3.9 3.8v2.6c-1.4.1-2.7-.3-3.9-1.1v6.3c0 3.4-2.4 5.9-5.8 5.9A5.6 5.6 0 0 1 5.2 15c0-3.5 2.9-6 6.5-5.5v2.8c-1.6-.4-3.6.5-3.6 2.7 0 1.5 1.2 2.8 2.8 2.8 1.8 0 2.9-1.1 2.9-3.2V3z" />
        </svg>
      );
    case "zalo":
      return (
        <svg {...p} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-.9 0-1.8-.1-2.6-.3L5 19.5l1.2-3.6C4.5 14.6 3.5 12.9 3.5 11 3.5 7.1 7.3 4 12 4z" strokeLinejoin="round" />
          <path d="M8.5 9.5h3l-3 3.5h3M14 9.5v3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg {...p} fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9S14.6 18.4 12 21M12 3C9.4 5.6 8.2 8.6 8.2 12s1.2 6.4 3.8 9" />
        </svg>
      );
  }
}

const TONE: Record<LinkKind | "zalo", string> = {
  website: "from-stone-700 to-stone-900",
  instagram: "from-[#f58529] via-[#dd2a7b] to-[#8134af]",
  facebook: "from-[#1877f2] to-[#0b5fcc]",
  tiktok: "from-[#111] to-[#333]",
  zalo: "from-[#0068ff] to-[#0050c8]",
};

type Links = { websiteUrl: string | null; instagramUrl: string | null; facebookUrl: string | null; tiktokUrl: string | null };

/** Danh sách liên kết của hồ sơ: mỗi dòng một biểu tượng màu + tên tài khoản */
export function SocialList({ links, zalo }: { links: Links; zalo?: { href: string; phone: string } | null }) {
  const rows: { kind: LinkKind | "zalo"; href: string; label: ReactNode; name: string }[] = [];
  for (const k of LINK_KINDS) {
    const href = links[LINK_META[k].field as keyof Links];
    if (href) rows.push({ kind: k, href, label: linkLabel(k, href), name: LINK_META[k].label });
  }
  if (zalo) rows.push({ kind: "zalo", href: zalo.href, label: zalo.phone, name: "Zalo" });
  if (!rows.length) return null;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.kind}>
          <a
            href={r.href}
            target="_blank"
            rel="noopener noreferrer nofollow me"
            className="group flex items-center gap-3 rounded-2xl p-2 transition hover:bg-stone-50"
          >
            <span className={`grid h-10 w-10 shrink-0 place-content-center rounded-xl bg-gradient-to-br text-white shadow-sm transition group-hover:scale-105 ${TONE[r.kind]}`}>
              <SocialIcon kind={r.kind} />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-xs font-semibold text-stone-500">{r.name}</span>
              <span className="block truncate font-semibold text-stone-900 group-hover:text-rose-600">{r.label}</span>
            </span>
            <span className="ml-auto text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-rose-500" aria-hidden>
              <Icon name="external" />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Hàng nút tròn nhỏ ở đầu trang Studio */
export function SocialButtons({ links }: { links: Links }) {
  const kinds = LINK_KINDS.filter((k) => links[LINK_META[k].field as keyof Links]);
  if (!kinds.length) return null;
  return (
    <div className="flex gap-2">
      {kinds.map((k) => (
        <a
          key={k}
          href={links[LINK_META[k].field as keyof Links]!}
          target="_blank"
          rel="noopener noreferrer nofollow me"
          aria-label={LINK_META[k].label}
          title={LINK_META[k].label}
          className={`grid h-10 w-10 place-content-center rounded-full bg-gradient-to-br text-white shadow-sm transition hover:shadow-md ${TONE[k]}`}
        >
          <SocialIcon kind={k} className="h-[18px] w-[18px]" />
        </a>
      ))}
    </div>
  );
}
