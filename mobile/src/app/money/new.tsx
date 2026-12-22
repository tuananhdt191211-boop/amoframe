import type { AppFinance } from "@web/app-types";
import { useState } from "react";
import { View } from "react-native";
import { DayField } from "@/components/pickers";
import { useToast } from "@/components/toast";
import { Bar, Btn, Chip, Field, goBack, Hint, Label, Screen, Seg, Waiting } from "@/components/ui";
import { ApiError, errorText, request } from "@/lib/api";
import { useData } from "@/lib/data";
import { today } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";

export default function NewEntry() {
  const { t, lang } = useI18n();
  const toast = useToast();
  // Danh mục đi kèm số liệu thu chi của tháng này
  const { data, error, load } = useData<AppFinance>(`finance?month=${today().slice(0, 7)}`);
  const [kind, setKind] = useState<"in" | "out">("out");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [day, setDay] = useState(today);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      await request("POST", "/api/app/finance", { kind, amountVnd: amount, category, day, note });
      toast(kind === "in" ? t("Đã ghi khoản thu", "Income recorded") : t("Đã ghi khoản chi", "Cost recorded"));
      goBack();
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast(errorText(e));
    }
    setBusy(false);
  };
  return (
    <Screen
      modal
      header={<Bar close title={t("Ghi thu chi", "Record money")} />}
      footer={
        <Btn primary busy={busy} disabled={!amount || !category} onPress={() => void save()}>
          {t("Lưu", "Save")}
        </Btn>
      }
    >
      {!data ? (
        <Waiting error={error} onRetry={load} />
      ) : (
        <View style={{ paddingHorizontal: 20 }}>
          <Seg
            value={kind}
            onChange={(k) => {
              setKind(k);
              setCategory("");
            }}
            options={[
              ["out", t("Chi", "Cost")],
              ["in", t("Thu", "Income")],
            ]}
          />
          <Field label={t("Số tiền", "Amount")} value={amount} onChangeText={setAmount} error={errors.amountVnd} placeholder={t("500k, 2tr hoặc 2500000", "500k or 2500000")} autoCapitalize="none" autoFocus style={{ fontSize: 22 }} />
          <Label>{t("Hạng mục", "Category")}</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {data.categories[kind].map((c) => (
              <Chip key={c.key} on={category === c.key} onPress={() => setCategory(c.key)}>
                {c[lang]}
              </Chip>
            ))}
          </View>
          {errors.category && <Hint error>{errors.category}</Hint>}
          <DayField label={t("Ngày", "Date")} value={day} onChange={setDay} error={errors.day} />
          <Field label={t("Ghi chú", "Note")} value={note} onChangeText={setNote} maxLength={300} />
        </View>
      )}
    </Screen>
  );
}
