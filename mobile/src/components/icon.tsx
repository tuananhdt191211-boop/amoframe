import Svg, { Path } from "react-native-svg";
import { useColors, type ColorName } from "@/lib/theme";

const PATHS = {
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  album: "M3 7h14v13H3zM7 7V4h14v13h-4M6 17l4-5 3 3 1-1 3 3",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c.5-4 3-6 6-6s5.5 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 3 3.2 6",
  studio: "M4 9h16v11H4zM4 9l2-5h12l2 5M9 20v-6h6v6",
  plus: "M12 5v14M5 12h14",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  x: "M6 6l12 12M18 6 6 18",
  ok: "M5 12.5l4.5 4.5L19 7.5",
  heart: "M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7.5 4.2 4.2 0 0 1 20 9.2C20 15 12 20 12 20z",
  phone: "M6 4h4l1.5 4.5L9 10a11 11 0 0 0 5 5l1.5-2.5L20 14v4c0 1.5-1 2-2 2C10.5 20 4 13.5 4 6c0-1 .5-2 2-2z",
  pin: "M12 21s7-6.5 7-11.5A7 7 0 0 0 5 9.5C5 14.5 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  share: "M12 15V4M8 7.5 12 4l4 3.5M5 12v8h14v-8",
  up: "M12 19V7M7 11.5 12 7l5 4.5M5 4h14",
  doc: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5",
  money: "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.5 12h.01M17.5 12h.01",
  copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2",
  note: "M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 17h4",
  web: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9c-3-3-3.5-6-3.5-9S9 6 12 3z",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2.5h-15zM10 21h4",
  star: "M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.7-5 2.7 1.1-5.5L4 9.7 9.6 9z",
  print: "M7 9V4h10v5M5 9h14v8h-2M7 17H5V9M7 14h10v6H7z",
  store: "M4 10h16v10H4zM4 10l1.5-6h13l1.5 6M10 20v-6h4v6",
  disk: "M4 5h16v14H4zM4 13h16M8 16h.01",
  exit: "M14 4H5v16h9M10 12h11M17.5 8.5 21 12l-3.5 3.5",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, color = "ink", filled }: { name: IconName; size?: number; color?: ColorName | `#${string}`; filled?: boolean }) {
  const c = useColors();
  const stroke = color.startsWith("#") ? color : c[color as ColorName];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? stroke : "none"} stroke={stroke} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <Path d={PATHS[name]} />
    </Svg>
  );
}

const A =
  "M167 551Q130 603 122.5 634Q115 665 134 678.5Q153 692 194 693L189 713Q161 711 131 710.5Q101 710 75 710Q50 710 33 710.5Q16 711 0 713L5 693Q19 690 34 680.5Q49 671 67 653Q85 635 105 606L536 0Q540 0 543.5 0Q547 0 551 0L591 629Q594 665 609.5 678.5Q625 692 640 693L636 713Q616 711 586 710.5Q556 710 527 710Q491 710 459 710.5Q427 711 407 713L411 693Q459 691 479 675.5Q499 660 497 609L470 115L477 113ZM247 425H539L531 445H229Z";

/** Chữ A trong hai chiếc nhẫn: dấu của Amoframe */
export function Mark({ size = 64, color = "#f3d9c1" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <Path d="M32 3a29 29 0 1 0 0 58 29 29 0 1 0 0-58z" fill="none" stroke={color} strokeWidth={1.6} />
      <Path d="M32 6.6a25.4 25.4 0 1 0 0 50.8 25.4 25.4 0 1 0 0-50.8z" fill="none" stroke={color} strokeWidth={0.7} />
      <Path d={A} fill={color} transform="translate(19.4 17.4) scale(0.0406)" />
    </Svg>
  );
}
