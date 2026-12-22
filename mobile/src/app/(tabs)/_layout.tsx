import { router } from "expo-router";
import { Tabs, type BottomTabBarProps } from "expo-router/js-tabs";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/icon";
import { Txt } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";
import { UploadDock } from "@/lib/upload";

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="albums" />
      <Tabs.Screen name="clients" />
    </Tabs>
  );
}

function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useColors();
  const { t } = useI18n();
  const { bottom } = useSafeAreaInsets();
  const meta: Record<string, [IconName, string]> = {
    index: ["home", t("Hôm nay", "Today")],
    calendar: ["cal", t("Lịch", "Calendar")],
    albums: ["album", "Album"],
    clients: ["users", t("Khách", "Clients")],
  };
  const tab = (i: number) => {
    const route = state.routes[i];
    const [icon, label] = meta[route.name];
    const on = state.index === i;
    return (
      <Pressable
        key={route.key}
        role="tab"
        aria-selected={on}
        style={{ flex: 1, minHeight: 50, alignItems: "center", justifyContent: "center", gap: 2 }}
        onPress={() => {
          const e = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!on && !e.defaultPrevented) navigateToTab(route.key);
        }}
      >
        <Icon name={icon} color={on ? "redText" : "mute"} />
        <Txt size={12.5} weight={on ? "semibold" : "regular"} color={on ? "redText" : "mute"} lines={1}>
          {label}
        </Txt>
      </Pressable>
    );
  };
  return (
    <View style={{ backgroundColor: c.bg }}>
      <UploadDock />
      <View role="tablist" style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: c.line, paddingHorizontal: 8, paddingTop: 6, paddingBottom: Math.max(10, bottom) }}>
        {tab(0)}
        {tab(1)}
        <Pressable role="button" aria-label={t("Thêm mới", "Create")} onPress={() => router.push("/create")} style={({ pressed }) => ({ width: 54, height: 46, borderRadius: 18, marginHorizontal: 6, backgroundColor: c.red, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
          <Icon name="plus" color="#ffffff" />
        </Pressable>
        {tab(2)}
        {tab(3)}
      </View>
    </View>
  );
}
