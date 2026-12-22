import type { AppAlbum } from "@web/app-types";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Bar, Btn, Field, Hint, Screen, Toggle } from "@/components/ui";
import { ApiError, errorText, request } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export default function NewAlbum() {
  const params = useLocalSearchParams<{ clientId?: string; title?: string }>();
  const { t } = useI18n();
  const [title, setTitle] = useState(params.title ?? "");
  const [locked, setLocked] = useState(true);
  const [pin, setPin] = useState(() => String(Math.floor(100000 + Math.random() * 900000)));
  const [error, setError] = useState<{ title?: string; other?: string }>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setError({});
    try {
      const a = await request<AppAlbum>("POST", "/api/app/albums", { title, passcode: locked ? pin : "", clientId: params.clientId });
      router.replace(`/album/${a.id}`);
    } catch (e) {
      setError(e instanceof ApiError && e.fields.title ? { title: e.fields.title } : { other: errorText(e) });
    }
    setBusy(false);
  };
  return (
    <Screen
      modal
      header={<Bar close title={t("Album mới", "New album")} />}
      footer={
        <Btn primary busy={busy} disabled={title.trim().length < 2 || (locked && pin.trim().length < 4)} onPress={() => void save()}>
          {t("Tạo album", "Create album")}
        </Btn>
      }
    >
      <View style={{ paddingHorizontal: 20 }}>
        <Field label={t("Tên album", "Album name")} value={title} onChangeText={setTitle} error={error.title} placeholder={t("Vd: Minh và Quỳnh", "e.g. Minh and Quynh")} autoFocus={!title} />
        <View style={{ marginTop: 10 }}>
          <Toggle label={t("Khách mở bằng mã PIN", "Clients open it with a PIN")} on={locked} onChange={setLocked} />
        </View>
        {locked ? <Field label={t("Mã PIN", "PIN")} value={pin} onChangeText={setPin} autoCapitalize="none" autoCorrect={false} hint={t("Nhớ gửi mã này cùng link album. Quên thì đặt mã mới được.", "Send it along with the album link. You can set a new one if you forget it.")} /> : <Hint>{t("Chỉ bạn xem được. Đặt PIN sau khi muốn gửi khách.", "Only you can see it. Set a PIN later when you want to send it.")}</Hint>}
        {error.other && <Hint error>{error.other}</Hint>}
      </View>
    </Screen>
  );
}
