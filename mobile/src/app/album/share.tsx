import type { AppAlbumDetail } from "@web/app-types";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Bar, Btn, Field, Hint, Screen, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";

/** Gửi album cho khách. PIN chỉ lưu dạng băm nên không đọc lại được: gửi kèm PIN cũ, hoặc đặt PIN mới */
export default function ShareAlbum() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = `albums/${id}`;
  const { data: a, error, load } = useData<AppAlbumDetail>(path);
  const { t } = useI18n();
  const { share, copy, run } = useActions();
  const [pin, setPin] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const setNewPin = async () => {
    setBusy(true);
    const ok = await run(async () => setCached(path, await request<AppAlbumDetail>("PATCH", `/api/app/${path}`, { passcode: pin })), t("Đã đặt PIN mới", "New PIN set"));
    if (ok) setSaved(pin.trim());
    setBusy(false);
  };
  const message = a && [t(`Ảnh của bạn đây ạ: ${a.title}`, `Here are your photos: ${a.title}`), a.link, saved && t(`Mã PIN: ${saved}`, `PIN: ${saved}`), a.allowProofing && t("Bạn chạm trái tim để chọn ảnh muốn chỉnh sửa, xong thì bấm gửi giúp mình nhé.", "Tap the heart on the photos you want edited, then press send.")].filter(Boolean).join("\n");

  return (
    <Screen modal header={<Bar close title={t("Gửi album cho khách", "Send album to client")} />}>
      {!a || !message ? (
        <Waiting error={error} onRetry={load} />
      ) : (
        <View style={{ paddingHorizontal: 20, gap: 10 }}>
          {a.visibility === "PRIVATE" ? (
            <Txt color="mute">{t("Album đang ở chế độ riêng tư, khách chưa mở được. Đặt PIN để gửi khách.", "This album is private, so clients cannot open it yet. Set a PIN to share it.")}</Txt>
          ) : (
            <>
              <Btn primary icon="share" onPress={() => void share(message)}>
                {t("Gửi link", "Send link")}
              </Btn>
              <Btn icon="copy" onPress={() => void copy(message)}>
                {t("Chép lời nhắn và link", "Copy message and link")}
              </Btn>
            </>
          )}
          {a.visibility !== "PUBLIC" && (
            <View>
              <Field label={a.visibility === "PRIVATE" ? t("Mã PIN cho khách", "PIN for the client") : t("Đặt PIN mới", "Set a new PIN")} value={pin} onChangeText={setPin} autoCapitalize="none" autoCorrect={false} placeholder={t("Ít nhất 4 ký tự", "At least 4 characters")} />
              {a.visibility === "PASSCODE" && <Hint>{saved ? t(`Lời nhắn đã kèm mã ${saved}.`, `The message now includes ${saved}.`) : t("Khách cần PIN bạn đã đặt lúc tạo album. Đặt mã mới thì mã cũ hết dùng.", "Clients need the PIN you set earlier. A new PIN replaces it.")}</Hint>}
              <Btn busy={busy} primary={a.visibility === "PRIVATE"} disabled={pin.trim().length < 4} onPress={() => void setNewPin()} style={{ marginTop: 12 }}>
                {t("Lưu PIN", "Save PIN")}
              </Btn>
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}
