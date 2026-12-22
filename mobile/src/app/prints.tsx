import type { AppPrints } from "@web/app-types";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Bar, Btn, Chip, Empty, LinkBtn, Money, Mute, Row, Screen, Section, Seg, Tag, Thumb, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";

type Filter = "all" | "new" | "doing" | "unpaid" | "done";
const MATCH: Record<Filter, (o: AppPrints["orders"][number]) => boolean> = {
  all: () => true,
  new: (o) => o.status === "NEW",
  doing: (o) => ["CONFIRMED", "PRINTING", "READY"].includes(o.status),
  unpaid: (o) => !o.paid && o.status !== "NEW" && o.status !== "CANCELLED",
  done: (o) => o.status === "DONE",
};

export default function Prints() {
  const { t, vnd, dm, num } = useI18n();
  const { data, error, refreshing, refresh, load } = useData<AppPrints>("prints");
  const [tab, setTab] = useState<"orders" | "prices">("orders");
  const [filter, setFilter] = useState<Filter>("all");
  const fresh = data?.orders.filter(MATCH.new).length ?? 0;
  const orders = data?.orders.filter(MATCH[filter]) ?? [];
  const filters: [Filter, string][] = [
    ["all", t("Tất cả", "All")],
    ["new", t("Mới", "New")],
    ["doing", t("Đang làm", "In progress")],
    ["unpaid", t("Chưa trả tiền", "Unpaid")],
    ["done", t("Đã giao", "Delivered")],
  ];
  return (
    <Screen refreshing={refreshing} onRefresh={refresh} header={<Bar title={t("Đơn in ảnh", "Print orders")} />}>
      <View style={{ paddingHorizontal: 20 }}>
        <Seg
          value={tab}
          onChange={setTab}
          options={[
            ["orders", t("Đơn in", "Orders") + (fresh ? ` ${fresh}` : "")],
            ["prices", t("Bảng giá, giao hàng", "Prices, delivery")],
          ]}
        />
      </View>
      {!data ? (
        <Waiting error={error} onRetry={load} />
      ) : tab === "prices" ? (
        <Prices data={data} />
      ) : (
        <>
          {!data.orders.length ? (
            <Section>
              <Empty action={data.products.length ? undefined : t("Lập bảng giá in", "Set up print prices")} onPress={() => setTab("prices")}>
                {t("Chưa có đơn in. Để nhận đơn: lập bảng giá in, rồi mở cài đặt của từng album và bật Cho khách đặt in ảnh.", "No print orders yet. To take orders, set your print prices, then turn on Let clients order prints in an album's settings.")}
              </Empty>
              {data.printAlbums > 0 && <Mute>{t(`${num(data.printAlbums)} album đang cho khách đặt in.`, `${num(data.printAlbums)} albums accept print orders.`)}</Mute>}
            </Section>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingTop: 16 }}>
                {filters.map(([k, label]) => (
                  <Chip key={k} on={filter === k} onPress={() => setFilter(k)}>
                    {label}
                  </Chip>
                ))}
              </ScrollView>
              <Section style={{ paddingTop: 10 }}>
                {orders.map((o, i) => (
                  <Row
                    key={o.id}
                    first={!i}
                    left={<Thumb id={o.coverId} icon="print" />}
                    title={o.customerName}
                    sub={
                      <>
                        <Mute>{[t(`${num(o.photos)} ảnh`, `${num(o.photos)} photos`), dm(o.day), o.albumTitle].filter(Boolean).join(", ")}</Mute>
                        <Tag tone={o.status === "NEW" ? "redText" : o.status === "DONE" ? "ok" : "mute"}>{t(o.statusLabel.vi, o.statusLabel.en)}</Tag>
                      </>
                    }
                    right={
                      <View style={{ alignItems: "flex-end" }}>
                        <Money>{vnd(o.totalVnd)}</Money>
                        {o.status !== "CANCELLED" && <Tag tone={o.paid ? "ok" : "warn"}>{o.paid ? t("Đã trả", "Paid") : t("Chưa trả", "Unpaid")}</Tag>}
                      </View>
                    }
                    href={`/print/${o.id}`}
                  />
                ))}
                {!orders.length && <Txt color="mute">{t("Không có đơn nào ở mục này.", "No orders here.")}</Txt>}
              </Section>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

function Prices({ data }: { data: AppPrints }) {
  const { t, vnd } = useI18n();
  const { run } = useActions();
  const { products, settings } = data;
  const move = (id: string, dir: -1 | 1) => void run(async () => setCached("prints", await request("PATCH", "/api/app/print-products", { id, move: dir })));
  const kind = (k: string) => {
    const x = data.kinds.find((o) => o.key === k);
    return x ? t(x.vi, x.en) : "";
  };
  const ship = settings.shipVnd === null ? null : settings.shipVnd ? t(`Giao tận nơi ${vnd(settings.shipVnd)}`, `Delivery ${vnd(settings.shipVnd)}`) : t("Giao tận nơi miễn phí", "Free delivery");
  return (
    <>
      <Section title={t("Bảng giá in", "Print prices")}>
        {products.map((p, i) => (
          <Row
            key={p.id}
            first={!i}
            title={p.size ? `${p.name}, ${p.size}` : p.name}
            sub={
              <>
                <Mute>{p.kind === "album" ? t(`${kind(p.kind)}, ${p.minPhotos} đến ${p.maxPhotos} ảnh`, `${kind(p.kind)}, ${p.minPhotos} to ${p.maxPhotos} photos`) : kind(p.kind)}</Mute>
                {!p.active && <Tag tone="warn">{t("Ngừng bán", "Not on sale")}</Tag>}
              </>
            }
            right={
              <View style={{ alignItems: "flex-end", gap: 6 }}>
                <Money>{vnd(p.priceVnd)}</Money>
                {i > 0 && <LinkBtn onPress={() => move(p.id, -1)}>{t("Đưa lên", "Move up")}</LinkBtn>}
              </View>
            }
            href={`/print/product?id=${p.id}`}
          />
        ))}
        {!products.length && <Txt color="mute">{t("Chưa có sản phẩm in. Thêm ảnh lẻ, ảnh khung hoặc album in để khách đặt.", "No print products yet. Add prints, frames or photo books for clients to order.")}</Txt>}
        <Btn primary={!products.length} icon="plus" onPress={() => router.push("/print/product")} style={{ marginTop: 14 }}>
          {t("Thêm sản phẩm in", "Add a product")}
        </Btn>
      </Section>
      <Section title={t("Cách giao", "Delivery")}>
        <Row first icon="home" title={[ship, settings.pickup && t("nhận tại studio", "studio pick-up")].filter(Boolean).join(", ") || t("Chưa đặt", "Not set")} sub={settings.note || t("Chạm để sửa phí giao và lưu ý cho khách", "Tap to edit the fee and note")} href="/print/delivery" />
      </Section>
    </>
  );
}
