import type { AppBooking } from "@web/app-types";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";
import { Mute, Tag, Txt } from "./ui";

export const bookingName = (b: AppBooking) => b.clientName || b.title;

export function useBookingText() {
  const { t, dm } = useI18n();
  return {
    time: (b: AppBooking) => (b.allDay ? t("Cả ngày", "All day") : b.endDay === b.day ? `${b.start} – ${b.end}` : `${b.start} – ${b.end}, ${dm(b.endDay)}`),
    /** Việc của buổi: dịch vụ, không có thì tên lịch */
    what: (b: AppBooking) => b.service || (b.clientName ? b.title : ""),
    status: (b: AppBooking) =>
      b.status === "REQUEST"
        ? ({ text: t("Chờ bạn nhận lịch", "Waiting for your answer"), tone: "warn" } as const)
        : b.status === "DONE"
          ? ({ text: t("Đã xong", "Done"), tone: "ok" } as const)
          : b.status === "CANCELLED"
            ? ({ text: t("Đã hủy", "Cancelled"), tone: "mute" } as const)
            : null,
  };
}

/** Một dòng lịch: giờ (hoặc ngày) bên trái, khách và việc bên phải */
export function BookingRow({ b, first, dated }: { b: AppBooking; first?: boolean; dated?: boolean }) {
  const c = useColors();
  const { t, dm } = useI18n();
  const text = useBookingText();
  const status = text.status(b);
  const start = b.allDay ? t("Cả ngày", "All day") : b.start;
  return (
    <Pressable role="button" onPress={() => router.push(`/booking/${b.id}`)} style={({ pressed }) => ({ flexDirection: "row", gap: 14, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderColor: c.line, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 62 }}>
        <Txt weight="semibold" numeric>
          {dated ? dm(b.day) : start}
        </Txt>
        <Mute numeric>{dated ? start : b.allDay ? "" : b.end}</Mute>
      </View>
      <View style={{ flex: 1 }}>
        <Txt weight="semibold">{b.isBlock ? b.title : bookingName(b)}</Txt>
        {b.isBlock ? <Mute>{b.note || t("Không nhận lịch", "Not taking bookings")}</Mute> : !!text.what(b) && <Mute>{text.what(b)}</Mute>}
        {status && <Tag tone={status.tone}>{status.text}</Tag>}
      </View>
    </Pressable>
  );
}
