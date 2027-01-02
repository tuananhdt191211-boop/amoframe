import { Icon } from "@/components/MenuIcon";
import { dayKey, timeOf } from "@/lib/booking";
import { findPlace, sunTimes } from "@/lib/sun";

/**
 * Giờ vàng của ngày chụp, theo địa điểm của lịch (không nhận ra thì theo khu vực của Studio).
 * Chỉ hiện buổi có liên quan: sáng khi lịch bắt đầu trước 8h, chiều khi lịch kéo qua 15h30; tiệc trưa thì không hiện.
 */
export function SunLine({ b, fallback, lang, className = "" }: { b: { startAt: Date; endAt: Date; allDay: boolean; location: string | null }; fallback?: string | null; lang: "vi" | "en"; className?: string }) {
  const place = findPlace(b.location, fallback);
  if (!place) return null;
  const day = dayKey(b.startAt);
  const s = sunTimes(day, place);
  const long = dayKey(b.endAt) !== day;
  const morning = b.allDay || timeOf(b.startAt) < "08:00";
  const evening = b.allDay || long || (timeOf(b.endAt) > "15:30" && b.startAt < s.sunset);
  if (!morning && !evening) return null;
  const t = (vi: string, en: string) => (lang === "en" ? en : vi);
  return (
    <p className={className}>
      <Icon name="sun" /> {t("Giờ vàng", "Golden hour")} {place.name}:{" "}
      {[morning && `${timeOf(s.sunrise)} - ${timeOf(s.morningEnd)}`, evening && `${timeOf(s.eveningStart)} - ${timeOf(s.sunset)}`].filter(Boolean).join(t(" và ", " and "))}
      {evening && t(`, còn sáng tới ${timeOf(s.blueEnd)}`, `, light until ${timeOf(s.blueEnd)}`)}
    </p>
  );
}
