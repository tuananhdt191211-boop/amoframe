import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/lib/theme";
import { Txt } from "./ui";

const Ctx = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((m: string) => {
    clearTimeout(timer.current);
    setMessage(m);
    // Câu dài thì để lâu hơn cho kịp đọc
    timer.current = setTimeout(() => setMessage(null), 2200 + m.length * 35);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {message && (
        <View style={{ position: "absolute", left: 20, right: 20, bottom: bottom + 84, alignItems: "center", pointerEvents: "none" }}>
          <Animated.View key={message} entering={FadeInDown.duration(180)} exiting={FadeOut.duration(150)} role="status" aria-live="polite" style={{ backgroundColor: c.ink, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 18 }}>
            <Txt size={14.5} weight="medium" color="bg">
              {message}
            </Txt>
          </Animated.View>
        </View>
      )}
    </Ctx.Provider>
  );
}
