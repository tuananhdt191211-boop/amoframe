import type { AppAlbum } from "@web/app-types";
import { router } from "expo-router";
import { useDeferredValue, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BigTitle, Chip, Empty, Field, Mute, Photo, RoundBtn, Tag, Txt, Waiting } from "@/components/ui";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { matches } from "@/lib/search";
import { useColors } from "@/lib/theme";

type Filter = "all" | "picks" | "public";

export default function Albums() {
  const c = useColors();
  const { t } = useI18n();
  const { top } = useSafeAreaInsets();
  const { data, error, refreshing, refresh, load } = useData<AppAlbum[]>("albums");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  const list = data?.filter((a) => (filter === "picks" ? a.submitted > 0 : filter === "public" ? a.visibility === "PUBLIC" : true) && matches(query, a.title)) ?? [];
  const filters: [Filter, string][] = [
    ["all", t("Tất cả", "All")],
    ["picks", t("Khách đã chọn", "Picks in")],
    ["public", t("Công khai", "Public")],
  ];
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg, paddingTop: top }}
      contentContainerStyle={{ paddingBottom: 24 + top }}
      data={list}
      keyExtractor={(a) => a.id}
      renderItem={({ item }) => <AlbumCard a={item} />}
      initialNumToRender={4}
      windowSize={7}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.redText} colors={[c.red]} />}
      ListHeaderComponent={
        <>
          <BigTitle title="Album">
            <RoundBtn icon="plus" label={t("Album mới", "New album")} onPress={() => router.push("/album/new")} />
          </BigTitle>
          {!!data?.length && (
            <View style={{ paddingHorizontal: 20, gap: 12, marginBottom: 18 }}>
              {data.length > 6 && <Field placeholder={t("Tìm album", "Find an album")} value={q} onChangeText={setQ} />}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {filters.map(([k, label]) => (
                  <Chip key={k} on={filter === k} onPress={() => setFilter(k)}>
                    {label}
                  </Chip>
                ))}
              </View>
            </View>
          )}
        </>
      }
      ListEmptyComponent={
        !data ? (
          <Waiting error={error} onRetry={load} />
        ) : (
          <View style={{ paddingHorizontal: 20 }}>
            {data.length ? (
              <Empty>{t("Không có album nào khớp.", "No albums match.")}</Empty>
            ) : (
              <Empty action={t("Tạo album đầu tiên", "Create your first album")} onPress={() => router.push("/album/new")}>
                {t("Tạo album, tải ảnh lên rồi gửi link để khách xem và chọn ảnh.", "Create an album, upload photos and send the link so clients can view and pick.")}
              </Empty>
            )}
          </View>
        )
      }
    />
  );
}

function AlbumCard({ a }: { a: AppAlbum }) {
  const c = useColors();
  const { t, dm, num } = useI18n();
  const [main, ...side] = a.coverIds;
  const lock = { PUBLIC: t("Công khai", "Public"), PASSCODE: t("Có PIN", "PIN"), PRIVATE: t("Riêng tư", "Private") }[a.visibility];
  return (
    <Pressable role="button" aria-label={a.title} onPress={() => router.push(`/album/${a.id}`)} style={({ pressed }) => ({ marginHorizontal: 12, marginBottom: 22, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ flexDirection: "row", gap: 4, height: main ? 268 : 130, borderRadius: 28, overflow: "hidden", backgroundColor: c.bg }}>
        <Photo id={main} variant="preview" style={{ flex: 2, height: "100%" }} />
        {side.length > 0 && (
          <View style={{ flex: 1, gap: 4 }}>
            {side.map((id) => (
              <Photo key={id} id={id} style={{ flex: 1 }} />
            ))}
          </View>
        )}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingTop: 11, paddingHorizontal: 8 }}>
        <View style={{ flex: 1 }}>
          <Txt size={23} weight="display" heading lines={2}>
            {a.title}
          </Txt>
          <Mute size={14}>
            {num(a.count)} {t("ảnh", "photos")}, {dm(a.day)}
          </Mute>
        </View>
        <View style={{ paddingTop: 5 }}>{a.submitted > 0 ? <Tag tone="redText">{t("Khách đã chọn", "Picks in")}</Tag> : <Tag>{lock}</Tag>}</View>
      </View>
    </Pressable>
  );
}
