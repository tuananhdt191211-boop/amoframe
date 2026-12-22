import type { AppContractDetail } from "@web/app-types";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { useContractStatus } from "@/components/contract";
import { Bar, Btn, LinkBtn, Money, Mute, RoundBtn, Row, Screen, Section, Tag, Txt, Waiting, goBack } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { today } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";

export default function Contract() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: k, error, refreshing, refresh, load } = useData<AppContractDetail>(`contracts/${id}`);
  const c = useColors();
  const { t, vnd, dm } = useI18n();
  const statusOf = useContractStatus();
  const { share, web, run } = useActions();
  const [busy, setBusy] = useState<string | null>(null);
  if (!k) {
    return (
      <Screen header={<Bar title={t("Hợp đồng", "Contract")} />}>
        <Waiting error={error} onRetry={load} />
      </Screen>
    );
  }
  const status = statusOf(k);
  const now = today();
  const owed = k.payments.filter((p) => !p.paidDay);
  const waiting = k.status === "DRAFT" || k.status === "SENT";

  const setPaid = async (paymentId: string, paid: boolean) => {
    setBusy(paymentId);
    await run(() => request("PATCH", `/api/app/payments/${paymentId}`, { paid }), paid ? t("Đã ghi nhận tiền", "Payment recorded") : t("Đã đổi lại chưa nhận", "Marked as not received"));
    await load();
    setBusy(null);
  };
  /** Đưa hợp đồng cho khách thì nháp thành chờ ký, như bấm "Đã gửi" trên web */
  const send = async (then: () => unknown) => {
    if (k.status === "DRAFT") await run(() => request("PATCH", `/api/app/contracts/${k.id}`, { sent: true }));
    await then();
    await load();
  };
  const patch = (body: object, done: string) => run(async () => setCached(`contracts/${k.id}`, await request<AppContractDetail>("PATCH", `/api/app/contracts/${k.id}`, body)), done);
  const cancel = () => confirm({ title: t("Hủy hợp đồng này?", "Cancel this contract?"), message: t("Khách mở link sẽ thấy hợp đồng đã hủy. Bạn mở lại được.", "The client will see it as cancelled. You can reopen it."), ok: t("Hủy hợp đồng", "Cancel contract"), cancel: t("Giữ lại", "Keep it"), danger: true }, () => void patch({ cancelled: true }, t("Đã hủy hợp đồng", "Contract cancelled")));
  const remove = () => confirm({ title: t("Xóa hẳn hợp đồng này?", "Delete this contract?"), message: t("Chữ ký và lịch thanh toán cũng mất, không lấy lại được.", "The signature and payment schedule are deleted too. This cannot be undone."), ok: t("Xóa", "Delete"), cancel: t("Giữ lại", "Keep it"), danger: true }, () => void run(() => request("DELETE", `/api/app/contracts/${k.id}`), t("Đã xóa hợp đồng", "Contract deleted")).then((ok) => ok && goBack()));
  const facts: [string, string | null][] = [
    [t("Khách", "Client"), k.clientName],
    [t("Điện thoại", "Phone"), k.clientPhone],
    [t("Ngày làm việc", "Work date"), k.workDate],
    [t("Địa điểm", "Location"), k.location],
  ];
  return (
    <Screen refreshing={refreshing} onRefresh={refresh} header={
        <Bar title={t(`Hợp đồng ${k.number}`, `Contract ${k.number}`)}>
          {k.status !== "CANCELLED" && <RoundBtn icon="note" label={t("Sửa hợp đồng", "Edit contract")} onPress={() => router.push(`/contract/edit?id=${k.id}`)} />}
        </Bar>
      }>
      <View style={{ marginHorizontal: 16, borderWidth: 1, borderColor: c.line, borderRadius: 22, padding: 18, gap: 4 }}>
        <Txt size={19} weight="semibold" heading>
          {k.title}
        </Txt>
        <Tag tone={status.tone}>{k.signedDay ? t(`Khách đã ký ${dm(k.signedDay)}`, `Signed on ${dm(k.signedDay)}`) : status.text}</Tag>
        <View style={{ gap: 6, marginTop: 12 }}>
          {facts.map(([label, v]) => v && <Line key={label} label={label} value={v} />)}
        </View>
        <View style={{ gap: 6, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: c.line }}>
          {k.items.map((x, i) => (
            <Line key={i} label={x.qty > 1 ? `${x.name} × ${x.qty}` : x.name} value={vnd(x.qty * x.priceVnd)} />
          ))}
          {k.discountVnd > 0 && <Line label={t("Giảm giá", "Discount")} value={vnd(-k.discountVnd)} />}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 6 }}>
            <Txt weight="semibold">{t("Tổng tiền", "Total")}</Txt>
            <Txt size={22} weight="semibold" numeric>
              {vnd(k.totalVnd)}
            </Txt>
          </View>
        </View>
        {k.signature && (
          <View style={{ marginTop: 12 }}>
            <Image source={{ uri: k.signature }} style={{ height: 90, borderRadius: 12, backgroundColor: "#ffffff" }} contentFit="contain" alt={t("Chữ ký của khách", "Client signature")} />
            <Mute style={{ textAlign: "center", marginTop: 4 }}>{k.signedName}</Mute>
          </View>
        )}
      </View>

      <Section title={t("Các đợt thanh toán", "Payment schedule")}>
        {!k.payments.length && <Txt color="mute">{t("Hợp đồng này chưa chia đợt thanh toán.", "No payment schedule on this contract.")}</Txt>}
        {k.payments.map((p, i) => (
          <Row
            key={p.id}
            first={!i}
            title={p.label}
            sub={p.paidDay ? <Tag tone="ok">{t(`Đã nhận ${dm(p.paidDay)}`, `Received ${dm(p.paidDay)}`)}</Tag> : p.due ? p.due < now ? <Tag tone="redText">{t(`Quá hạn từ ${dm(p.due)}`, `Overdue since ${dm(p.due)}`)}</Tag> : <Mute>{t(`Hạn ${dm(p.due)}`, `Due ${dm(p.due)}`)}</Mute> : undefined}
            right={
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <Money>{vnd(p.amountVnd)}</Money>
                {k.status !== "CANCELLED" && busy !== p.id && (
                  <LinkBtn
                    onPress={() =>
                      p.paidDay
                        ? confirm({ title: t("Đổi lại thành chưa nhận?", "Mark as not received?"), ok: t("Đổi lại", "Change"), cancel: t("Thôi", "Cancel") }, () => void setPaid(p.id, false))
                        : confirm({ title: t(`Đã nhận ${vnd(p.amountVnd)}?`, `Received ${vnd(p.amountVnd)}?`), message: t("Khoản này sẽ vào Thu chi của hôm nay.", "It will be added to today's income."), ok: t("Đã nhận", "Received"), cancel: t("Chưa", "Not yet") }, () => void setPaid(p.id, true))
                    }
                  >
                    {p.paidDay ? t("Đổi lại", "Undo") : t("Đánh dấu đã nhận", "Mark received")}
                  </LinkBtn>
                )}
              </View>
            }
          />
        ))}
      </Section>

      <Section style={{ gap: 10 }}>
        {waiting && (
          <Btn primary onPress={() => void send(() => web(k.link))}>
            {t("Đưa máy cho khách ký", "Hand over to sign")}
          </Btn>
        )}
        {waiting && (
          <Btn icon="share" onPress={() => void send(() => share(t(`Gửi bạn hợp đồng ${k.title}. Bạn xem và ký online ở đây nhé:\n${k.link}`, `Here is the contract for ${k.title}. You can read and sign it online:\n${k.link}`)))}>
            {t("Gửi link ký từ xa", "Send a link to sign remotely")}
          </Btn>
        )}
        {k.status === "SIGNED" && owed.length > 0 && (
          <Btn primary icon="share" onPress={() => void share(t(`Nhắc bạn khoản ${owed[0].label}: ${vnd(owed[0].amountVnd)}${owed[0].due ? `, hạn ${dm(owed[0].due)}` : ""}. Mã chuyển khoản có trong link hợp đồng:\n${k.link}`, `A reminder for ${owed[0].label}: ${vnd(owed[0].amountVnd)}${owed[0].due ? `, due ${dm(owed[0].due)}` : ""}. The payment QR is in the contract link:\n${k.link}`))}>
            {t("Nhắc khách thanh toán", "Remind about payment")}
          </Btn>
        )}
        {!waiting && <Btn icon="eye" onPress={() => void web(k.link)}>{t("Xem bản đầy đủ", "Read the full contract")}</Btn>}
        {k.clientId && (
          <Btn icon="users" onPress={() => router.push(`/client/${k.clientId}`)}>
            {t("Hồ sơ khách", "Client profile")}
          </Btn>
        )}
        {k.status === "CANCELLED" ? (
          <>
            <Btn onPress={() => void patch({ cancelled: false }, t("Đã mở lại, chờ khách ký", "Reopened, awaiting signature"))}>{t("Mở lại hợp đồng", "Reopen contract")}</Btn>
            <Btn onPress={remove}>{t("Xóa hợp đồng", "Delete contract")}</Btn>
          </>
        ) : (
          <Btn onPress={cancel}>{t("Hủy hợp đồng", "Cancel contract")}</Btn>
        )}
      </Section>
    </Screen>
  );
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 14 }}>
    <Txt size={14.5} color="mute" style={{ flexShrink: 1 }}>
      {label}
    </Txt>
    <Txt size={14.5} weight="medium" numeric style={{ textAlign: "right", flexShrink: 1 }}>
      {value}
    </Txt>
  </View>
);
