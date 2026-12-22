import type { AppBooking, AppOverview } from "@web/app-types";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Avatar } from "@/components/avatar";
import { bookingName, BookingRow, useBookingText } from "@/components/booking";
import { InstallCard } from "@/components/install";
import { PushCard } from "@/components/push";
import { BigTitle, Btn, Mute, Photo, Row, Screen, Section, Shade, Tag, Thumb, Txt, Waiting } from "@/components/ui";
import { debtHref } from "@/lib/debt-link";
import { useData } from "@/lib/data";
import { today } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";

export default function Today() {
  const { t, longDay, lunar, dm, short } = useI18n();
  const { data, error, refreshing, refresh, load } = useData<AppOverview>("overview");
  const day = data?.today ?? today();
  const jobs = data?.todayBookings.filter((b) => !b.isBlock) ?? [];
  const hero = jobs.find((b) => b.status !== "DONE") ?? jobs[0] ?? data?.next;
  const rest = data?.todayBookings.filter((b) => b !== hero) ?? [];

  const todo = data
    ? [
        ...data.requests.map((b) => ({ key: b.id, cover: b.coverId, title: bookingName(b), sub: <Mute>{t("Xin đặt lịch ", "Wants to book ") + dm(b.day)}</Mute>, href: `/booking/${b.id}` as const })),
        ...data.picks.map((p) => ({ key: p.albumId + p.guest, cover: p.coverId, title: p.title, sub: <Mute>{t(`${p.guest} đã gửi ${p.count} ảnh chọn`, `${p.guest} sent ${p.count} picks`)}</Mute>, href: `/album/${p.albumId}?tab=picks` as const })),
        ...data.prints.map((o) => ({ key: o.id, cover: null, icon: "print" as const, title: o.customerName, sub: <Mute>{t(`Đơn in mới, ${short(o.totalVnd)}`, `New print order, ${short(o.totalVnd)}`)}</Mute>, href: `/print/${o.id}` as const })),
        ...data.overdue.map((d) => ({ key: d.id, cover: null, icon: "money" as const, title: d.clientName, sub: <Tag tone="redText">{t(`Quá hạn ${short(d.amount)}`, `Overdue ${short(d.amount)}`)}</Tag>, href: debtHref(d) })),
        ...data.unsigned.map((c) => ({ key: c.id, cover: null, icon: "doc" as const, title: c.clientName, sub: <Mute>{c.viewed ? t("Khách đã xem hợp đồng, chưa ký", "Has seen the contract, not signed yet") : t("Hợp đồng chờ khách ký", "Contract waiting for signature")}</Mute>, href: `/contract/${c.id}` as const })),
      ]
    : [];

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <BigTitle title={t("Hôm nay", "Today")} sub={`${longDay(day)}, ${lunar(day)}`}>
          <Avatar onPress={() => router.push("/studio")} />
        </BigTitle>
      }
    >
      {!data ? (
        <Waiting error={error} onRetry={load} />
      ) : (
        <>
          <PushCard />
          {hero ? (
            <Hero b={hero} today={day} />
          ) : (
            <Section style={{ paddingTop: 6 }}>
              <Txt color="mute" style={{ marginBottom: 14 }}>
                {t("Chưa có buổi nào sắp tới.", "No upcoming jobs yet.")}
              </Txt>
              <Btn primary icon="plus" onPress={() => router.push("/booking/edit")}>
                {t("Thêm lịch", "Add a booking")}
              </Btn>
            </Section>
          )}
          {rest.length > 0 && (
            <Section title={t("Còn lại hôm nay", "Also today")}>
              {rest.map((b, i) => (
                <BookingRow key={b.id} b={b} first={!i} />
              ))}
            </Section>
          )}
          <Section title={t("Cần bạn xử lý", "Needs you")} right={todo.length > 0 && <Tag>{todo.length}</Tag>}>
            {todo.length ? todo.map(({ key, cover, ...r }, i) => <Row key={key} first={!i} left={<Thumb id={cover} icon={"icon" in r ? r.icon : "cal"} />} title={r.title} sub={r.sub} href={r.href} />) : <Txt color="mute">{t("Không còn việc nào chờ bạn.", "Nothing is waiting for you.")}</Txt>}
          </Section>
          <MoneyCard m={data.money} />
          <View style={{ paddingHorizontal: 12, paddingTop: 16 }}>
            <InstallCard />
          </View>
        </>
      )}
    </Screen>
  );
}

function Hero({ b, today: day }: { b: AppBooking; today: string }) {
  const c = useColors();
  const { t, longDay, dm } = useI18n();
  const text = useBookingText();
  const isToday = b.day <= day;
  return (
    <Pressable role="button" onPress={() => router.push(`/booking/${b.id}`)} style={({ pressed }) => ({ marginHorizontal: 12, height: b.coverId ? 432 : 250, borderRadius: 30, overflow: "hidden", backgroundColor: c.deep, justifyContent: "flex-end", opacity: pressed ? 0.92 : 1 })}>
      {b.coverId && (
        <>
          <Photo id={b.coverId} variant="preview" style={{ position: "absolute", inset: 0 }} />
          <Shade />
        </>
      )}
      <View style={{ position: "absolute", top: 16, left: 16, backgroundColor: "#ffffff", borderRadius: 14, paddingVertical: 7, paddingHorizontal: 13 }}>
        <Txt size={14} weight="semibold" color="#5b0d1e">
          {isToday ? (b.status === "DONE" ? t("Đã xong", "Done") : t("Hôm nay", "Today")) : t(`Buổi tới, ${dm(b.day)}`, `Next up, ${dm(b.day)}`)}
        </Txt>
      </View>
      <View style={{ paddingHorizontal: 22, paddingBottom: 20, gap: 4 }}>
        <Txt size={14.5} weight="medium" color="#ffffff" numeric>
          {isToday ? text.time(b) : `${longDay(b.day)}, ${text.time(b)}`}
        </Txt>
        <Txt size={38} weight="display" color="#ffffff" heading lines={3}>
          {bookingName(b)}
        </Txt>
        {(!!text.what(b) || !!b.location) && (
          <Txt size={14.5} color="#ffffff">
            {[text.what(b), b.location].filter(Boolean).join("\n")}
          </Txt>
        )}
      </View>
    </Pressable>
  );
}

function MoneyCard({ m }: { m: AppOverview["money"] }) {
  const c = useColors();
  const { t, vnd, short, month } = useI18n();
  const all = m.in + m.overdue + m.upcoming;
  return (
    <Pressable role="button" onPress={() => router.push("/money")} style={({ pressed }) => ({ marginHorizontal: 12, marginTop: 28, padding: 22, borderRadius: 30, backgroundColor: c.deep, opacity: pressed ? 0.92 : 1 })}>
      <Txt size={14} color="#f3d3d8">
        {t(`Đã thu ${month(m.month).toLowerCase()}`, `Received in ${month(m.month)}`)}
      </Txt>
      <Txt size={36} weight="semibold" color="#ffffff" numeric>
        {vnd(m.in)}
      </Txt>
      {all > 0 && (
        <View style={{ flexDirection: "row", gap: 3, height: 10, borderRadius: 5, overflow: "hidden", marginTop: 14 }}>
          {(
            [
              [m.in, "#ffffff"],
              [m.overdue, "#e8798b"],
              [m.upcoming, "#ffffff40"],
            ] as const
          ).map(([n, color]) => n > 0 && <View key={color} style={{ flex: n / all, backgroundColor: color }} />)}
        </View>
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, marginTop: 10 }}>
        <Txt size={14} color="#f3d3d8">
          {t("Quá hạn", "Overdue")} {short(m.overdue)}
        </Txt>
        <Txt size={14} color="#f3d3d8">
          {t("Chưa đến hạn", "Not due yet")} {short(m.upcoming)}
        </Txt>
      </View>
    </Pressable>
  );
}
