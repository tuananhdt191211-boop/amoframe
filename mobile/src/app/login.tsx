import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Mark } from "@/components/icon";
import { InstallCard } from "@/components/install";
import { Btn, Field, Hint, Txt } from "@/components/ui";
import { BASE, errorText } from "@/lib/api";
import { useActions } from "@/lib/actions";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

export default function Login() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { t, lang, setLang } = useI18n();
  const { login, loginWithBrowser } = useSession();
  const { web } = useActions();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"form" | "browser" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = async (kind: "form" | "browser", work: () => Promise<unknown>) => {
    setBusy(kind);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(null);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={["#7d1429", "#5b0d1e", "#3f0a17"]} style={{ paddingTop: insets.top + 14, paddingHorizontal: 24, paddingBottom: 40, borderBottomLeftRadius: 34, borderBottomRightRadius: 34 }}>
          <Pressable role="button" onPress={() => setLang(lang === "vi" ? "en" : "vi")} hitSlop={12} style={{ alignSelf: "flex-end", minHeight: 44, justifyContent: "center" }}>
            <Txt weight="semibold" size={14} color="#f3d9c1">
              {lang === "vi" ? "English" : "Tiếng Việt"}
            </Txt>
          </Pressable>
          <Mark size={72} />
          <Txt size={40} weight="display" color="#ffffff" heading style={{ marginTop: 22 }}>
            Amoframe Studio
          </Txt>
          <Txt size={16} color="#f3d9dc" style={{ marginTop: 8 }}>
            {t("Lịch chụp, album khách và công nợ của studio, gọn trong điện thoại.", "Your studio's bookings, client albums and payments, in your pocket.")}
          </Txt>
        </LinearGradient>
        <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: insets.bottom + 24 }}>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />
          <Field label={t("Mật khẩu", "Password")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={() => email && password && go("form", () => login(email.trim(), password))} />
          {error && <Hint error>{error}</Hint>}
          <Btn primary busy={busy === "form"} disabled={!email || !password || !!busy} onPress={() => go("form", () => login(email.trim(), password))} style={{ marginTop: 20 }}>
            {t("Đăng nhập", "Log in")}
          </Btn>
          <Btn icon="web" busy={busy === "browser"} disabled={!!busy} onPress={() => go("browser", loginWithBrowser)} style={{ marginTop: 10 }}>
            {t("Dùng Google hoặc Facebook", "Use Google or Facebook")}
          </Btn>
          <Pressable role="link" onPress={() => web(`${BASE}/signup?next=/dashboard/studio`)} style={{ alignSelf: "center", minHeight: 48, justifyContent: "center", marginTop: 8 }}>
            <Txt size={14} color="mute">
              {t("Dùng chung tài khoản Amoframe. ", "Uses your Amoframe account. ")}
              <Txt size={14} weight="semibold" color="redText">
                {t("Tạo tài khoản", "Sign up")}
              </Txt>
            </Txt>
          </Pressable>
          <InstallCard />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
