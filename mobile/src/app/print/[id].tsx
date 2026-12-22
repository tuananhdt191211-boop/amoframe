import type { AppPrintDetail } from "@web/app-types";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { Bar, Btn, LinkBtn, Money, Mute, Photo, Row, Screen, Section, Tag, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { BASE, request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";

export default function PrintOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = `prints/${id}`;
  const { data: o, error, refreshing, refresh, load } = useData<AppPrintDetail>(path);
  const c = useColors();
  const { t, vnd, dm } = useI18n();
  const { run, call, zalo, copy, share, web } = useActions();
  const [busy, setBusy] = useState(false);
  if (!o) {
    return (
      <Screen header={<Bar title={t("Đơn in ảnh", "Print order")} />}>
        <Waiting error={error} onRetry={load} />
      </Screen>
    );
  }
  const patch = async (body: object, done: string) => {
    setBusy(true);
    await run(async () => setCached(path, await request("PATCH", `/api/app/${path}`, body)), done);
    setBusy(false);
  };
  const cancelled = o.status === "CANCELLED";
  const cancel = () => confirm({ title: t("Hủy đơn in này?", "Cancel this order?"), message: t("Khách mở link sẽ thấy đơn đã hủy. Bạn mở lại được.", "The client will see it as cancelled. You can reopen it."), ok: t("Hủy đơn", "Cancel order"), cancel: t("Giữ lại", "Keep it"), danger: true }, () => void patch({ status: "CANCELLED" }, t("Đã hủy đơn", "Order cancelled")));
  const step = o.flow.filter((s) => s.reached).length;
  // Bấm nhầm thì lùi được một bước
  const back = step > 1 ? o.flow[step - 2] : null;
  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={<Bar title={t(`Đơn in ${o.code}`, `Order ${o.code}`)} />}
      footer={
        cancelled ? (
          <Btn busy={busy} onPress={() => void patch({ status: "NEW" }, t("Đã mở lại đơn", "Order reopened"))}>
            {t("Mở lại đơn", "Reopen order")}
          </Btn>
        ) : o.next ? (
          <Btn primary icon="ok" busy={busy} onPress={() => void patch({ status: o.next!.status }, t("Đã chuyển bước", "Order updated"))}>
            {t(`Chuyển sang: ${o.next.vi}`, `Move to: ${o.next.en}`)}
          </Btn>
        ) : undefined
      }
    >
      <Section style={{ paddingTop: 4 }}>
        <Txt size={24} weight="display" heading>
          {o.customerName}
        </Txt>
        <Mute>{[t(`Đặt ngày ${dm(o.day)}`, `Ordered ${dm(o.day)}`), o.albumTitle].filter(Boolean).join(", ")}</Mute>
        {cancelled ? (
          <Tag tone="warn">{t("Đơn đã hủy", "Cancelled")}</Tag>
        ) : (
          <View role="list" style={{ flexDirection: "row", gap: 4, marginTop: 14 }}>
            {o.flow.map((s) => (
              <View key={s.status} role="listitem" aria-label={t(s.vi, s.en)} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: s.reached ? c.red : c.line }} />
            ))}
          </View>
        )}
        {!cancelled && (
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
            <Txt weight="semibold">{t(o.statusLabel.vi, o.statusLabel.en)}</Txt>
            {back && <LinkBtn onPress={() => void patch({ status: back.status }, t("Đã lùi một bước", "Moved back"))}>{t("Lùi một bước", "Undo step")}</LinkBtn>}
          </View>
        )}
        <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
          <Btn icon="phone" onPress={() => call(o.phone)} style={{ flex: 1 }}>
            {t("Gọi", "Call")}
          </Btn>
          <Btn onPress={() => zalo(o.phone)} style={{ flex: 1 }}>
            {t("Nhắn Zalo", "Zalo")}
          </Btn>
        </View>
      </Section>

      <Section title={t("Ảnh cần in", "Photos to print")}>
        {o.items.map((i, n) => (
          <View key={i.id} style={{ paddingVertical: 12, borderTopWidth: n ? 1 : 0, borderColor: c.line, gap: 10 }}>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Txt weight="semibold" style={{ flex: 1 }}>{`${i.name} × ${i.qty}`}</Txt>
              <Money>{vnd(i.amountVnd)}</Money>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {i.photos.map((p, k) => (
                <View key={k} style={{ width: 76 }}>
                  <Photo id={p.photoId} label={p.fileName} style={{ width: 76, height: 76, borderRadius: 12 }} />
                  <Mute size={11.5} lines={1}>
                    {p.photoId ? p.fileName : t("Đã xóa", "Deleted")}
                  </Mute>
                </View>
              ))}
            </View>
          </View>
        ))}
        {o.ship && <Row title={t("Phí giao", "Delivery")} right={<Money>{o.shipVnd ? vnd(o.shipVnd) : t("Miễn phí", "Free")}</Money>} />}
        <Row
          title={t("Tổng tiền", "Total")}
          sub={o.paidDay ? <Tag tone="ok">{t(`Đã nhận ${dm(o.paidDay)}`, `Received ${dm(o.paidDay)}`)}</Tag> : <Tag tone="warn">{t("Chưa nhận tiền", "Not paid yet")}</Tag>}
          right={
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <Money>{vnd(o.totalVnd)}</Money>
              {!cancelled && !busy && (
                <LinkBtn onPress={() => (o.paid ? confirm({ title: t("Đổi lại thành chưa nhận?", "Mark as not received?"), ok: t("Đổi lại", "Change"), cancel: t("Thôi", "Cancel") }, () => void patch({ paid: false }, t("Đã đổi lại", "Changed"))) : void patch({ paid: true }, t("Đã ghi nhận tiền", "Payment recorded")))}>
                  {o.paid ? t("Đổi lại", "Undo") : t("Đánh dấu đã nhận", "Mark received")}
                </LinkBtn>
              )}
            </View>
          }
        />
      </Section>

      <Section title={t("Giao cho", "Deliver to")}>
        <Row first icon={o.ship ? "pin" : "home"} title={o.ship ? t("Giao tận nơi", "Delivery") : t("Nhận tại studio", "Studio pick-up")} sub={[o.phone, o.address].filter(Boolean).join("\n")} />
        {!!o.note && <Row icon="note" title={t("Lời nhắn của khách", "Message from the client")} sub={o.note} />}
        {o.clientId && <Row icon="users" title={t("Hồ sơ khách", "Client profile")} href={`/client/${o.clientId}`} />}
        {o.albumId && <Row icon="album" title={t("Mở album", "Open the album")} sub={o.albumTitle ?? undefined} href={`/album/${o.albumId}`} />}
      </Section>

      <Section style={{ gap: 10 }}>
        <Btn icon="share" onPress={() => void share(o.message)}>
          {t("Gửi khách xác nhận đơn", "Send confirmation")}
        </Btn>
        <Btn icon="copy" onPress={() => void copy(o.lab)}>
          {t("Chép danh sách gửi lab", "Copy list for the lab")}
        </Btn>
        <Btn icon="copy" onPress={() => void copy(o.lightroom)}>
          {t("Chép tên file cho Lightroom", "Copy names for Lightroom")}
        </Btn>
        <Btn icon="web" onPress={() => void web(`${BASE}/dashboard/studio/prints/${o.id}`)}>
          {t("Tải file gốc trên web", "Get the originals on the web")}
        </Btn>
        {!cancelled && o.status !== "DONE" && <Btn onPress={cancel}>{t("Hủy đơn", "Cancel order")}</Btn>}
      </Section>
    </Screen>
  );
}
