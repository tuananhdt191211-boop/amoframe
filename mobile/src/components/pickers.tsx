import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { shiftMonth, today } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";
import { Icon } from "./icon";
import { MonthGrid } from "./month";
import { Hint, Label, LinkBtn, RoundBtn, Txt } from "./ui";

/** Ô chọn ngày: chạm để mở lưới tháng (có ngày âm) ngay bên dưới */
export function DayField({ label, value, onChange, error, empty }: { label: string; value: string; onChange: (d: string) => void; error?: string; /** Ô không bắt buộc: chữ hiện khi chưa chọn ngày */ empty?: string }) {
  const c = useColors();
  const { t, longDay, month: monthName } = useI18n();
  const [open, setOpen] = useState(false);
  const start = (value || today()).slice(0, 7);
  const [month, setMonth] = useState(start);
  const text = value ? longDay(value) : (empty ?? "");
  return (
    <View>
      <Label>{label}</Label>
      <Pressable
        role="button"
        aria-expanded={open}
        aria-label={`${label}: ${text}`}
        onPress={() => {
          setMonth(start);
          setOpen(!open);
        }}
        style={{ minHeight: 50, borderWidth: 1, borderColor: open ? c.ink : c.line, backgroundColor: c.soft, borderRadius: 15, paddingHorizontal: 15, flexDirection: "row", alignItems: "center", gap: 10 }}
      >
        <Icon name="cal" size={20} color="mute" />
        <Txt size={16} color={value ? "ink" : "mute"} style={{ flex: 1 }}>
          {text}
        </Txt>
        {empty != null && !!value && <LinkBtn onPress={() => onChange("")}>{t("Bỏ ngày", "Clear")}</LinkBtn>}
      </Pressable>
      {error && <Hint error>{error}</Hint>}
      {open && (
        <View style={{ marginTop: 10, marginHorizontal: -12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 }}>
            <Txt weight="semibold" style={{ flex: 1 }}>
              {monthName(month)}
            </Txt>
            <RoundBtn icon="back" label={t("Tháng trước", "Previous month")} onPress={() => setMonth(shiftMonth(month, -1))} />
            <RoundBtn icon="next" label={t("Tháng sau", "Next month")} onPress={() => setMonth(shiftMonth(month, 1))} />
          </View>
          <MonthGrid
            month={month}
            value={value}
            onPick={(d) => {
              onChange(d);
              setOpen(false);
            }}
          />
        </View>
      )}
    </View>
  );
}

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const WIDTH = 78;

/** Dải giờ vuốt ngang, bước 30 phút; giờ lẻ đã lưu từ web (vd 07:15) vẫn giữ trong dải */
export function TimeField({ label, value, onChange, error }: { label: string; value: string; onChange: (time: string) => void; error?: string }) {
  const c = useColors();
  const times = !value || TIMES.includes(value) ? TIMES : [...TIMES, value].sort();
  const [start] = useState(() => Math.max(0, times.indexOf(value || "08:00") - 1));
  return (
    <View>
      <Label>{label}</Label>
      <FlatList
        horizontal
        data={times}
        keyExtractor={(x) => x}
        initialScrollIndex={start}
        getItemLayout={(_, index) => ({ length: WIDTH, offset: WIDTH * index, index })}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ marginHorizontal: -20 }}
        contentContainerStyle={{ paddingHorizontal: 20 }}
        renderItem={({ item }) => (
          <Pressable role="button" aria-pressed={item === value} onPress={() => onChange(item)} style={{ width: WIDTH - 8, marginRight: 8, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: item === value ? c.red : c.soft }}>
            <Txt weight="medium" numeric color={item === value ? "#ffffff" : "ink"}>
              {item}
            </Txt>
          </Pressable>
        )}
      />
      {error && <Hint error>{error}</Hint>}
    </View>
  );
}
