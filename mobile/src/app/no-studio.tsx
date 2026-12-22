import { router } from "expo-router";
import { View } from "react-native";
import { Mark } from "@/components/icon";
import { Btn, Screen, Txt } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";

/** Đã đăng nhập nhưng chưa có hồ sơ thợ ảnh / họa sĩ */
export default function NoStudio() {
  const { t } = useI18n();
  const { me, logout } = useSession();
  return (
    <Screen>
      <View style={{ padding: 24, paddingTop: 60, gap: 14 }}>
        <Mark size={64} color="#a5122d" />
        <Txt size={26} weight="semibold" heading>
          {t("Tạo hồ sơ Studio để bắt đầu", "Create your Studio profile to start")}
        </Txt>
        <Txt color="mute">
          {t(`Tài khoản ${me?.email} chưa có hồ sơ nhiếp ảnh hoặc họa sĩ. Chỉ mất một phút.`, `${me?.email} has no photographer or artist profile yet. It takes a minute.`)}
        </Txt>
        <Btn primary icon="plus" onPress={() => router.push("/profile")}>
          {t("Tạo hồ sơ Studio", "Create my profile")}
        </Btn>
        <Btn icon="exit" onPress={() => void logout()}>
          {t("Đăng xuất", "Log out")}
        </Btn>
      </View>
    </Screen>
  );
}
