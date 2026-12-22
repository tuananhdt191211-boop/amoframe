import type { AppClientDetail } from "@web/app-types";
import { CLIENT_SOURCES } from "@web/client-sources";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { Bar, Btn, Chip, Field, goBack, Label, Screen, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";

export default function EditClient() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, load } = useData<AppClientDetail>(id ? `clients/${id}` : null);
  const { t } = useI18n();
  if (id && !data) {
    return (
      <Screen modal header={<Bar close title={t("Sửa khách", "Edit client")} />}>
        <Waiting error={error} onRetry={load} />
      </Screen>
    );
  }
  return <Form x={data} />;
}

function Form({ x }: { x?: AppClientDetail }) {
  const { t, lang } = useI18n();
  const { run } = useActions();
  const { busy, errors, save } = useSave();
  const [f, setF] = useState({ name: x?.name ?? "", phone: x?.phone ?? "", email: x?.email ?? "", address: x?.address ?? "", source: x?.sourceKey ?? "", note: x?.note ?? "" });
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const submit = async () => {
    let saved: AppClientDetail | undefined;
    const ok = await save(async () => {
      saved = await request<AppClientDetail>("POST", "/api/app/clients", { ...f, ...(x && { id: x.id }) });
      setCached(`clients/${saved.id}`, saved);
    }, t("Đã lưu khách", "Client saved"));
    if (!ok || !saved) return;
    if (x) goBack();
    else router.replace(`/client/${saved.id}`);
  };
  const remove = () =>
    confirm({ title: t("Xóa khách này?", "Delete this client?"), message: t("Album và khoản tiền đã ghi vẫn giữ.", "Albums and recorded money stay."), ok: t("Xóa", "Delete"), cancel: t("Giữ lại", "Keep"), danger: true }, () =>
      void run(() => request("DELETE", `/api/app/clients/${x!.id}`), t("Đã xóa khách", "Client deleted")).then((ok) => ok && router.dismissTo("/clients")),
    );
  return (
    <Screen
      modal
      header={<Bar close title={x ? t("Sửa khách", "Edit client") : t("Khách mới", "New client")} />}
      footer={
        <Btn primary busy={busy} onPress={() => void submit()}>
          {t("Lưu khách", "Save client")}
        </Btn>
      }
    >
      <View style={{ paddingHorizontal: 20 }}>
        <Field label={t("Tên khách", "Client name")} value={f.name} onChangeText={set("name")} error={errors.name} placeholder={t("Vd: Minh và Quỳnh", "e.g. Minh and Quynh")} autoCapitalize="words" maxLength={120} />
        <Field label={t("Điện thoại", "Phone")} value={f.phone} onChangeText={set("phone")} error={errors.phone} keyboardType="phone-pad" hint={t("Lịch và hợp đồng cùng số này tự gắn vào khách.", "Bookings and contracts with this number join the client.")} />
        <Field label="Email" value={f.email} onChangeText={set("email")} error={errors.email} keyboardType="email-address" autoCapitalize="none" />
        <Field label={t("Địa chỉ", "Address")} value={f.address} onChangeText={set("address")} maxLength={300} />
        <Label>{t("Biết studio qua", "Found the studio through")}</Label>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {CLIENT_SOURCES.map((s) => (
            <Chip key={s.key} on={f.source === s.key} onPress={() => set("source")(f.source === s.key ? "" : s.key)}>
              {lang === "en" ? s.en : s.label}
            </Chip>
          ))}
        </View>
        <Field label={t("Ghi chú", "Note")} value={f.note} onChangeText={set("note")} multiline maxLength={3000} />
        {x && !x.bookings.length && !x.contracts.length && (
          <Btn onPress={remove} style={{ marginTop: 24 }}>
            {t("Xóa khách", "Delete client")}
          </Btn>
        )}
      </View>
    </Screen>
  );
}
