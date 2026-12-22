import type { AppContract } from "@web/app-types";
import { View } from "react-native";
import { ContractRow } from "@/components/contract";
import { Bar, Empty, Screen, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { BASE } from "@/lib/api";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";

export default function Contracts() {
  const { data, error, refreshing, refresh, load } = useData<AppContract[]>("contracts");
  const { t } = useI18n();
  const { web } = useActions();
  return (
    <Screen refreshing={refreshing} onRefresh={refresh} header={<Bar title={t("Hợp đồng", "Contracts")} />}>
      <View style={{ paddingHorizontal: 20 }}>
        {!data ? (
          <Waiting error={error} onRetry={load} />
        ) : data.length ? (
          data.map((c, i) => <ContractRow key={c.id} c={c} first={!i} showClient />)
        ) : (
          <Empty action={t("Soạn trên bản web", "Write one on the web")} onPress={() => web(`${BASE}/dashboard/studio/contracts`)}>
            {t("Chưa có hợp đồng. Soạn trên bản web, sau đó gửi khách ký và theo dõi thanh toán ngay trong app.", "No contracts yet. Write one on the web, then get it signed and track payments here.")}
          </Empty>
        )}
      </View>
    </Screen>
  );
}
