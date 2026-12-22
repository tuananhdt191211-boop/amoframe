import type { AppClient } from "@web/app-types";
import { router } from "expo-router";
import { useDeferredValue, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BigTitle, Field, Mute, RoundBtn, Row, Tag, Thumb, Txt, Waiting } from "@/components/ui";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { matches } from "@/lib/search";
import { useColors } from "@/lib/theme";

export default function Clients() {
  const c = useColors();
  const { t, dm, short, num } = useI18n();
  const { top } = useSafeAreaInsets();
  const { data, error, refreshing, refresh, load } = useData<AppClient[]>("clients");
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  const list = data?.filter((x) => matches(query, x.name, x.phone)) ?? [];
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg, paddingTop: top }}
      contentContainerStyle={{ paddingBottom: 24 + top }}
      data={list}
      keyExtractor={(x) => x.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.redText} colors={[c.red]} />}
      ListHeaderComponent={
        <>
          <BigTitle title={t("Khách hàng", "Clients")} sub={data?.length ? t(`${num(data.length)} khách`, `${num(data.length)} ${data.length === 1 ? "client" : "clients"}`) : undefined}>
            <RoundBtn icon="plus" label={t("Thêm khách", "Add client")} onPress={() => router.push("/client/edit")} />
          </BigTitle>
          {!!data?.length && (
            <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
              <Field placeholder={t("Tìm tên hoặc số điện thoại", "Search name or phone")} value={q} onChangeText={setQ} autoCorrect={false} />
            </View>
          )}
        </>
      }
      renderItem={({ item: x, index }) => (
        <View style={{ paddingHorizontal: 20 }}>
          <Row
            first={!index}
            left={<Thumb id={x.coverId} icon="users" />}
            title={x.name}
            sub={x.nextDay ? <Mute>{t(`Buổi tới ${dm(x.nextDay)}`, `Next on ${dm(x.nextDay)}`)}</Mute> : x.phone ? <Mute numeric>{x.phone}</Mute> : undefined}
            right={x.owed > 0 ? <Tag tone="warn">{t(`Còn ${short(x.owed)}`, `Owes ${short(x.owed)}`)}</Tag> : undefined}
            href={`/client/${x.id}`}
          />
        </View>
      )}
      ListEmptyComponent={
        !data ? (
          <Waiting error={error} onRetry={load} />
        ) : (
          <Txt color="mute" style={{ paddingHorizontal: 20 }}>
            {data.length ? t("Không tìm thấy khách nào.", "No clients found.") : t("Khách tự xuất hiện ở đây khi bạn thêm lịch hoặc hợp đồng có số điện thoại.", "Clients appear here once you add a booking or contract with their phone number.")}
          </Txt>
        )
      }
    />
  );
}
