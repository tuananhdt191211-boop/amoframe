import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { Linking, Platform, Share } from "react-native";
import { useToast } from "@/components/toast";
import { errorText } from "./api";
import { useI18n } from "./i18n";

/** Các việc giao cho máy: gọi, Zalo, bản đồ, chia sẻ, chép, mở web */
export function useActions() {
  const toast = useToast();
  const { t } = useI18n();
  const open = (url: string) => Linking.openURL(url).catch(() => toast(t("Máy không mở được liên kết này.", "This phone cannot open that link.")));
  const copy = async (text: string) => {
    await Clipboard.setStringAsync(text);
    toast(t("Đã chép", "Copied"));
  };
  return {
    copy,
    call: (phone: string) => open(`tel:${phone.replace(/[^\d+]/g, "")}`),
    zalo: (phone: string) => open(`https://zalo.me/${phone.replace(/\D/g, "").replace(/^84/, "0")}`),
    map: (place: string) => open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`),
    web: (url: string) => WebBrowser.openBrowserAsync(url).catch(() => open(url)),
    /** Bảng chia sẻ của máy; trình duyệt không có thì chép vào bộ nhớ tạm */
    share: async (message: string) => {
      if (Platform.OS === "web") {
        if (!navigator.share) return copy(message);
        // Đóng bảng chia sẻ giữa chừng cũng báo lỗi (AbortError): không coi là hỏng
        return navigator.share({ text: message }).catch((e: Error) => (e.name === "AbortError" ? undefined : copy(message)));
      }
      await Share.share({ message }).catch(() => copy(message));
    },
    /** Chạy một việc gọi máy chủ, lỗi thì báo; trả true nếu xong */
    run: async (work: () => Promise<unknown>, done?: string) => {
      try {
        await work();
        if (done) toast(done);
        return true;
      } catch (e) {
        toast(errorText(e));
        return false;
      }
    },
  };
}
