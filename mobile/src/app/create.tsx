import { router, type Href } from "expo-router";
import { View } from "react-native";
import type { IconName } from "@/components/icon";
import { Bar, Row, Screen } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

export default function Create() {
  const { t } = useI18n();
  const items: [IconName, string, string, Href][] = [
    ["cal", t("Lịch mới", "New booking"), t("Buổi chụp, hẹn khách hoặc ngày bận", "A shoot, a meeting or time off"), "/booking/edit"],
    ["album", t("Album mới", "New album"), t("Tạo album rồi tải ảnh từ máy lên", "Create an album, then upload from this phone"), "/album/new"],
    ["doc", t("Hợp đồng mới", "New contract"), t("Soạn, chia đợt thanh toán rồi gửi khách ký", "Write it, split the payments, send it to sign"), "/contract/edit"],
    ["users", t("Khách mới", "New client"), t("Lưu số điện thoại, nguồn khách và ghi chú", "Save the phone number, source and notes"), "/client/edit"],
    ["money", t("Ghi thu chi", "Record money"), t("Khoản thu hoặc chi ngoài hợp đồng", "Income or a cost outside a contract"), "/money/new"],
  ];
  return (
    <Screen modal header={<Bar close title={t("Thêm mới", "Create")} />}>
      <View style={{ paddingHorizontal: 20 }}>
        {items.map(([icon, title, sub, href], i) => (
          <Row key={title} first={!i} icon={icon} title={title} sub={sub} onPress={() => router.replace(href)} />
        ))}
      </View>
    </Screen>
  );
}
