import type { AppContractForm } from "@web/app-types";
import { CONTRACT_LIMITS, PAYMENT_PRESETS, splitPayments, subtotalOf } from "@web/contracts";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { DayField } from "@/components/pickers";
import { useToast } from "@/components/toast";
import { Bar, Btn, Chip, Field, goBack, Hint, LinkBtn, Money, Mute, Row, Screen, Section, Tag, Txt, Waiting } from "@/components/ui";
import { request } from "@/lib/api";
import { useData } from "@/lib/data";
import { moneyText, toMoney, useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";

type Form = Extract<AppContractForm, { existingId?: undefined }>;
type Item = { key: number; name: string; details: string; qty: string; price: string };
type Pay = { key: number; id?: string; label: string; amount: string; dueDate: string; paid?: boolean };

let seq = 0;
const nextKey = () => ++seq;

export default function EditContract() {
  const { id, booking, client } = useLocalSearchParams<{ id?: string; booking?: string; client?: string }>();
  const query = id ? `?id=${id}` : booking ? `?booking=${booking}` : client ? `?client=${client}` : "";
  const { data, error, load } = useData<AppContractForm>(`contract-form${query}`);
  const { t } = useI18n();
  if (!data) {
    return (
      <Screen modal header={<Bar close title={id ? t("Sửa hợp đồng", "Edit contract") : t("Hợp đồng mới", "New contract")} />}>
        <Waiting error={error} onRetry={load} />
      </Screen>
    );
  }
  if (data.existingId !== undefined) return <Redirect href={`/contract/${data.existingId}`} />;
  return <ContractForm data={data} />;
}

function ContractForm({ data }: { data: Form }) {
  const { t, lang, vnd } = useI18n();
  const toast = useToast();
  const { busy, errors, save } = useSave();
  const x = data.initial;
  const [f, setF] = useState({ title: x.title, clientName: x.clientName, clientPhone: x.clientPhone, clientEmail: x.clientEmail, clientAddress: x.clientAddress, workDateText: x.workDateText, location: x.location, terms: x.terms });
  const [items, setItems] = useState<Item[]>(() => x.items.map((i) => ({ key: nextKey(), name: i.name, details: i.details ?? "", qty: String(i.qty), price: moneyText(i.priceVnd) })));
  const [discount, setDiscount] = useState(moneyText(x.discountVnd));
  const [pays, setPays] = useState<Pay[]>(() => x.payments.map((p) => ({ key: nextKey(), id: p.id, label: p.label, amount: moneyText(p.amountVnd), dueDate: p.dueDate ?? "", paid: p.paid })));
  const [showTerms, setShowTerms] = useState(false);

  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const setItem = (key: number, patch: Partial<Item>) => setItems((l) => l.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const setPay = (key: number, patch: Partial<Pay>) => setPays((l) => l.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const itemData = items.map((i) => ({ name: i.name.trim(), details: i.details.trim() || undefined, qty: Math.max(1, Number(i.qty) || 1), priceVnd: toMoney(i.price) }));
  const subtotal = subtotalOf(itemData);
  const total = Math.max(0, subtotal - toMoney(discount));
  const paySum = pays.reduce((s, p) => s + toMoney(p.amount), 0);

  /** Chia theo mẫu; giữ mã đợt và ngày hạn cũ để đợt đã nhận tiền không bị mất */
  const split = (rows: readonly (readonly [string, number])[]) =>
    setPays((old) => splitPayments(total, rows).map((r, i) => ({ key: nextKey(), id: old[i]?.id, label: r.label, amount: moneyText(r.amountVnd), dueDate: old[i]?.dueDate ?? "", paid: old[i]?.paid })));
  const fixLast = () => setPays((l) => l.map((r, i) => (i === l.length - 1 ? { ...r, amount: moneyText(Math.max(0, total - (paySum - toMoney(r.amount)))) } : r)));

  const submit = async () => {
    let res: { contractId: string; resign: boolean } | undefined;
    const ok = await save(async () => {
      res = await request("POST", "/api/app/contracts", {
        ...f,
        ...(x.id && { id: x.id }),
        ...(x.bookingId && { bookingId: x.bookingId }),
        discountVnd: discount,
        items: itemData,
        payments: pays.map((p) => ({ id: p.id, label: p.label.trim(), amountVnd: toMoney(p.amount), dueDate: p.dueDate })),
      });
    });
    if (!ok || !res) return;
    toast(res.resign ? t("Đã lưu. Nội dung đổi nên khách cần ký lại.", "Saved. The content changed, so the client must sign again.") : t("Đã lưu hợp đồng", "Contract saved"));
    if (x.id) goBack();
    else router.replace(`/contract/${res.contractId}`);
  };

  if (data.cancelled) {
    return (
      <Screen modal header={<Bar close title={t("Sửa hợp đồng", "Edit contract")} />}>
        <Txt color="mute" style={{ paddingHorizontal: 20 }}>
          {t("Hợp đồng đã hủy. Mở lại hợp đồng trước khi sửa.", "This contract is cancelled. Reopen it before editing.")}
        </Txt>
      </Screen>
    );
  }
  return (
    <Screen
      modal
      header={<Bar close title={x.id ? t(`Sửa hợp đồng ${data.number}`, `Edit contract ${data.number}`) : t("Hợp đồng mới", "New contract")} />}
      footer={
        <>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <Mute>{t("Tổng hợp đồng", "Contract total")}</Mute>
            <Txt size={20} weight="semibold" numeric>
              {vnd(total)}
            </Txt>
          </View>
          <Btn primary busy={busy} onPress={() => void submit()}>
            {t("Lưu hợp đồng", "Save contract")}
          </Btn>
        </>
      }
    >
      {(x.signed || !data.hasBank) && (
        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          {x.signed && <Txt color="warn">{t("Khách đã ký hợp đồng này. Đổi nội dung hoặc số tiền thì khách cần ký lại.", "The client has signed this contract. Changing its content or amounts means they must sign again.")}</Txt>}
          {!data.hasBank && <Row first icon="money" title={t("Thêm tài khoản nhận tiền", "Add your bank account")} sub={t("Để hợp đồng có mã QR chuyển khoản cho khách", "So the contract shows a payment QR code")} href="/contract/settings" />}
        </View>
      )}
      <Section title={t("Khách hàng", "Client")}>
        <Field label={t("Họ tên khách", "Client name")} value={f.clientName} onChangeText={set("clientName")} error={errors.clientName} autoCapitalize="words" maxLength={100} />
        <Field label={t("Điện thoại", "Phone")} value={f.clientPhone} onChangeText={set("clientPhone")} error={errors.clientPhone} keyboardType="phone-pad" />
        <Field label={t("Email (không bắt buộc)", "Email (optional)")} value={f.clientEmail} onChangeText={set("clientEmail")} error={errors.clientEmail} keyboardType="email-address" autoCapitalize="none" />
        <Field label={t("Địa chỉ (không bắt buộc)", "Address (optional)")} value={f.clientAddress} onChangeText={set("clientAddress")} error={errors.clientAddress} maxLength={CONTRACT_LIMITS.text} />
      </Section>
      <Section title={t("Công việc", "Work")}>
        <Field label={t("Tên hợp đồng", "Contract title")} value={f.title} onChangeText={set("title")} error={errors.title} maxLength={160} />
        <Field label={t("Ngày làm việc", "Work date")} value={f.workDateText} onChangeText={set("workDateText")} error={errors.workDateText} placeholder={t("Vd: Thứ Bảy, 18/12/2026, 07:00 đến 11:30", "e.g. Saturday 18/12/2026, 07:00 to 11:30")} maxLength={120} />
        <Field label={t("Địa điểm", "Location")} value={f.location} onChangeText={set("location")} error={errors.location} maxLength={CONTRACT_LIMITS.text} />
      </Section>
      <Section title={t("Hạng mục và giá", "Items and price")}>
        {data.packages.length > 0 && (
          <>
            <Mute style={{ marginBottom: 8 }}>{t("Chạm một gói để thêm vào hợp đồng.", "Tap a package to add it.")}</Mute>
            <Wrap>
              {data.packages.map((p) => (
                <Chip key={p.id} onPress={() => setItems((l) => [...l, { key: nextKey(), name: p.name, details: p.details ?? "", qty: "1", price: moneyText(p.priceVnd) }].slice(0, CONTRACT_LIMITS.items))}>
                  {p.name}
                </Chip>
              ))}
            </Wrap>
          </>
        )}
        {items.map((i, n) => (
          <Block key={i.key} title={t(`Hạng mục ${n + 1}`, `Item ${n + 1}`)} onRemove={() => setItems((l) => l.filter((r) => r.key !== i.key))}>
            <Field placeholder={t("Vd: Gói chụp pre-wedding Đà Lạt", "e.g. Da Lat pre-wedding package")} aria-label={t("Tên hạng mục", "Item name")} value={i.name} onChangeText={(v) => setItem(i.key, { name: v })} maxLength={160} />
            <Field placeholder={t("Chi tiết, mỗi dòng một ý", "Details, one per line")} aria-label={t("Chi tiết hạng mục", "Item details")} value={i.details} onChangeText={(v) => setItem(i.key, { details: v })} multiline maxLength={600} />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ width: 84 }}>
                <Field placeholder={t("SL", "Qty")} aria-label={t("Số lượng", "Quantity")} value={i.qty} onChangeText={(v) => setItem(i.key, { qty: v.replace(/\D/g, "").slice(0, 3) })} keyboardType="number-pad" />
              </View>
              <Field placeholder={t("Đơn giá, vd 8tr", "Unit price, e.g. 8000000")} aria-label={t("Đơn giá", "Unit price")} value={i.price} onChangeText={(v) => setItem(i.key, { price: v })} autoCapitalize="none" />
            </View>
          </Block>
        ))}
        {errors.items && <Hint error>{errors.items}</Hint>}
        <Btn icon="plus" onPress={() => setItems((l) => [...l, { key: nextKey(), name: "", details: "", qty: "1", price: "" }].slice(0, CONTRACT_LIMITS.items))} style={{ marginTop: 14 }}>
          {t("Thêm hạng mục", "Add an item")}
        </Btn>
        <Field label={t("Giảm giá", "Discount")} value={discount} onChangeText={setDiscount} error={errors.discountVnd} placeholder={t("Để trống nếu không giảm", "Leave empty for none")} autoCapitalize="none" />
        <Row first title={t("Cộng", "Subtotal")} right={<Money>{vnd(subtotal)}</Money>} />
      </Section>
      <Section title={t("Các đợt thanh toán", "Payment schedule")}>
        <Mute style={{ marginBottom: 8 }}>{total ? t("Chọn cách chia, hoặc tự sửa từng đợt.", "Pick a split, or edit each payment.") : t("Thêm hạng mục có giá trước, rồi chia đợt.", "Add a priced item first, then split it.")}</Mute>
        {total > 0 && (
          <Wrap>
            {PAYMENT_PRESETS.map((p) => (
              <Chip key={p.key} onPress={() => split(p.rows)}>
                {lang === "en" ? p.en : p.label}
              </Chip>
            ))}
          </Wrap>
        )}
        {pays.map((p, n) => (
          <Block key={p.key} title={t(`Đợt ${n + 1}`, `Payment ${n + 1}`)} tag={p.paid ? t("Đã nhận", "Received") : undefined} onRemove={pays.length > 1 && !p.paid ? () => setPays((l) => l.filter((r) => r.key !== p.key)) : undefined}>
            <Field placeholder={t("Vd: Đặt cọc giữ lịch", "e.g. Deposit to hold the date")} aria-label={t("Tên đợt", "Payment name")} value={p.label} onChangeText={(v) => setPay(p.key, { label: v })} maxLength={120} />
            <Field placeholder={t("Số tiền, vd 3tr", "Amount, e.g. 3000000")} aria-label={t("Số tiền", "Amount")} value={p.amount} onChangeText={(v) => setPay(p.key, { amount: v })} autoCapitalize="none" />
            <DayField label={t("Hạn thanh toán", "Due date")} empty={t("Chưa đặt hạn", "No due date")} value={p.dueDate} onChange={(v) => setPay(p.key, { dueDate: v })} />
          </Block>
        ))}
        {total > 0 && pays.length > 0 && paySum !== total && (
          <View style={{ gap: 8, marginTop: 12 }}>
            <Txt color="warn">{t(`Các đợt cộng lại ${vnd(paySum)}, chưa bằng tổng ${vnd(total)}.`, `The payments add up to ${vnd(paySum)}, not the total of ${vnd(total)}.`)}</Txt>
            <LinkBtn onPress={fixLast}>{t("Dồn phần chênh vào đợt cuối", "Put the difference in the last payment")}</LinkBtn>
          </View>
        )}
        {errors.payments && <Hint error>{errors.payments}</Hint>}
        {total > 0 && pays.length < CONTRACT_LIMITS.payments && (
          <Btn icon="plus" onPress={() => setPays((l) => [...l, { key: nextKey(), label: "", amount: moneyText(Math.max(0, total - paySum)), dueDate: "" }])} style={{ marginTop: 14 }}>
            {t("Thêm đợt", "Add a payment")}
          </Btn>
        )}
      </Section>
      <Section title={t("Điều khoản", "Terms")} right={<LinkBtn onPress={() => setShowTerms(!showTerms)}>{showTerms ? t("Thu gọn", "Collapse") : t("Xem và sửa", "Read and edit")}</LinkBtn>}>
        {showTerms || errors.terms ? (
          <Field aria-label={t("Điều khoản", "Terms")} value={f.terms} onChangeText={set("terms")} error={errors.terms} multiline maxLength={CONTRACT_LIMITS.terms} style={{ minHeight: 320, fontSize: 15 }} />
        ) : (
          <Mute lines={3}>{f.terms}</Mute>
        )}
        <Hint>{t("Đây là mẫu tham khảo, không thay cho tư vấn pháp lý.", "This is a reference template, not legal advice.")}</Hint>
      </Section>
    </Screen>
  );
}

const Wrap = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;

/** Khung một hạng mục / một đợt, có nút xóa */
function Block({ title, tag, onRemove, children }: { title: string; tag?: string; onRemove?: () => void; children: ReactNode }) {
  const c = useColors();
  const { t } = useI18n();
  return (
    <View style={{ marginTop: 14, borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Txt weight="semibold" style={{ flex: 1 }}>
          {title}
        </Txt>
        {tag && <Tag tone="ok">{tag}</Tag>}
        {onRemove && <LinkBtn onPress={onRemove}>{t("Xóa", "Remove")}</LinkBtn>}
      </View>
      {children}
    </View>
  );
}
