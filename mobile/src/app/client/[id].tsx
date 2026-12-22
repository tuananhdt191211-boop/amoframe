import type { AppClientDetail } from "@web/app-types";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { BookingRow } from "@/components/booking";
import { ContractRow } from "@/components/contract";
import { Icon } from "@/components/icon";
import { Btn, Cover, LinkBtn, Money, RoundBtn, Row, Screen, Section, Thumb, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { BASE } from "@/lib/api";
import { useData } from "@/lib/data";
import { today } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useStudio } from "@/lib/session";
import { useColors } from "@/lib/theme";

export default function Client() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: x, error, refreshing, refresh, load } = useData<AppClientDetail>(`clients/${id}`);
  const { t, lang, vnd, num } = useI18n();
  const { call, zalo, share } = useActions();
  const studio = useStudio();
  if (!x) {
    return (
      <Screen>
        <Waiting error={error} onRetry={load} />
      </Screen>
    );
  }
  const addBooking = () => router.push({ pathname: "/booking/edit", params: { clientName: x.name, clientPhone: x.phone ?? "" } });
  // Gói miễn phí của thiệp là dùng thử (src/lib/plans.ts trên web): nói rõ để cặp đôi không hiểu lầm là tặng trọn gói
  const gift = () => {
    const link = `${BASE}/signup?next=/dashboard/new`;
    return share(t(`${studio.displayName} gửi ${x.name} link làm thiệp cưới online trên Amoframe. Chọn mẫu, điền ngày cưới là có thiệp gửi khách, dùng thử miễn phí:\n${link}`, `${studio.displayName} is sharing a link for ${x.name} to make an online wedding invitation on Amoframe. Pick a design, add your date and send it to guests. Free to try:\n${link}`));
  };
  return (
    <Screen top={false} refreshing={refreshing} onRefresh={refresh}>
      <Cover id={x.coverId} title={x.name} sub={x.phone ?? undefined}>
        <RoundBtn solid icon="note" label={t("Sửa thông tin khách", "Edit client")} onPress={() => router.push(`/client/edit?id=${x.id}`)} />
      </Cover>
      <Section style={{ paddingTop: 18 }}>
        <Progress x={x} />
        {!!x.phone && (
          <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
            <Btn primary icon="phone" onPress={() => call(x.phone!)} style={{ flex: 1 }}>
              {t("Gọi", "Call")}
            </Btn>
            <Btn onPress={() => zalo(x.phone!)} style={{ flex: 1 }}>
              {t("Nhắn Zalo", "Zalo")}
            </Btn>
          </View>
        )}
      </Section>
      <Section title={t("Lịch", "Bookings")} right={<LinkBtn onPress={addBooking}>{t("Thêm lịch", "Add")}</LinkBtn>}>
        {x.bookings.length ? x.bookings.map((b, i) => <BookingRow key={b.id} b={{ ...b, clientName: b.service ?? b.title, service: null, title: b.location ?? "" }} first={!i} dated />) : <Txt color="mute">{t("Chưa có lịch nào.", "No bookings yet.")}</Txt>}
      </Section>
      <Section title="Album" right={<LinkBtn onPress={() => router.push({ pathname: "/album/new", params: { clientId: x.id, title: x.name } })}>{t("Tạo album", "New album")}</LinkBtn>}>
        {x.albums.length ? x.albums.map((a, i) => <Row key={a.id} first={!i} left={<Thumb id={a.coverIds[0]} />} title={a.title} sub={`${num(a.count)} ${t("ảnh", "photos")}`} href={`/album/${a.id}`} />) : <Txt color="mute">{t("Chưa có album nào.", "No albums yet.")}</Txt>}
      </Section>
      <Section title={t("Hợp đồng và tiền", "Contracts and money")} right={<LinkBtn onPress={() => router.push(`/contract/edit?client=${x.id}`)}>{t("Soạn hợp đồng", "New contract")}</LinkBtn>}>
        {x.contracts.length > 0 || x.paid > 0 || x.owed > 0 ? (
          <>
          {x.contracts.map((c, i) => (
            <ContractRow key={c.id} c={c} first={!i} />
          ))}
          <Row first={!x.contracts.length} icon="money" title={t("Đã nhận", "Received")} right={<Money>{vnd(x.paid)}</Money>} />
          {x.owed > 0 && <Row icon="money" title={t("Còn phải thu", "Still to collect")} right={<Money color="warn">{vnd(x.owed)}</Money>} />}
          </>
        ) : (
          <Txt color="mute">{t("Chưa có hợp đồng nào.", "No contracts yet.")}</Txt>
        )}
      </Section>
      <Section>
        <Row first icon="star" title={t("Xin đánh giá", "Ask for a review")} sub={t("Gửi khách link chấm sao và viết cảm nhận", "Send a link to rate and write a few words")} onPress={() => router.push({ pathname: "/reviews", params: { clientId: x.id, clientName: x.name } })} />
        <Row icon="heart" title={t("Tặng thiệp cưới", "Gift a wedding invitation")} sub={t("Gửi cặp đôi link làm thiệp online trên Amoframe", "Send the couple a link to make one on Amoframe")} right={<Icon name="share" color="mute" size={20} />} onPress={() => void gift()} />
      </Section>
      {(x.source || x.email || x.address || x.note) && (
        <Section title={t("Thông tin thêm", "Details")}>
          {[
            [t("Biết studio qua", "Found the studio through"), x.source?.[lang]],
            ["Email", x.email],
            [t("Địa chỉ", "Address"), x.address],
            [t("Ghi chú", "Note"), x.note],
          ]
            .filter(([, v]) => v)
            .map(([k, v], i) => (
              <Row key={k} first={!i} title={k!} sub={v!} />
            ))}
        </Section>
      )}
    </Screen>
  );
}

/** Năm mốc của một khách, đọc từ dữ liệu đã có (không phải đánh dấu tay) */
function Progress({ x }: { x: AppClientDetail }) {
  const c = useColors();
  const { t } = useI18n();
  const now = today();
  const jobs = x.bookings.filter((b) => b.status === "CONFIRMED" || b.status === "DONE");
  const steps: [string, boolean][] = [
    [t("Đặt lịch", "Booked"), jobs.length > 0],
    [t("Ký hợp đồng", "Signed"), x.contracts.some((k) => k.status === "SIGNED")],
    [t("Đã chụp", "Shot"), jobs.some((b) => b.status === "DONE" || b.endDay < now)],
    [t("Chọn ảnh", "Picked"), x.albums.some((a) => a.submitted > 0)],
    [t("Thu đủ", "Paid"), x.paid > 0 && x.owed === 0],
  ];
  return (
    <View role="list" style={{ flexDirection: "row", gap: 4 }}>
      {steps.map(([label, on]) => (
        <View key={label} role="listitem" aria-label={`${label}: ${on ? t("xong", "done") : t("chưa", "not yet")}`} style={{ flex: 1, gap: 6 }}>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: on ? c.red : c.line }} />
          <Txt size={12.5} weight={on ? "semibold" : "regular"} color={on ? "ink" : "mute"}>
            {label}
          </Txt>
        </View>
      ))}
    </View>
  );
}
