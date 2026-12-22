import type { AppContract } from "@web/app-types";
import { router } from "expo-router";
import { View } from "react-native";
import { ContractRow } from "@/components/contract";
import { Bar, Btn, Empty, Row, Screen, Section, Waiting } from "@/components/ui";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";

export default function Contracts() {
  const { data, error, refreshing, refresh, load } = useData<AppContract[]>("contracts");
  const { t } = useI18n();
  const create = () => router.push("/contract/edit");
  return (
    <Screen refreshing={refreshing} onRefresh={refresh} header={<Bar title={t("Hợp đồng", "Contracts")} />} footer={data?.length ? <Btn primary icon="plus" onPress={create}>{t("Hợp đồng mới", "New contract")}</Btn> : undefined}>
      <View style={{ paddingHorizontal: 20 }}>
        {!data ? (
          <Waiting error={error} onRetry={load} />
        ) : data.length ? (
          data.map((c, i) => <ContractRow key={c.id} c={c} first={!i} showClient />)
        ) : (
          <Empty action={t("Soạn hợp đồng", "Write a contract")} onPress={create}>
            {t("Chưa có hợp đồng. Soạn một bản, gửi khách ký trên điện thoại rồi theo dõi thanh toán ở đây.", "No contracts yet. Write one, have the client sign on a phone, then track payments here.")}
          </Empty>
        )}
      </View>
      <Section title={t("Dùng khi soạn hợp đồng", "Used when writing contracts")}>
        <Row first icon="album" title={t("Gói dịch vụ và bảng giá", "Packages and price list")} href="/packages" />
        <Row icon="money" title={t("Tài khoản nhận tiền và điều khoản", "Bank account and terms")} href="/contract/settings" />
      </Section>
    </Screen>
  );
}
