import type { AppBooking } from "@web/app-types";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { bookingName, useBookingText } from "@/components/booking";
import { confirm } from "@/components/confirm";
import { useToast } from "@/components/toast";
import { Btn, Cover, goBack, Hint, LinkBtn, Money, Row, RoundBtn, Screen, Section, Tag, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { ApiError, errorText, request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";

export default function Booking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = `bookings/${id}`;
  const { data: b, error, refreshing, refresh, load } = useData<AppBooking>(path);
  const { t, longDay, lunar, vnd } = useI18n();
  const text = useBookingText();
  const toast = useToast();
  const { call, zalo, map } = useActions();
  const [busy, setBusy] = useState(false);

  if (!b) {
    return (
      <Screen>
        <Waiting error={error} onRetry={load} />
      </Screen>
    );
  }

  const patch = async (body: object, done: string) => {
    setBusy(true);
    try {
      setCached(path, await request<AppBooking>("PATCH", `/api/app/${path}`, body));
      toast(done);
    } catch (e) {
      // Trùng lịch: hỏi lại, vẫn muốn nhận thì gửi kèm force
      if (e instanceof ApiError && e.conflict) {
        confirm({ title: t("Trùng lịch", "Overlapping booking"), message: e.message, ok: t("Vẫn nhận", "Accept anyway"), cancel: t("Để sau", "Not now") }, () => void patch({ ...body, force: true }, done));
      } else toast(errorText(e));
    }
    setBusy(false);
  };
  const cancel = () =>
    confirm({ title: b.status === "REQUEST" ? t("Từ chối yêu cầu này?", "Decline this request?") : t("Hủy lịch này?", "Cancel this booking?"), message: t("App không tự báo cho khách, bạn nhắn khách giúp nhé.", "The app does not notify the client, so please message them."), ok: b.status === "REQUEST" ? t("Từ chối", "Decline") : t("Hủy lịch", "Cancel booking"), cancel: t("Giữ lại", "Keep"), danger: true }, () => void patch({ status: "CANCELLED" }, t("Đã hủy lịch", "Booking cancelled")));
  const remove = () =>
    confirm({ title: t("Xóa hẳn lịch này?", "Delete this booking?"), message: t("Không khôi phục lại được.", "This cannot be undone."), ok: t("Xóa", "Delete"), cancel: t("Giữ lại", "Keep"), danger: true }, async () => {
      try {
        await request("DELETE", `/api/app/${path}`);
        toast(t("Đã xóa lịch", "Booking deleted"));
        goBack();
      } catch (e) {
        toast(errorText(e));
      }
    });

  const status = text.status(b);
  const open = b.status === "CONFIRMED" || b.status === "REQUEST";
  return (
    <Screen top={false} refreshing={refreshing} onRefresh={refresh}>
      <Cover id={b.coverId} title={b.isBlock ? b.title : bookingName(b)} sub={text.what(b)}>
        <RoundBtn solid icon="note" label={t("Sửa lịch", "Edit booking")} onPress={() => router.push(`/booking/edit?id=${b.id}`)} />
      </Cover>
      <Section style={{ paddingTop: 12 }}>
        {status && (
          <View style={{ paddingBottom: 6 }}>
            <Tag tone={status.tone}>{status.text}</Tag>
          </View>
        )}
        <Row first icon="clock" title={text.time(b)} sub={`${longDay(b.day)}, ${lunar(b.day)}`} />
        {!!b.location && <Row icon="pin" title={b.location} right={<LinkBtn onPress={() => map(b.location!)}>{t("Chỉ đường", "Directions")}</LinkBtn>} />}
        {!!b.clientNote && <Row icon="note" title={t("Lời nhắn của khách", "Message from the client")} sub={b.clientNote} />}
        {!!b.note && <Row icon="note" title={t("Ghi chú", "Note")} sub={b.note} />}
        {!!b.clientPhone && (
          <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
            <Btn primary icon="phone" onPress={() => call(b.clientPhone!)} style={{ flex: 1 }}>
              {t("Gọi khách", "Call")}
            </Btn>
            <Btn onPress={() => zalo(b.clientPhone!)} style={{ flex: 1 }}>
              {t("Nhắn Zalo", "Zalo")}
            </Btn>
          </View>
        )}
      </Section>

      {b.status === "REQUEST" && (
        <Section title={t("Khách đang chờ bạn trả lời", "The client is waiting for your answer")}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Btn primary icon="ok" busy={busy} onPress={() => void patch({ status: "CONFIRMED" }, t("Đã nhận lịch", "Booking accepted"))} style={{ flex: 1 }}>
              {t("Nhận lịch", "Accept")}
            </Btn>
            <Btn disabled={busy} onPress={cancel} style={{ flex: 1 }}>
              {t("Từ chối", "Decline")}
            </Btn>
          </View>
        </Section>
      )}

      {!b.isBlock && (
        <Section>
          {b.priceVnd != null && <Row first icon="money" title={t("Giá", "Price")} right={<Money>{vnd(b.priceVnd)}</Money>} />}
          {b.depositVnd != null && (
            <Row
              first={b.priceVnd == null}
              icon="money"
              title={t("Tiền cọc", "Deposit")}
              sub={b.depositPaid ? <Tag tone="ok">{t("Đã nhận", "Received")}</Tag> : <Tag tone="warn">{t("Chưa nhận", "Not received")}</Tag>}
              right={
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Money>{vnd(b.depositVnd)}</Money>
                  {!b.contractId && <LinkBtn onPress={() => void patch({ depositPaid: !b.depositPaid }, t("Đã lưu", "Saved"))}>{b.depositPaid ? t("Đổi lại chưa nhận", "Undo") : t("Đánh dấu đã nhận", "Mark received")}</LinkBtn>}
                </View>
              }
            />
          )}
          {b.contractId ? (
            <Row icon="doc" title={t("Hợp đồng", "Contract")} href={`/contract/${b.contractId}`} />
          ) : (
            b.status !== "CANCELLED" && <Row icon="doc" title={t("Lập hợp đồng", "Write a contract")} sub={t("Điền sẵn khách, ngày và giá của lịch này", "Filled in with this booking's client, date and price")} href={`/contract/edit?booking=${b.id}`} />
          )}
          {b.clientId && <Row icon="users" title={t("Hồ sơ khách", "Client profile")} sub={t("Lịch, album, hợp đồng của khách này", "This client's bookings, albums and contracts")} href={`/client/${b.clientId}`} />}
        </Section>
      )}

      <Section>
        {b.status === "CONFIRMED" && !b.isBlock && (
          <Btn primary icon="ok" busy={busy} onPress={() => void patch({ status: "DONE" }, t("Đã đánh dấu xong", "Marked as done"))} style={{ marginBottom: 10 }}>
            {t("Đánh dấu đã xong", "Mark as done")}
          </Btn>
        )}
        {(b.status === "DONE" || b.status === "CANCELLED") && (
          <Btn busy={busy} onPress={() => void patch({ status: "CONFIRMED" }, t("Đã mở lại lịch", "Booking reopened"))} style={{ marginBottom: 10 }}>
            {t("Mở lại lịch", "Reopen")}
          </Btn>
        )}
        {open && !b.isBlock && b.status !== "REQUEST" && <Btn onPress={cancel}>{t("Hủy lịch", "Cancel booking")}</Btn>}
        {(b.isBlock || b.status === "CANCELLED") && <Btn onPress={remove}>{t("Xóa lịch", "Delete")}</Btn>}
        {b.contractId && b.depositVnd != null && <Hint>{t("Lịch này có hợp đồng nên tiền được ghi ở từng đợt trong hợp đồng.", "This booking has a contract, so payments are recorded there.")}</Hint>}
      </Section>
    </Screen>
  );
}
