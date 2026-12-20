/** Biểu tượng nét mảnh cho thanh công cụ nông trại (currentColor, 24x24) */

type P = { className?: string };
const S = ({ className = "size-6", children }: P & { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

export const HandIcon = (p: P) => (
  <S {...p}>
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6.5 7-2.5 0-4-1.2-5.3-3.2L3.6 14a1.5 1.5 0 0 1 2.5-1.6L8 15" />
  </S>
);
export const HoeIcon = (p: P) => (
  <S {...p}>
    <path d="M4 20 15 9M13 5l6 6M13 5c1-2 3-2.5 4-1.5l3 3c1 1 .5 3-1.5 4" />
  </S>
);
export const CanIcon = (p: P) => (
  <S {...p}>
    <path d="M5 10h9v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM14 12l5-4 2 1M8 10a3 3 0 0 1 3-3M5 13H3" />
    <path d="M20 12v1M21.5 14.5v1M19 15v1" />
  </S>
);
export const WeedIcon = (p: P) => (
  <S {...p}>
    <path d="M12 21V11M12 14c-2-1-4-3-4-6 2 0 4 2 4 6zM12 12c2-1 4-3 4-6-2 0-4 2-4 6zM7 21c0-3-1-5-3-6M17 21c0-3 1-5 3-6M3 21h18" />
  </S>
);
export const BugIcon = (p: P) => (
  <S {...p}>
    <ellipse cx="12" cy="14" rx="4.5" ry="5.5" />
    <path d="M12 8.5V19.5M9.5 6.5 8 4.5M14.5 6.5 16 4.5M7.5 12H4M7.5 16H4.5M16.5 12H20M16.5 16h3" />
    <circle cx="12" cy="7.5" r="2" />
  </S>
);
export const SackIcon = (p: P) => (
  <S {...p}>
    <path d="M9 4h6l-1.5 3c4 1.5 6 5 6 9a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4c0-4 2-7.5 6-9z" />
    <path d="M9.5 7h5M10 14c1-1 3-1 4 0M12 12v5" />
  </S>
);
export const SeedIcon = (p: P) => (
  <S {...p}>
    <path d="M12 20c-4 0-6-3-6-6 0-4 3-8 6-10 3 2 6 6 6 10 0 3-2 6-6 6z" />
    <path d="M12 9v8M12 13l-2-2M12 15l2-2" />
  </S>
);
export const ShopIcon = (p: P) => (
  <S {...p}>
    <path d="M3 9 5 4h14l2 5M3 9h18M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3M5 12v8h14v-8M10 20v-5h4v5" />
  </S>
);
export const BarnIcon = (p: P) => (
  <S {...p}>
    <path d="M3 10 12 4l9 6v10H3zM8 20v-7h8v7M8 13l8 7M16 13l-8 7" />
  </S>
);
export const FriendsIcon = (p: P) => (
  <S {...p}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M18 14c2 .6 3 2.3 3 5" />
  </S>
);
export const LogIcon = (p: P) => (
  <S {...p}>
    <path d="M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4" />
  </S>
);
export const PotIcon = (p: P) => (
  <S {...p}>
    <path d="M4 10h16v3a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7zM2 10h20M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2" />
  </S>
);
export const BasketIcon = (p: P) => (
  <S {...p}>
    <path d="M3 10h18l-2 10H5zM7 10l4-6M17 10l-4-6M9 14v3M12 14v3M15 14v3" />
  </S>
);
export const LockIcon = (p: P) => (
  <S {...p}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </S>
);
export const FishIcon = (p: P) => (
  <S {...p}>
    <path d="M3 12c2-3.5 5-5 8-5s5.5 1.5 7 5c-1.5 3.5-4 5-7 5s-6-1.5-8-5zM18 12l3.5-3.5v7zM7.5 11h.01" />
  </S>
);
export const NetIcon = (p: P) => (
  <S {...p}>
    <path d="M14 10 21 3M5 9a6 6 0 1 0 10 6M5 9l10 6M7 15l4-8M10 17l3-8" />
  </S>
);
export const BookIcon = (p: P) => (
  <S {...p}>
    <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7M8 11h5" />
  </S>
);
export const BroomIcon = (p: P) => (
  <S {...p}>
    <path d="M19 3 12 10M9 9l6 6-2 6c-3 0-7-2-9-5l5-7zM7 14l3 3" />
  </S>
);
export const ExpandIcon = (p: P) => (
  <S {...p}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </S>
);
