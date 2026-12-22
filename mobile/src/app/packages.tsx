import type { AppPackage } from "@web/app-types";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { Bar, Btn, Empty, Field, LinkBtn, Money, Mute, Row, Screen, Section, Tag, Toggle, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { moneyText, useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";

const PATH = "packages";

/** Gói dịch vụ: thêm nhanh vào hợp đồng, và là bảng giá trên trang Studio nếu bật hiện công khai */
export default function Packages() {
  const { t, vnd } = useI18n();
  const { data, error, refreshing, refresh, load } = useData<AppPackage[]>(PATH);
  /** Gói đang sửa; "new" = thêm mới */
  const [edit, setEdit] = useState<AppPackage | "new" | null>(null);
  if (edit) return <Editor pkg={edit === "new" ? undefined : edit} onDone={() => setEdit(null)} />;
  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<Bar title={t("Gói dịch vụ và bảng giá", "Packages and price list")} />}
      footer={
        data?.length ? (
          <Btn primary icon="plus" onPress={() => setEdit("new")}>
            {t("Thêm gói", "Add a package")}
          </Btn>
        ) : undefined
      }
    >
      <View style={{ paddingHorizontal: 20 }}>
        {!data ? (
          <Waiting error={error} onRetry={load} />
        ) : data.length ? (
          data.map((p, i) => (
            <Row
              key={p.id}
              first={!i}
              title={p.name}
              sub={
                <>
                  {!!p.details && <Mute lines={2}>{p.details}</Mute>}
                  {p.showPublic && <Tag tone="ok">{t("Đang hiện trên trang Studio", "Shown on your page")}</Tag>}
                </>
              }
              right={<Money>{vnd(p.priceVnd)}</Money>}
              onPress={() => setEdit(p)}
            />
          ))
        ) : (
          <Empty action={t("Thêm gói đầu tiên", "Add the first package")} onPress={() => setEdit("new")}>
            {t("Lưu các gói bạn hay bán. Khi soạn hợp đồng chỉ cần chạm một gói, và khách xem được bảng giá trên trang Studio.", "Save the packages you sell. Tap one when writing a contract, and clients can see the price list on your page.")}
          </Empty>
        )}
      </View>
    </Screen>
  );
}

function Editor({ pkg, onDone }: { pkg?: AppPackage; onDone: () => void }) {
  const { t } = useI18n();
  const { run } = useActions();
  const { busy, errors, save } = useSave();
  const [f, setF] = useState({ name: pkg?.name ?? "", priceVnd: moneyText(pkg?.priceVnd ?? 0), details: pkg?.details ?? "" });
  const [showPublic, setShowPublic] = useState(pkg?.showPublic ?? true);
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const submit = async () => {
    if (await save(async () => setCached(PATH, await request("POST", `/api/app/${PATH}`, { ...f, ...(pkg && { id: pkg.id }), showPublic: showPublic ? "on" : "" })), t("Đã lưu gói", "Package saved"))) onDone();
  };
  const remove = () =>
    confirm({ title: t("Xóa gói này?", "Delete this package?"), message: t("Hợp đồng đã lập không thay đổi.", "Existing contracts do not change."), ok: t("Xóa", "Delete"), cancel: t("Giữ lại", "Keep it"), danger: true }, () =>
      void run(async () => setCached(PATH, await request("DELETE", `/api/app/${PATH}?id=${pkg!.id}`)), t("Đã xóa gói", "Package deleted")).then((ok) => ok && onDone()),
    );
  return (
    <Screen
      header={
        <Bar title={pkg ? t("Sửa gói", "Edit package") : t("Gói mới", "New package")} onBack={onDone}>
          {pkg && <LinkBtn onPress={remove}>{t("Xóa", "Delete")}</LinkBtn>}
        </Bar>
      }
      footer={
        <Btn primary busy={busy} onPress={() => void submit()}>
          {t("Lưu gói", "Save package")}
        </Btn>
      }
    >
      <Section style={{ paddingTop: 0 }}>
        <Field label={t("Tên gói", "Package name")} value={f.name} onChangeText={set("name")} error={errors.name} placeholder={t("Vd: Phóng sự cưới trọn ngày", "e.g. Full-day wedding story")} maxLength={120} />
        <Field label={t("Giá", "Price")} value={f.priceVnd} onChangeText={set("priceVnd")} error={errors.priceVnd} placeholder={t("8tr hoặc 8000000", "8000000")} autoCapitalize="none" />
        <Field label={t("Khách được gì, mỗi dòng một ý", "What is included, one per line")} value={f.details} onChangeText={set("details")} error={errors.details} multiline maxLength={1500} style={{ minHeight: 150 }} />
        <Toggle label={t("Hiện trong bảng giá trên trang Studio", "Show in the price list on my page")} on={showPublic} onChange={setShowPublic} />
      </Section>
    </Screen>
  );
}
