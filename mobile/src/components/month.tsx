import { solarToLunar } from "@web/lunar";
import { Pressable, View } from "react-native";
import { monthGrid, today, WEEKDAYS, WEEKDAYS_EN } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";
import { Txt } from "./ui";

export type DayMark = "booked" | "request" | "busy";

/** Lưới tháng có ngày âm; dùng cho màn Lịch và ô chọn ngày trong form */
export function MonthGrid({ month, value, onPick, marks }: { month: string; value: string; onPick: (day: string) => void; marks?: Map<string, DayMark> }) {
  const c = useColors();
  const { lang, t, longDay, lunar } = useI18n();
  const now = today();
  const say = { booked: t("có lịch", "booked"), request: t("có khách hỏi", "request waiting"), busy: t("bận", "busy") };
  const cells = monthGrid(month);
  return (
    <View style={{ paddingHorizontal: 12 }}>
      <View style={{ flexDirection: "row" }} aria-hidden>
        {(lang === "en" ? WEEKDAYS_EN : WEEKDAYS).map((d) => (
          <Txt key={d} size={13} color="mute" style={{ flex: 1, textAlign: "center", paddingVertical: 6 }}>
            {d}
          </Txt>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={{ flexDirection: "row", marginBottom: 2 }}>
          {cells.slice(w * 7, w * 7 + 7).map((day, i) => {
            if (!day) return <View key={i} style={{ flex: 1 }} />;
            const [y, m, d] = day.split("-").map(Number);
            const l = solarToLunar(d, m, y);
            const on = day === value;
            const mark = marks?.get(day);
            return (
              <Pressable
                key={day}
                role="button"
                aria-label={[longDay(day), lunar(day), mark && say[mark]].filter(Boolean).join(", ")}
                aria-pressed={on}
                onPress={() => onPick(day)}
                style={({ pressed }) => ({ flex: 1, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.red : "transparent", opacity: pressed ? 0.7 : 1 })}
              >
                <Txt size={16} weight={day === now ? "semibold" : "medium"} color={on ? "#ffffff" : day === now ? "redText" : "ink"} style={{ lineHeight: 19 }}>
                  {d}
                </Txt>
                {/* Mồng một ghi kèm tháng âm */}
                <Txt size={12} color={on ? "#ffe1e5" : "mute"} style={{ lineHeight: 15 }}>
                  {l.day === 1 ? `1/${l.month}` : l.day}
                </Txt>
                {mark && <View style={{ position: "absolute", bottom: 3, width: 18, height: 3, borderRadius: 2, backgroundColor: on ? "#ffffff" : mark === "booked" ? c.red : mark === "request" ? c.warn : c.mute }} />}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
