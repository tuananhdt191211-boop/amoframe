import { View } from "react-native";
import { Btn, Mute, Txt } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { promptInstall, useInstallState } from "@/lib/install";
import { useColors } from "@/lib/theme";

/** Mời cài lên màn hình chính; chỉ hiện khi app đang mở trong trình duyệt */
export function InstallCard() {
  const state = useInstallState();
  const c = useColors();
  const { t } = useI18n();
  if (state === "installed") return null;
  const how = {
    prompt: t("Mở nhanh từ màn hình chính, toàn màn hình, không cần cửa hàng ứng dụng.", "Opens full screen from your home screen, no app store needed."),
    ios: t("Trong Safari, bấm Chia sẻ (iOS 26: bấm ⋯ rồi Chia sẻ), chọn “Thêm vào MH chính”.", "In Safari, tap Share (iOS 26: tap ⋯, then Share), then “Add to Home Screen”."),
    inapp: t("Bấm ⋯ ở góc màn hình, chọn “Mở bằng trình duyệt”, rồi cài từ Safari hoặc Chrome.", "Tap ⋯ in the corner, choose “Open in browser”, then install from Safari or Chrome."),
    manual: t("Trong Chrome, bấm ⋮ rồi chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”.", "In Chrome, tap ⋮, then “Install app” or “Add to Home screen”."),
  }[state];
  return (
    <View style={{ backgroundColor: c.soft, borderRadius: 20, padding: 18, gap: 6 }}>
      <Txt weight="semibold">{t("Cài app lên điện thoại", "Install the app")}</Txt>
      <Mute>{how}</Mute>
      {state === "prompt" && (
        <Btn primary onPress={() => void promptInstall()} style={{ marginTop: 8 }}>
          {t("Cài app", "Install")}
        </Btn>
      )}
    </View>
  );
}
