import { Alert, Platform } from "react-native";

/** Hỏi lại trước khi làm việc khó hoàn tác, bằng hộp thoại của máy */
export function confirm(q: { title: string; message?: string; ok: string; cancel: string; danger?: boolean }, onOk: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm([q.title, q.message].filter(Boolean).join("\n"))) onOk();
    return;
  }
  Alert.alert(q.title, q.message, [
    { text: q.cancel, style: "cancel" },
    { text: q.ok, style: q.danger ? "destructive" : "default", onPress: onOk },
  ]);
}
