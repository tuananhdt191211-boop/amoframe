import { Redirect } from "expo-router";
import { useSession } from "@/lib/session";

/**
 * Hai việc: đích của amoframestudio://auth?code=… (mã do loginWithBrowser đọc, màn này chỉ để không ra trang trống),
 * và nơi router đưa tới khi màn đang mở bị khóa (vd vừa đăng xuất). Chỉ thẳng màn đúng, không về "/" để khỏi lặp vòng.
 */
export default function Auth() {
  const { me } = useSession();
  return <Redirect href={!me ? "/login" : me.studio && me.studio.role !== "CLIENT" ? "/" : "/no-studio"} />;
}
