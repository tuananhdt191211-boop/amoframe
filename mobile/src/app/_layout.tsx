import { BeVietnamPro_400Regular } from "@expo-google-fonts/be-vietnam-pro/400Regular";
import { BeVietnamPro_500Medium } from "@expo-google-fonts/be-vietnam-pro/500Medium";
import { BeVietnamPro_600SemiBold } from "@expo-google-fonts/be-vietnam-pro/600SemiBold";
import { PlayfairDisplay_500Medium } from "@expo-google-fonts/playfair-display/500Medium";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { ToastProvider } from "@/components/toast";
import { Screen, Waiting } from "@/components/ui";
import { I18nProvider } from "@/lib/i18n";
import { SessionProvider, useSession } from "@/lib/session";
import { font, useColors } from "@/lib/theme";
import { UploadProvider } from "@/lib/upload";

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [font.regular]: BeVietnamPro_400Regular,
    [font.medium]: BeVietnamPro_500Medium,
    [font.semibold]: BeVietnamPro_600SemiBold,
    [font.display]: PlayfairDisplay_500Medium,
  });
  if (!loaded && !error) return null;
  return (
    <I18nProvider>
      <ToastProvider>
        <SessionProvider>
          <UploadProvider>
            <Navigator />
          </UploadProvider>
        </SessionProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

function Navigator() {
  const { me, offline, retry } = useSession();
  const c = useColors();
  const dark = useColorScheme() === "dark";
  const ready = me !== undefined || !!offline;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (me === undefined) {
    return (
      <Screen>
        <Waiting error={offline} onRetry={() => void retry()} />
      </Screen>
    );
  }
  const base = dark ? DarkTheme : DefaultTheme;
  const inStudio = !!me?.studio && me.studio.role !== "CLIENT";
  const modal = { presentation: "modal" } as const;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: c.red, background: c.bg, card: c.bg, text: c.ink, border: c.line } }}>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={inStudio}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="create" options={modal} />
          <Stack.Screen name="booking/edit" options={modal} />
          <Stack.Screen name="album/new" options={modal} />
          <Stack.Screen name="album/share" options={modal} />
          <Stack.Screen name="money/new" options={modal} />
          <Stack.Screen name="album/view" options={{ presentation: "fullScreenModal", animation: "fade" }} />
          <Stack.Screen name="booking/[id]" />
          <Stack.Screen name="album/[id]" />
          <Stack.Screen name="client/[id]" />
          <Stack.Screen name="contract/[id]" />
          <Stack.Screen name="contracts" />
          <Stack.Screen name="money/index" />
          <Stack.Screen name="studio" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="contract/edit" options={modal} />
          <Stack.Screen name="contract/settings" options={modal} />
          <Stack.Screen name="packages" />
          <Stack.Screen name="client/edit" options={modal} />
          <Stack.Screen name="album/settings" options={modal} />
          <Stack.Screen name="prints" />
          <Stack.Screen name="print/[id]" />
          <Stack.Screen name="print/product" options={modal} />
          <Stack.Screen name="print/delivery" options={modal} />
          <Stack.Screen name="reviews" />
        </Stack.Protected>
        <Stack.Protected guard={!me}>
          <Stack.Screen name="login" options={{ animation: "fade" }} />
        </Stack.Protected>
        <Stack.Protected guard={!!me && !inStudio}>
          <Stack.Screen name="no-studio" />
        </Stack.Protected>
        {/* Tạo hồ sơ (chưa có Studio) và sửa hồ sơ dùng chung một màn */}
        <Stack.Protected guard={!!me}>
          <Stack.Screen name="profile" options={modal} />
        </Stack.Protected>
        <Stack.Screen name="auth" options={{ animation: "none" }} />
      </Stack>
    </ThemeProvider>
  );
}
