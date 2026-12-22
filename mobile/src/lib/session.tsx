import type { AppMe, AppProfile } from "@web/app-types";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { ApiError, BASE, request, setApiToken, setOnExpired } from "./api";
import { clearCache } from "./data";
import { disablePush } from "./push";
import { storage } from "./storage";

type Session = {
  /** undefined = đang mở app, null = chưa đăng nhập */
  me: AppMe | null | undefined;
  /** Mở app khi mất mạng: có khóa nhưng chưa đọc được hồ sơ */
  offline: string | null;
  retry: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  /** Trả false nếu người dùng đóng trình duyệt giữa chừng */
  loginWithBrowser: () => Promise<boolean>;
  logout: () => Promise<void>;
};
const Ctx = createContext<Session | null>(null);
const KEY = "session";
/** Bản web dùng cookie phiên httpOnly chung với trang Amoframe: đã đăng nhập web là vào thẳng app, không có khóa nào nằm trong JavaScript */
const WEB = Platform.OS === "web";

const base64url = (s: string) => s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<AppMe | null>();
  const [offline, setOffline] = useState<string | null>(null);

  const accept = useCallback(async (next: AppMe) => {
    if (!WEB && next.token) {
      setApiToken(next.token);
      await storage.set(KEY, next.token);
    }
    setOffline(null);
    setMe(next);
  }, []);

  const logout = useCallback(async () => {
    await disablePush().catch(() => {});
    if (WEB) await request("POST", "/api/app/logout").catch(() => {});
    setApiToken(null);
    clearCache();
    await storage.set(KEY, null);
    setMe(null);
  }, []);

  const retry = useCallback(async () => {
    if (!WEB) {
      const token = await storage.get(KEY);
      if (!token) return setMe(null);
      setApiToken(token);
    }
    try {
      await accept(await request<AppMe>("GET", "/api/app/me"));
    } catch (e) {
      // Mất mạng thì giữ khóa, không bắt đăng nhập lại
      if (e instanceof ApiError && e.status === 401) await logout();
      else setOffline(e instanceof Error ? e.message : String(e));
    }
  }, [accept, logout]);

  useEffect(() => {
    setOnExpired(() => void logout());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- retry chỉ đặt state sau khi đọc xong kho khóa
    void retry();
  }, [retry, logout]);

  const login = async (email: string, password: string) => accept(await request<AppMe>("POST", "/api/app/login", { email, password, ...(WEB && { web: true }) }));

  // Giao thức ở src/lib/app-login.ts trên web: verifier chỉ nằm trong app, mã bị bắt được cũng không dùng được
  const loginWithBrowser = async () => {
    if (WEB) {
      window.location.assign("/login?next=/studio-app");
      return true;
    }
    const verifier = Array.from(await Crypto.getRandomBytesAsync(32), (b) => b.toString(16).padStart(2, "0")).join("");
    const challenge = base64url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
    const back = Linking.createURL("auth").replace(/^amoframestudio:\/{2,3}auth$/, "amoframestudio://auth");
    const res = await WebBrowser.openAuthSessionAsync(`${BASE}/dashboard/app-login?challenge=${challenge}&redirect=${encodeURIComponent(back)}`, back);
    if (res.type !== "success") return false;
    const code = Linking.parse(res.url).queryParams?.code;
    await accept(await request<AppMe>("POST", "/api/app/login", { code, verifier }));
    return true;
  };

  return <Ctx.Provider value={{ me, offline, retry, login, loginWithBrowser, logout }}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSession phải nằm trong SessionProvider");
  return c;
}

/** Studio đang mở; chỉ dùng trong các màn sau cổng đăng nhập (app/_layout.tsx) */
export function useStudio(): AppProfile {
  const studio = useSession().me?.studio;
  if (!studio) throw new Error("Màn này cần hồ sơ Studio");
  return studio;
}
