import { parseMoney } from "@web/booking";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { ApiError, errorText } from "./api";

/** Lưu một form: khóa nút khi đang gửi, giữ lỗi từng ô, báo kết quả. Trả true nếu xong */
export function useSave() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = async (work: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setErrors({});
    try {
      await work();
      if (done) toast(done);
      return true;
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, errors, save };
}

/** "8tr", "800k", "8000000" → số đồng; chưa gõ hoặc không hiểu thì 0 */
export const toMoney = (s: string) => parseMoney(s) || 0;
/** Số đồng → chữ trong ô nhập, có dấu chấm hàng nghìn; 0 thì để trống */
export const moneyText = (n: number) => (n ? String(n).replace(/\B(?=(\d{3})+$)/g, ".") : "");
