import type { AppAlbumDetail, AppVisibility } from "@web/app-types";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { Bar, Btn, Field, goBack, Hint, Screen, Seg, Toggle, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { moneyText, toMoney, useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";

export default function AlbumSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, load } = useData<AppAlbumDetail>(`albums/${id}`);
  const { t } = useI18n();
  if (data) return <Form a={data} />;
  return (
    <Screen modal header={<Bar close title={t("Cài đặt album", "Album settings")} />}>
      <Waiting error={error} onRetry={load} />
    </Screen>
  );
}

function Form({ a }: { a: AppAlbumDetail }) {
  const { t, num } = useI18n();
  const { run } = useActions();
  const { busy, errors, save } = useSave();
  const path = `albums/${a.id}`;
  const [visibility, setVisibility] = useState<AppVisibility>(a.visibility);
  const [passcode, setPasscode] = useState("");
  const [on, setOn] = useState({ watermarkPreview: a.watermarkPreview, allowDownload: a.allowDownload, allowProofing: a.allowProofing, allowPrints: a.allowPrints });
  const [pickLimit, setPickLimit] = useState(a.pickLimit ? String(a.pickLimit) : "");
  const [price, setPrice] = useState(moneyText(a.unlockPriceVnd ?? 0));
  const flip = (k: keyof typeof on) => (v: boolean) => setOn((o) => ({ ...o, [k]: v }));
  const submit = async () => {
    const settings = { visibility, passcode, ...on, pickLimit, unlockPriceVnd: price ? String(toMoney(price)) : "" };
    if (await save(async () => setCached(path, await request("PATCH", `/api/app/${path}`, { settings })), t("Đã lưu cài đặt", "Settings saved"))) goBack();
  };
  const remove = () =>
    confirm({ title: t(`Xóa album ${a.title}?`, `Delete ${a.title}?`), message: t(`${num(a.count)} ảnh cùng lựa chọn của khách sẽ mất hẳn, không lấy lại được.`, `${num(a.count)} photos and the client's picks are deleted for good.`), ok: t("Xóa album", "Delete album"), cancel: t("Giữ lại", "Keep it"), danger: true }, () =>
      void run(() => request("DELETE", `/api/app/${path}`), t("Đã xóa album", "Album deleted")).then((ok) => ok && router.dismissTo("/albums")),
    );
  return (
    <Screen
      modal
      header={<Bar close title={t("Cài đặt album", "Album settings")} />}
      footer={
        <Btn primary busy={busy} onPress={() => void submit()}>
          {t("Lưu cài đặt", "Save settings")}
        </Btn>
      }
    >
      <View style={{ paddingHorizontal: 20 }}>
        <Seg<AppVisibility>
          value={visibility}
          onChange={setVisibility}
          options={[
            ["PASSCODE", t("Có PIN", "PIN")],
            ["PUBLIC", t("Công khai", "Public")],
            ["PRIVATE", t("Riêng tư", "Private")],
          ]}
        />
        <Hint>
          {visibility === "PASSCODE" ? t("Khách mở link và nhập PIN mới xem được.", "Clients open the link and enter the PIN.") : visibility === "PUBLIC" ? t("Ai cũng xem được, album hiện trên trang Studio.", "Anyone can view it, and it shows on your page.") : t("Chỉ bạn xem được.", "Only you can view it.")}
        </Hint>
        {visibility === "PASSCODE" && (
          <Field label={a.visibility === "PASSCODE" ? t("Đổi mã PIN", "Change the PIN") : t("Mã PIN cho khách", "PIN for the client")} value={passcode} onChangeText={setPasscode} error={errors.passcode} placeholder={a.visibility === "PASSCODE" ? t("Để trống để giữ mã cũ", "Leave empty to keep the current one") : t("Ít nhất 4 ký tự", "At least 4 characters")} autoCapitalize="none" autoCorrect={false} />
        )}
        <View style={{ marginTop: 18 }}>
          <Toggle label={t("Cho khách chọn ảnh", "Let clients pick photos")} on={on.allowProofing} onChange={flip("allowProofing")} />
          {on.allowProofing && <Field label={t("Mỗi khách chọn tối đa", "Most photos a client can pick")} value={pickLimit} onChangeText={(v) => setPickLimit(v.replace(/\D/g, "").slice(0, 4))} keyboardType="number-pad" placeholder={t("Để trống nếu không giới hạn", "Leave empty for no limit")} />}
          <Toggle label={t("Cho khách đặt in ảnh", "Let clients order prints")} on={on.allowPrints} onChange={flip("allowPrints")} />
          <Toggle label={t("Đóng logo lên ảnh xem trước", "Watermark the previews")} on={on.watermarkPreview} onChange={flip("watermarkPreview")} />
          <Hint>{t("Chỉ áp dụng cho ảnh tải lên từ giờ.", "Applies to photos uploaded from now on.")}</Hint>
          <Toggle label={t("Cho tải bản gốc miễn phí", "Free original downloads")} on={on.allowDownload} onChange={flip("allowDownload")} />
          {!on.allowDownload && <Field label={t("Giá mở khóa bản gốc", "Price to unlock originals")} value={price} onChangeText={setPrice} placeholder={t("Để trống nếu không bán", "Leave empty if not for sale")} autoCapitalize="none" />}
        </View>
        <Btn onPress={remove} style={{ marginTop: 28 }}>
          {t("Xóa album", "Delete album")}
        </Btn>
      </View>
    </Screen>
  );
}
