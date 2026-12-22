import type { AppContract } from "@web/app-types";
import { View } from "react-native";
import { useI18n } from "@/lib/i18n";
import { Money, Row, Tag } from "./ui";

export function useContractStatus() {
  const { t } = useI18n();
  return (c: Pick<AppContract, "status" | "viewed">) =>
    ({
      DRAFT: { text: t("Bản nháp", "Draft"), tone: "mute" },
      SENT: { text: c.viewed ? t("Khách đã xem, chưa ký", "Seen, not signed") : t("Chờ khách ký", "Waiting for signature"), tone: "warn" },
      SIGNED: { text: t("Đã ký", "Signed"), tone: "ok" },
      CANCELLED: { text: t("Đã hủy", "Cancelled"), tone: "mute" },
    })[c.status] as { text: string; tone: "mute" | "warn" | "ok" };
}

export function ContractRow({ c, first, showClient }: { c: AppContract; first?: boolean; showClient?: boolean }) {
  const { short, t } = useI18n();
  const status = useContractStatus()(c);
  return (
    <Row
      first={first}
      icon="doc"
      title={showClient ? c.clientName : t(`Hợp đồng ${c.number}`, `Contract ${c.number}`)}
      sub={
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 8 }}>
          {showClient && <Tag>{c.number}</Tag>}
          <Tag tone={status.tone}>{status.text}</Tag>
        </View>
      }
      right={<Money>{short(c.totalVnd)}</Money>}
      href={`/contract/${c.id}`}
    />
  );
}
