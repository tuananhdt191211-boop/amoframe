import { useColorScheme } from "react-native";

/** Đỏ lụa áo dài trên nền trắng; bảng tối cùng tông */
const light = { bg: "#ffffff", ink: "#1d1216", mute: "#6d5a60", line: "#ece2e3", soft: "#f8efee", red: "#a5122d", redText: "#a5122d", deep: "#5b0d1e", ok: "#17603f", warn: "#8a4b00", pale: "#dcb7bb" };
const dark: typeof light = { bg: "#151012", ink: "#f8eff0", mute: "#b8a5aa", line: "#33282b", soft: "#221a1c", red: "#d43a55", redText: "#ff8b9d", deep: "#3f0a17", ok: "#7ed3a6", warn: "#f2b769", pale: "#7b5a60" };

export type Colors = typeof light;
export type ColorName = keyof Colors;

export const useColors = (): Colors => (useColorScheme() === "dark" ? dark : light);

/** Mỗi độ đậm là một font riêng: Android không tự làm đậm font tùy chỉnh */
export const font = { regular: "BeVietnam-Regular", medium: "BeVietnam-Medium", semibold: "BeVietnam-SemiBold", display: "Playfair-Medium" } as const;
