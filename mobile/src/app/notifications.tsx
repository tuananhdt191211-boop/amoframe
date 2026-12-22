import type { AppPush } from "@web/app-types";
import { View } from "react-native";
import { InstallCard } from "@/components/install";
import { Bar, Btn, Hint, Mute, Screen, Section, Toggle, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { usePush } from "@/lib/push";

export default function Notifications() {
  const { t, lang } = useI18n();
  const { run } = useActions();
  const { data, error, load } = useData<AppPush>("push");
  const push = usePush();
  const toggle = async (key: string, on: boolean) => {
    if (!data) return;
    const set = (v: boolean) => setCached("push", { ...data, types: data.types.map((x) => (x.key === key ? { ...x, on: v } : x)) });
    set(on);
    if (!(await run(() => request("PATCH", "/api/app/push", { type: key, on })))) set(!on);
  };
  return (
    <Screen header={<Bar title={t("Thông báo", "Notifications")} />}>
      <Section style={{ paddingTop: 10 }}>
        {push.state === "on" ? (
          <>
            <Txt weight="semibold" color="ok">
              {t("Máy này đang nhận thông báo", "This phone gets notifications")}
            </Txt>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <Btn onPress={() => void run(() => request("POST", "/api/app/push"), t("Đã gửi, thông báo hiện trong vài giây", "Sent, it will show in a few seconds"))} style={{ flex: 1 }}>
                {t("Gửi thử", "Send a test")}
              </Btn>
              <Btn busy={push.busy} onPress={() => void push.disable()} style={{ flex: 1 }}>
                {t("Tắt trên máy này", "Turn off here")}
              </Btn>
            </View>
          </>
        ) : push.state === "off" ? (
          <>
            <Txt color="mute">{t("Nhận tin ngay trên màn hình khóa, kể cả khi đã đóng app.", "Get alerts on the lock screen, even with the app closed.")}</Txt>
            <Btn primary icon="bell" busy={push.busy} onPress={() => void push.enable()} style={{ marginTop: 14 }}>
              {t("Bật thông báo", "Turn on notifications")}
            </Btn>
          </>
        ) : push.state === "denied" ? (
          <Txt>{t("Thông báo đang bị chặn. Mở Cài đặt của điện thoại, chọn Thông báo, tìm Amoframe Studio (hoặc trình duyệt bạn dùng để cài) rồi cho phép.", "Notifications are blocked. Open your phone's Settings, then Notifications, find Amoframe Studio (or the browser you installed it from) and allow them.")}</Txt>
        ) : push.state === "install" ? (
          <>
            <Txt style={{ marginBottom: 14 }}>{t("iPhone chỉ nhận thông báo khi app đã nằm trên màn hình chính.", "iPhone only gets notifications once the app is on your home screen.")}</Txt>
            <InstallCard />
          </>
        ) : push.state === "none" ? (
          <Txt color="mute">{t("Máy hoặc trình duyệt này chưa nhận được thông báo.", "This phone or browser cannot receive notifications.")}</Txt>
        ) : null}
        {push.error && <Hint error>{push.error}</Hint>}
      </Section>
      <Section title={t("Báo cho tôi khi", "Notify me about")}>
        {!data ? (
          <Waiting error={error} onRetry={load} />
        ) : (
          data.types.map((x) => (
            <View key={x.key} style={{ paddingBottom: 6 }}>
              <Toggle label={lang === "en" ? x.en : x.vi} on={x.on} onChange={(v) => void toggle(x.key, v)} />
              <Mute style={{ marginTop: -8, marginRight: 66 }}>{lang === "en" ? x.hintEn : x.hintVi}</Mute>
            </View>
          ))
        )}
        <Hint>{t("Cài đặt này áp dụng cho cả tài khoản, trên mọi máy.", "These settings apply to your whole account, on every device.")}</Hint>
      </Section>
    </Screen>
  );
}
