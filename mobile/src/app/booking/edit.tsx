import type { AppBooking } from "@web/app-types";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { DayField, TimeField } from "@/components/pickers";
import { useToast } from "@/components/toast";
import { Bar, Btn, Field, Screen, Seg, Toggle, Waiting } from "@/components/ui";
import { ApiError, errorText, request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { isDayKey, today } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";

type Params = { id?: string; day?: string; clientName?: string; clientPhone?: string };

export default function EditBooking() {
  const params = useLocalSearchParams<Params>();
  const { data, error, load } = useData<AppBooking>(params.id ? `bookings/${params.id}` : null);
  const { t } = useI18n();
  if (params.id && !data) {
    return (
      <Screen modal header={<Bar close title={t("Sửa lịch", "Edit booking")} />}>
        <Waiting error={error} onRetry={load} />
      </Screen>
    );
  }
  return <Form b={data} params={params} />;
}

const money = (n: number | null | undefined) => (n == null ? "" : String(n).replace(/\B(?=(\d{3})+$)/g, "."));

function Form({ b, params }: { b?: AppBooking; params: Params }) {
  const { t } = useI18n();
  const toast = useToast();
  const first = b?.day ?? (isDayKey(params.day) ? params.day : today());
  const [f, setF] = useState({
    title: b?.title ?? "",
    clientName: b?.clientName ?? params.clientName ?? "",
    clientPhone: b?.clientPhone ?? params.clientPhone ?? "",
    service: b?.service ?? "",
    location: b?.location ?? "",
    note: b?.note ?? "",
    startDate: first,
    endDate: b?.endDay ?? first,
    startTime: b && !b.allDay ? b.start : "08:00",
    endTime: b && !b.allDay ? b.end : "11:00",
    priceVnd: money(b?.priceVnd),
    depositVnd: money(b?.depositVnd),
  });
  const [isBlock, setIsBlock] = useState(b?.isBlock ?? false);
  const [allDay, setAllDay] = useState(b?.allDay ?? false);
  const [depositPaid, setDepositPaid] = useState(b?.depositPaid ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  const save = async (force = false) => {
    setBusy(true);
    setErrors({});
    const flag = (v: boolean) => (v ? "on" : "");
    try {
      const saved = await request<AppBooking>("POST", "/api/app/bookings", { ...f, ...(b && { id: b.id }), isBlock: flag(isBlock), allDay: flag(allDay), depositPaid: flag(depositPaid && !!f.depositVnd), force: flag(force) });
      setCached(`bookings/${saved.id}`, saved);
      toast(t("Đã lưu lịch", "Booking saved"));
      if (b) router.back();
      else router.replace(`/booking/${saved.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.conflict) {
        confirm({ title: t("Trùng lịch", "Overlapping booking"), message: e.message, ok: t("Vẫn lưu", "Save anyway"), cancel: t("Sửa lại", "Go back") }, () => void save(true));
      } else {
        if (e instanceof ApiError) setErrors(e.fields);
        toast(errorText(e));
      }
    }
    setBusy(false);
  };

  return (
    <Screen
      modal
      header={<Bar close title={b ? t("Sửa lịch", "Edit booking") : t("Lịch mới", "New booking")} />}
      footer={
        <Btn primary busy={busy} onPress={() => void save()}>
          {t("Lưu lịch", "Save booking")}
        </Btn>
      }
    >
      <View style={{ paddingHorizontal: 20 }}>
        {!b && (
          <Seg
            value={isBlock ? "block" : "job"}
            onChange={(k) => setIsBlock(k === "block")}
            options={[
              ["job", t("Lịch với khách", "Client booking")],
              ["block", t("Ngày bận", "Time off")],
            ]}
          />
        )}
        {!isBlock && (
          <>
            <Field label={t("Tên khách", "Client name")} value={f.clientName} onChangeText={set("clientName")} error={errors.clientName ?? errors.title} placeholder={t("Vd: Minh và Quỳnh", "e.g. Minh and Quynh")} autoCapitalize="words" />
            <Field label={t("Điện thoại", "Phone")} value={f.clientPhone} onChangeText={set("clientPhone")} error={errors.clientPhone} keyboardType="phone-pad" hint={t("Có số điện thoại thì lịch tự gắn vào hồ sơ khách.", "With a phone number the booking joins the client's profile.")} />
            <Field label={t("Dịch vụ", "Service")} value={f.service} onChangeText={set("service")} error={errors.service} placeholder={t("Vd: Chụp lễ gia tiên", "e.g. Tea ceremony")} />
          </>
        )}
        <DayField
          label={t("Ngày", "Date")}
          value={f.startDate}
          error={errors.startDate}
          // Dời ngày bắt đầu qua ngày kết thúc thì kéo ngày kết thúc theo
          onChange={(d) => setF((o) => ({ ...o, startDate: d, endDate: o.endDate === o.startDate || o.endDate < d ? d : o.endDate }))}
        />
        <Toggle label={t("Cả ngày", "All day")} on={allDay} onChange={setAllDay} />
        {!allDay && (
          <>
            <TimeField label={t("Bắt đầu", "Starts")} value={f.startTime} onChange={set("startTime")} error={errors.startTime} />
            <TimeField label={t("Kết thúc", "Ends")} value={f.endTime} onChange={set("endTime")} error={errors.endTime} />
          </>
        )}
        <DayField label={t("Đến ngày", "Until")} value={f.endDate} onChange={set("endDate")} error={errors.endDate ?? (allDay ? errors.endTime : undefined)} />
        {!isBlock && (
          <>
            <Field label={t("Địa điểm", "Location")} value={f.location} onChangeText={set("location")} error={errors.location} />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Field label={t("Giá", "Price")} value={f.priceVnd} onChangeText={set("priceVnd")} error={errors.priceVnd} placeholder={t("8tr hoặc 8000000", "8000000")} autoCapitalize="none" />
              <Field label={t("Tiền cọc", "Deposit")} value={f.depositVnd} onChangeText={set("depositVnd")} error={errors.depositVnd} placeholder={t("2tr", "2000000")} autoCapitalize="none" />
            </View>
            {!!f.depositVnd && <Toggle label={t("Đã nhận cọc", "Deposit received")} on={depositPaid} onChange={setDepositPaid} />}
          </>
        )}
        <Field label={t("Ghi chú", "Note")} value={f.note} onChangeText={set("note")} error={errors.note} multiline />
      </View>
    </Screen>
  );
}
