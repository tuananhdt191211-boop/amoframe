import type { AppPhoto } from "@web/app-types";
import { FlatList, Platform, Pressable, ScrollView, useWindowDimensions } from "react-native";
import { Photo } from "@/components/ui";

export type PhotoPagerProps = { photos: AppPhoto[]; start: number; onIndex: (i: number) => void; onClose: () => void; onTap: () => void };

/** Vuốt ngang qua các ảnh trên iOS / Android. Bản web dùng photo-pager.web.tsx */
export function PhotoPager({ photos, start, onIndex, onTap }: PhotoPagerProps) {
  const { width } = useWindowDimensions();
  return (
    <FlatList
      horizontal
      pagingEnabled
      data={photos}
      keyExtractor={(x) => x.id}
      initialScrollIndex={start}
      getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      showsHorizontalScrollIndicator={false}
      windowSize={3}
      onScroll={(e) => onIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
      scrollEventThrottle={64}
      renderItem={({ item }) => (
        <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent scrollEnabled={Platform.OS === "ios"} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{ width }} contentContainerStyle={{ width, height: "100%" }}>
          <Pressable onPress={onTap} accessible={false} style={{ width: "100%", height: "100%" }}>
            <Photo id={item.id} variant="preview" contentFit="contain" label={item.fileName ?? undefined} style={{ width: "100%", height: "100%", opacity: item.hidden ? 0.45 : 1 }} />
          </Pressable>
        </ScrollView>
      )}
    />
  );
}
