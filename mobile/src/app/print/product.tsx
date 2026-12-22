import type { AppPrintProduct, AppPrints } from "@web/app-types";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { Bar, Btn, Field, goBack, Screen, Seg, Toggle, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { moneyText, useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";

/** Thêm hoặc sửa một sản phẩm trong bảng giá in */
export default function PrintProduct() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, load } = useData<AppPrints>("prints");
  const { t } = useI18n();
  if (data) return <Form kinds={data.kinds} p={data.products.find((p) => p.id === id)} />;
  return (
    <Screen modal header={<Bar close title={t("Sản phẩm in", "Print product")} />}>
      <Waiting error={error} onRetry={load} />
    </Screen>
  );
}

const ROUTE = "/api/app/print-products";

function Form({ p, kinds }: { p?: AppPrintProduct; kinds: AppPrints["kinds"] }) {
  const { t } = useI18n();
  const { run } = useActions();
  const { busy, save } = useSave();
  const [kind, setKind] = useState<AppPrintProduct["kind"]>(p?.kind ?? "print");
  const [active, setActive] = useState(p?.active ?? true);
  const [f, setF] = useState({ name: p?.name ?? "", size: p?.size ?? "", price: moneyText(p?.priceVnd ?? 0), minPhotos: String(p?.kind === "album" ? p.minPhotos : 20), maxPhotos: String(p?.kind === "album" ? p.maxPhotos : 40), note: p?.note ?? "" });
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const book = kind === "album";
  const submit = async () => {
    if (await save(async () => setCached("prints", await request("POST", ROUTE, { ...f, ...(p && { id: p.id }), kind, active })), t("Đã lưu vào bảng giá", "Saved to the price list"))) goBack();
  };
  const remove = () =>
    confirm({ title: t("Xóa khỏi bảng giá?", "Delete this product?"), message: t("Đơn khách đã đặt vẫn giữ nguyên.", "Existing orders stay the same."), ok: t("Xóa", "Delete"), cancel: t("Giữ lại", "Keep it"), danger: true }, () =>
      void run(async () => setCached("prints", await request("DELETE", `${ROUTE}?id=${p!.id}`)), t("Đã xóa", "Deleted")).then((ok) => ok && goBack()),
    );
  return (
    <Screen
      modal
      header={<Bar close title={p ? t("Sửa sản phẩm in", "Edit print product") : t("Sản phẩm in mới", "New print product")} />}
      footer={
        <Btn primary busy={busy} disabled={!f.name.trim() || !f.price} onPress={() => void submit()}>
          {t("Lưu", "Save")}
        </Btn>
      }
    >
      <View style={{ paddingHorizontal: 20 }}>
        <Seg value={kind} onChange={setKind} options={kinds.map((k) => [k.key, t(k.vi, k.en)] as const)} />
        <Field label={t("Tên sản phẩm", "Product name")} value={f.name} onChangeText={set("name")} placeholder={t("Vd: Ảnh in lụa", "e.g. Silk photo print")} maxLength={80} />
        <Field label={t("Kích thước, chất liệu", "Size, material")} value={f.size} onChangeText={set("size")} placeholder={book ? "25x25 cm" : "13x18 cm"} maxLength={60} />
        <Field label={book ? t("Giá một cuốn", "Price per book") : t("Giá một tấm", "Price each")} value={f.price} onChangeText={set("price")} placeholder={t("50k hoặc 1tr2", "50k")} autoCapitalize="none" />
        {book && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label={t("Ít nhất (ảnh)", "Min photos")} value={f.minPhotos} onChangeText={set("minPhotos")} keyboardType="number-pad" maxLength={3} />
            <Field label={t("Nhiều nhất (ảnh)", "Max photos")} value={f.maxPhotos} onChangeText={set("maxPhotos")} keyboardType="number-pad" maxLength={3} />
          </View>
        )}
        <Field label={t("Mô tả ngắn", "Short description")} value={f.note} onChangeText={set("note")} placeholder={t("Vd: Giấy lụa Fuji, ép chống nước", "e.g. Fuji silk paper, waterproof")} multiline maxLength={300} />
        <Toggle label={t("Đang bán", "On sale")} on={active} onChange={setActive} />
        {p && (
          <Btn onPress={remove} style={{ marginTop: 16 }}>
            {t("Xóa khỏi bảng giá", "Delete product")}
          </Btn>
        )}
      </View>
    </Screen>
  );
}
