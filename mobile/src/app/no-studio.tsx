import { View } from "react-native";
import { Mark } from "@/components/icon";
import { Btn, Screen, Txt } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";

/** Đã đăng nhập nhưng chưa có hồ sơ thợ ảnh / họa sĩ: hồ sơ tạo trên web */
export default function NoStudio() {
  const { t } = useI18n();
  const { me, retry, logout } = useSession();
  const { web, run } = useActions();
  return (
    <Screen>
      <View style={{ padding: 24, paddingTop: 60, gap: 14 }}>
        <Mark size={64} color="#a5122d" />
        <Txt size={26} weight="semibold" heading>
          {t("Tạo hồ sơ Studio để bắt đầu", "Create your Studio profile to start")}
        </Txt>
        <Txt color="mute">
          {t(`Tài khoản ${me?.email} chưa có hồ sơ nhiếp ảnh hoặc họa sĩ. Tạo trên web chỉ mất một phút, rồi quay lại đây.`, `${me?.email} has no photographer or artist profile yet. It takes a minute on the web, then come back here.`)}
        </Txt>
        <Btn primary icon="web" onPress={() => web(`${BASE}/dashboard/studio`)}>
          {t("Tạo hồ sơ trên web", "Create it on the web")}
        </Btn>
        <Btn onPress={() => run(retry)}>{t("Tôi đã tạo xong", "I have created it")}</Btn>
        <Btn icon="exit" onPress={() => void logout()}>
          {t("Đăng xuất", "Log out")}
        </Btn>
      </View>
    </Screen>
  );
}
