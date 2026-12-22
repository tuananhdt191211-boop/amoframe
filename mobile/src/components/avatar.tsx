import { Image } from "expo-image";
import { Pressable } from "react-native";
import { fileSource } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useStudio } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { Txt } from "./ui";

export function Avatar({ size = 46, onPress }: { size?: number; onPress?: () => void }) {
  const c = useColors();
  const { t } = useI18n();
  const studio = useStudio();
  const box = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Pressable role="button" aria-label={t("Studio của tôi và cài đặt", "My studio and settings")} disabled={!onPress} onPress={onPress} style={{ ...box, backgroundColor: c.deep, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <Txt size={size * 0.43} weight="display" color="#ffffff">
        {studio.displayName.trim()[0]?.toUpperCase()}
      </Txt>
      {studio.avatarVersion && <Image source={fileSource(`/api/studio/profile/${studio.id}/avatar?v=${studio.avatarVersion}`)} style={[box, { position: "absolute" }]} contentFit="cover" alt="" />}
    </Pressable>
  );
}
