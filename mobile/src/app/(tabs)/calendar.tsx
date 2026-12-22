import type { AppBooking } from "@web/app-types";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { BookingRow } from "@/components/booking";
import { MonthGrid, type DayMark } from "@/components/month";
import { BigTitle, LinkBtn, RoundBtn, Screen, Section, Txt, Waiting } from "@/components/ui";
import { useData } from "@/lib/data";
import { addDays, isDayKey, shiftMonth, today } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";

export default function Calendar() {
  const { t, month: monthName, longDay } = useI18n();
  // Mở từ thông báo: nhảy tới đúng ngày
  const { day: wanted } = useLocalSearchParams<{ day?: string }>();
  const [opened, setOpened] = useState<string>();
  const [day, setDay] = useState(today);
  if (wanted !== opened) {
    setOpened(wanted);
    if (wanted && isDayKey(wanted)) setDay(wanted);
  }
  const month = day.slice(0, 7);
  // Đọc luôn hai tuần đầu tháng sau cho mục Sắp tới
  const { data, error, refreshing, refresh, load } = useData<AppBooking[]>(`bookings?from=${month}-01&to=${addDays(`${shiftMonth(month, 1)}-01`, 13)}`);

  const marks = useMemo(() => {
    const m = new Map<string, DayMark>();
    for (const b of data ?? []) {
      const mark: DayMark = b.isBlock ? "busy" : b.status === "REQUEST" ? "request" : "booked";
      for (let d = b.day; d <= b.endDay; d = addDays(d, 1)) if (mark === "booked" || !m.has(d) || (mark === "request" && m.get(d) === "busy")) m.set(d, mark);
    }
    return m;
  }, [data]);
  const ofDay = data?.filter((b) => b.day <= day && b.endDay >= day) ?? [];
  const later = data?.filter((b) => b.day > day && !b.isBlock).slice(0, 4) ?? [];

  const go = (n: number) => {
    const next = shiftMonth(month, n);
    setDay(today().startsWith(next) ? today() : `${next}-01`);
  };
  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <BigTitle title={monthName(month)}>
          {month !== today().slice(0, 7) && <LinkBtn onPress={() => setDay(today())}>{t("Hôm nay", "Today")}</LinkBtn>}
          <RoundBtn icon="back" label={t("Tháng trước", "Previous month")} onPress={() => go(-1)} />
          <RoundBtn icon="next" label={t("Tháng sau", "Next month")} onPress={() => go(1)} />
        </BigTitle>
      }
    >
      <MonthGrid month={month} value={day} onPick={setDay} marks={marks} />
      <Section title={longDay(day)} right={<LinkBtn onPress={() => router.push(`/booking/edit?day=${day}`)}>{t("Thêm lịch", "Add")}</LinkBtn>}>
        {!data ? <Waiting error={error} onRetry={load} /> : ofDay.length ? ofDay.map((b, i) => <BookingRow key={b.id} b={b} first={!i} />) : <Txt color="mute">{t("Ngày này còn trống.", "This day is free.")}</Txt>}
      </Section>
      {later.length > 0 && (
        <Section title={t("Sắp tới", "Coming up")}>
          {later.map((b, i) => (
            <BookingRow key={b.id} b={b} first={!i} dated />
          ))}
        </Section>
      )}
    </Screen>
  );
}
