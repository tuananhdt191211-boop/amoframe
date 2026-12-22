import { dayKey } from "@web/booking";

export { addDays, isDayKey, monthGrid, shiftMonth, WEEKDAYS, WEEKDAYS_EN } from "@web/booking";
/** Hôm nay theo giờ Việt Nam, dù máy đang ở múi giờ nào */
export const today = () => dayKey(new Date());
