import type { AppAlbumDetail } from "@web/app-types";
import { pickTagLabel } from "@web/proofing";
import { useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { FlatList, Platform, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { confirm } from "@/components/confirm";
import { Btn, goBack, Photo, RoundBtn, Txt } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";

/** Xem ảnh toàn màn hình: vuốt ngang qua các ảnh, chụm hai ngón để phóng to (iOS) */
export default function Viewer() {
  const { id, photo } = useLocalSearchParams<{ id: string; photo: string }>();
  const path = `albums/${id}`;
  const { data: a } = useData<AppAlbumDetail>(path);
  const { t, lang } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { run } = useActions();
  const [at, setAt] = useState<number | null>(null);
  if (!a?.photos.length) return <View style={{ flex: 1, backgroundColor: "#0b0708" }} />;

  const start = Math.max(0, a.photos.findIndex((p) => p.id === photo));
  const index = Math.min(at ?? start, a.photos.length - 1);
  const p = a.photos[index];
  const picks = a.guests.flatMap((g) => g.picks.filter((x) => x.photoId === p.id).map((x) => ({ who: g.name ?? t("Khách", "Client"), text: [...x.tags.map((k) => pickTagLabel(k, lang)), x.note].filter(Boolean).join(", ") })));
  const toggle = () => run(async () => setCached(path, await request<AppAlbumDetail>("PATCH", `/api/app/${path}`, p.hidden ? { show: [p.id] } : { hide: [p.id] })), p.hidden ? t("Khách xem được ảnh này", "The client can see this photo") : t("Đã ẩn khỏi khách", "Hidden from the client"));
  const remove = () =>
    confirm({ title: t("Xóa hẳn ảnh này?", "Delete this photo?"), message: t("Ảnh mất khỏi album và không lấy lại được. Muốn khách không thấy thì chỉ cần ẩn.", "It is removed from the album for good. To keep it from the client, hide it instead."), ok: t("Xóa ảnh", "Delete"), cancel: t("Giữ lại", "Keep it"), danger: true }, () =>
      void run(async () => {
        const next = await request<AppAlbumDetail>("PATCH", `/api/app/${path}`, { remove: p.id });
        setCached(path, next);
        if (!next.photos.length) goBack();
      }, t("Đã xóa ảnh", "Photo deleted")),
    );

  return (
    <View style={{ flex: 1, backgroundColor: "#0b0708" }}>
      <StatusBar style="light" />
      <FlatList
        horizontal
        pagingEnabled
        data={a.photos}
        keyExtractor={(x) => x.id}
        initialScrollIndex={start}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        showsHorizontalScrollIndicator={false}
        windowSize={3}
        onScroll={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
        scrollEventThrottle={64}
        renderItem={({ item }) => (
          <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent scrollEnabled={Platform.OS === "ios"} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{ width }} contentContainerStyle={{ width, height: "100%", minHeight: Platform.OS === "web" ? height : undefined }}>
            <Photo id={item.id} variant="preview" contentFit="contain" label={item.fileName ?? undefined} style={{ width: "100%", height: "100%", opacity: item.hidden ? 0.45 : 1 }} />
          </ScrollView>
        )}
      />
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: insets.top + 8, paddingHorizontal: 14, paddingBottom: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: "#0b070899" }}>
        <Txt size={14} color="#ffffff" numeric lines={1} style={{ flex: 1 }}>
          {index + 1}/{a.photos.length}
          {p.fileName ? `  ${p.fileName}` : ""}
        </Txt>
        <RoundBtn solid icon="x" label={t("Đóng", "Close")} onPress={goBack} />
      </View>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 18, paddingBottom: Math.max(20, insets.bottom), gap: 10, backgroundColor: "#0b0708cc" }}>
        {picks.map((x, i) => (
          <Txt key={i} size={14} color="#ffffff">
            {t(`${x.who} đã chọn`, `Picked by ${x.who}`)}
            {x.text ? `: ${x.text}` : ""}
          </Txt>
        ))}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Btn icon="eye" onPress={() => void toggle()} style={{ flex: 1 }}>
            {p.hidden ? t("Hiện lại cho khách", "Show to the client") : t("Ẩn khỏi khách", "Hide from the client")}
          </Btn>
          <Btn onPress={remove}>{t("Xóa", "Delete")}</Btn>
        </View>
      </View>
    </View>
  );
}
