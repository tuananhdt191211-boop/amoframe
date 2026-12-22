import { useEffect, useState } from "react";
import { View } from "react-native";
import { Btn, Hint, Mute, Txt } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { usePush } from "@/lib/push";
import { storage } from "@/lib/storage";
import { useColors } from "@/lib/theme";

const SNOOZE = "push-snooze";
const WEEK = 7 * 86_400_000;

/** Mời bật thông báo ở màn Hôm nay; bấm Để sau thì một tuần sau mới hỏi lại */
export function PushCard() {
  const c = useColors();
  const { t } = useI18n();
  const { state, error, busy, enable } = usePush();
  const [until, setUntil] = useState<number>();
  useEffect(() => void storage.get(SNOOZE).then((v) => setUntil(Number(v ?? 0))), []);
  const [now] = useState(() => Date.now());
  if (state !== "off" || until === undefined || until > now) return null;
  const later = () => {
    const next = Date.now() + WEEK;
    setUntil(next);
    void storage.set(SNOOZE, String(next));
  };
  return (
    <View style={{ marginHorizontal: 12, marginBottom: 14, padding: 18, borderRadius: 20, backgroundColor: c.soft, gap: 4 }}>
      <Txt weight="semibold">{t("Bật thông báo", "Turn on notifications")}</Txt>
      <Mute>{t("Biết ngay khi khách đặt lịch, chốt ảnh hoặc ký hợp đồng, kể cả khi đã đóng app.", "Know right away when a client books, picks photos or signs, even with the app closed.")}</Mute>
      {error && <Hint error>{error}</Hint>}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
        <Btn primary busy={busy} onPress={() => void enable()} style={{ flex: 1 }}>
          {t("Bật", "Turn on")}
        </Btn>
        <Btn onPress={later} style={{ flex: 1, backgroundColor: c.bg }}>
          {t("Để sau", "Later")}
        </Btn>
      </View>
    </View>
  );
}
