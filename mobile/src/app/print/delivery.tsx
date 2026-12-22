import type { AppPrints } from "@web/app-types";
import { useState } from "react";
import { View } from "react-native";
import { Bar, Btn, Field, goBack, Label, Screen, Seg, Toggle, Waiting } from "@/components/ui";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { moneyText, useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";

type Mode = "none" | "free" | "fee";

export default function PrintDelivery() {
  const { data, error, load } = useData<AppPrints>("prints");
  const { t } = useI18n();
  if (data) return <Form s={data.settings} />;
  return (
    <Screen modal header={<Bar close title={t("Cách giao ảnh in", "Print delivery")} />}>
      <Waiting error={error} onRetry={load} />
    </Screen>
  );
}

function Form({ s }: { s: AppPrints["settings"] }) {
  const { t } = useI18n();
  const { busy, save } = useSave();
  const [ship, setShip] = useState<Mode>(s.shipVnd === null ? "none" : s.shipVnd ? "fee" : "free");
  const [shipFee, setShipFee] = useState(moneyText(s.shipVnd ?? 0));
  const [pickup, setPickup] = useState(s.pickup);
  const [note, setNote] = useState(s.note);
  const submit = async () => {
    if (await save(async () => setCached("prints", await request("POST", "/api/app/print-settings", { ship, shipFee, pickup, note })), t("Đã lưu cách giao", "Delivery saved"))) goBack();
  };
  return (
    <Screen
      modal
      header={<Bar close title={t("Cách giao ảnh in", "Print delivery")} />}
      footer={
        <Btn primary busy={busy} onPress={() => void submit()}>
          {t("Lưu cách giao", "Save delivery")}
        </Btn>
      }
    >
      <View style={{ paddingHorizontal: 20 }}>
        <Label>{t("Giao tận nơi", "Delivery")}</Label>
        <Seg<Mode>
          value={ship}
          onChange={setShip}
          options={[
            ["none", t("Không giao", "None")],
            ["free", t("Miễn phí", "Free")],
            ["fee", t("Có phí", "Paid")],
          ]}
        />
        {ship === "fee" && <Field label={t("Phí giao mỗi đơn", "Fee per order")} value={shipFee} onChangeText={setShipFee} placeholder="30k" autoCapitalize="none" />}
        <Toggle label={t("Cho khách nhận tại studio", "Studio pick-up")} on={pickup} onChange={setPickup} />
        <Field label={t("Lưu ý cho khách", "Note for clients")} value={note} onChangeText={setNote} placeholder={t("Vd: Giao sau 3 đến 5 ngày làm việc", "e.g. Ready in 3 to 5 working days")} multiline maxLength={300} />
      </View>
    </Screen>
  );
}
