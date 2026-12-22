import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/** Kho khóa bảo mật của máy (Keychain / Keystore); bản web dùng localStorage và không cất khóa phiên ở đây (session.tsx) */
export const storage = {
  async get(key: string): Promise<string | null> {
    try {
      return Platform.OS === "web" ? localStorage.getItem(key) : await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key: string, value: string | null): Promise<void> {
    try {
      if (Platform.OS === "web") {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } else if (value === null) await SecureStore.deleteItemAsync(key);
      else await SecureStore.setItemAsync(key, value);
    } catch (e) {
      console.warn("Không ghi được vào bộ nhớ máy", e);
    }
  },
};
