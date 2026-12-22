import type { AppFinance } from "@web/app-types";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { Bar, LinkBtn, Money, Mute, Row, RoundBtn, Screen, Section, Tag, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { useDebtLink } from "@/lib/debt-link";
import { useData } from "@/lib/data";
import { shiftMonth, today } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";

export default function Finance() {
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7));
  const { data, error, refreshing, refresh, load } = useData<AppFinance>(`finance?month=${month}`);
  const { t, lang, vnd, short, dm, month: monthName } = useI18n();
  const { run } = useActions();
  const cur = data?.months.at(-1);
  const debtLink = useDebtLink();
  const owed = data?.debts.reduce((s, d) => s + d.amount, 0) ?? 0;
  const remove = (id: string) =>
    confirm({ title: t("Xóa khoản này?", "Delete this entry?"), ok: t("Xóa", "Delete"), cancel: t("Giữ lại", "Keep"), danger: true }, async () => {
      await run(() => request("DELETE", `/api/app/finance?id=${encodeURIComponent(id)}`), t("Đã xóa", "Deleted"));
      await load();
    });
  return (
    <Screen
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <Bar title={t("Thu chi", "Money")}>
          <RoundBtn icon="plus" label={t("Ghi khoản mới", "Add an entry")} onPress={() => router.push("/money/new")} />
        </Bar>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingBottom: 6 }}>
        <Txt weight="semibold" style={{ flex: 1 }}>
          {monthName(month)}
        </Txt>
        <RoundBtn icon="back" label={t("Tháng trước", "Previous month")} onPress={() => setMonth(shiftMonth(month, -1))} />
        <RoundBtn icon="next" label={t("Tháng sau", "Next month")} disabled={month >= now.slice(0, 7)} onPress={() => setMonth(shiftMonth(month, 1))} />
      </View>
      {!data || !cur ? (
        <Waiting error={error} onRetry={load} />
      ) : (
        <>
          <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
            <Mute size={14}>{t("Còn lại sau chi", "Net after costs")}</Mute>
            <Txt size={36} weight="semibold" numeric>
              {vnd(cur.in - cur.out)}
            </Txt>
            <Mute size={14} numeric>
              {t(`Thu ${vnd(cur.in)}, chi ${vnd(cur.out)}`, `In ${vnd(cur.in)}, out ${vnd(cur.out)}`)}
            </Mute>
          </View>
          <Bars months={data.months} />
          {data.debts.length > 0 && (
            <Section title={t("Khách còn nợ", "Owed to you")} right={<Money>{short(owed)}</Money>}>
              {data.debts.map((d, i) => (
                <Row key={d.id} first={!i} title={d.clientName} sub={<Mute>{d.label}{d.due && (d.due < now ? <Tag tone="redText">{t(`  Quá hạn từ ${dm(d.due)}`, `  Overdue since ${dm(d.due)}`)}</Tag> : t(`, hạn ${dm(d.due)}`, `, due ${dm(d.due)}`))}</Mute>} right={<Money>{short(d.amount)}</Money>} {...debtLink(d)} />
              ))}
            </Section>
          )}
          <Section title={t("Các khoản trong tháng", "This month's entries")}>
            {!data.entries.length && <Txt color="mute">{t("Tháng này chưa có khoản nào.", "Nothing recorded this month.")}</Txt>}
            {data.entries.map((e, i) => (
              <Row
                key={e.id}
                first={!i}
                title={e.label || e.category?.[lang] || ""}
                sub={[dm(e.day), e.label ? e.category?.[lang] : null, e.clientName].filter(Boolean).join(", ")}
                right={
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
                    <Money color={e.kind === "in" ? "ok" : "ink"}>{(e.kind === "in" ? "+" : "−") + vnd(e.amount)}</Money>
                    {e.canDelete && <LinkBtn onPress={() => remove(e.id)}>{t("Xóa", "Delete")}</LinkBtn>}
                  </View>
                }
              />
            ))}
          </Section>
        </>
      )}
    </Screen>
  );
}

/** Cột thu / chi 6 tháng, tháng đang xem ở cuối */
function Bars({ months }: { months: AppFinance["months"] }) {
  const c = useColors();
  const { t, short, monthShort } = useI18n();
  const max = Math.max(1, ...months.flatMap((m) => [m.in, m.out]));
  const h = (n: number) => (n > 0 ? Math.max(3, (n / max) * 140) : 0);
  const key = (color: string, label: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
      <View style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: color }} />
      <Mute>{label}</Mute>
    </View>
  );
  return (
    <>
      <View role="img" aria-label={months.map((m) => `${monthShort(m.month)}: ${t("thu", "in")} ${short(m.in)}, ${t("chi", "out")} ${short(m.out)}`).join("; ")} style={{ flexDirection: "row", paddingHorizontal: 20, gap: 8 }}>
        {months.map((m, i) => (
          <View key={m.month} style={{ flex: 1, alignItems: "center" }}>
            <Txt size={11.5} color={i === months.length - 1 ? "ink" : "mute"} numeric lines={1}>
              {m.in ? short(m.in) : ""}
            </Txt>
            <View style={{ height: 142, flexDirection: "row", alignItems: "flex-end", gap: 3, borderBottomWidth: 1, borderColor: c.line, alignSelf: "stretch", justifyContent: "center" }}>
              <View style={{ width: 15, height: h(m.in), borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: c.red }} />
              <View style={{ width: 15, height: h(m.out), borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: c.pale }} />
            </View>
            <Txt size={13} weight={i === months.length - 1 ? "semibold" : "regular"} color={i === months.length - 1 ? "ink" : "mute"} style={{ marginTop: 6 }}>
              {monthShort(m.month)}
            </Txt>
          </View>
        ))}
      </View>
      <View aria-hidden style={{ flexDirection: "row", gap: 18, paddingHorizontal: 20, paddingTop: 10 }}>
        {key(c.red, t("Thu", "In"))}
        {key(c.pale, t("Chi", "Out"))}
      </View>
    </>
  );
}
