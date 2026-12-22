import type { AppContractSettings } from "@web/app-types";
import { BANKS } from "@web/vietqr";
import { useState } from "react";
import { View } from "react-native";
import { Bar, Btn, Field, goBack, Hint, Label, LinkBtn, Row, Screen, Section, Waiting } from "@/components/ui";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";
import { matches } from "@/lib/search";

const PATH = "contract-settings";

export default function ContractSettings() {
  const { data, error, load } = useData<AppContractSettings>(PATH);
  const { t } = useI18n();
  if (data) return <Form data={data} />;
  return (
    <Screen modal header={<Bar close title={t("Nhận tiền và điều khoản", "Payments and terms")} />}>
      <Waiting error={error} onRetry={load} />
    </Screen>
  );
}

function Form({ data }: { data: AppContractSettings }) {
  const { t } = useI18n();
  const { busy, errors, save } = useSave();
  const [f, setF] = useState({ ...data, contractTerms: data.contractTerms || data.defaultTerms });
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const submit = async () => {
    // Để nguyên mẫu thì lưu trống: mẫu của Amoframe đổi thì hợp đồng mới dùng bản mới
    const body = { ...f, contractTerms: f.contractTerms.trim() === data.defaultTerms.trim() ? "" : f.contractTerms };
    if (await save(async () => setCached(PATH, await request("POST", `/api/app/${PATH}`, body)), t("Đã lưu", "Saved"))) goBack();
  };
  return (
    <Screen
      modal
      header={<Bar close title={t("Nhận tiền và điều khoản", "Payments and terms")} />}
      footer={
        <Btn primary busy={busy} onPress={() => void submit()}>
          {t("Lưu", "Save")}
        </Btn>
      }
    >
      <Section style={{ paddingTop: 4 }} title={t("Tài khoản nhận tiền", "Bank account")}>
        <Hint>{t("Khách quét mã QR trong hợp đồng, tiền vào thẳng tài khoản này.", "Clients scan the QR code in the contract and pay straight into this account.")}</Hint>
        <BankField value={f.bankBin} onChange={set("bankBin")} error={errors.bankBin} />
        <Field label={t("Số tài khoản", "Account number")} value={f.bankAccountNo} onChangeText={set("bankAccountNo")} error={errors.bankAccountNo} keyboardType="number-pad" maxLength={20} />
        <Field label={t("Tên chủ tài khoản", "Account holder")} value={f.bankAccountName} onChangeText={set("bankAccountName")} error={errors.bankAccountName} autoCapitalize="characters" maxLength={60} />
      </Section>
      <Section title={t("In trên hợp đồng", "Printed on contracts")}>
        <Field label={t("Điện thoại của studio", "Studio phone")} value={f.contractPhone} onChangeText={set("contractPhone")} error={errors.contractPhone} keyboardType="phone-pad" />
        <Field label={t("Địa chỉ của studio", "Studio address")} value={f.contractAddress} onChangeText={set("contractAddress")} error={errors.contractAddress} maxLength={200} />
      </Section>
      <Section title={t("Điều khoản mặc định", "Default terms")} right={<LinkBtn onPress={() => set("contractTerms")(data.defaultTerms)}>{t("Dùng lại mẫu", "Reset")}</LinkBtn>}>
        <Field aria-label={t("Điều khoản mặc định", "Default terms")} value={f.contractTerms} onChangeText={set("contractTerms")} error={errors.contractTerms} multiline style={{ minHeight: 320, fontSize: 15 }} hint={t("Chỉ áp dụng cho hợp đồng soạn từ giờ.", "Applies to new contracts only.")} />
      </Section>
    </Screen>
  );
}

/** Ô ngân hàng: chạm để mở danh sách, gõ để tìm */
function BankField({ value, onChange, error }: { value: string; onChange: (bin: string) => void; error?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const name = BANKS.find((b) => b.bin === value)?.name;
  const pick = (bin: string) => {
    onChange(bin);
    setOpen(false);
    setQ("");
  };
  return (
    <View>
      <Label>{t("Ngân hàng", "Bank")}</Label>
      <Row first icon="money" title={name ?? t("Chọn ngân hàng", "Choose a bank")} right={<LinkBtn onPress={() => setOpen(!open)}>{open ? t("Đóng", "Close") : t("Chọn", "Choose")}</LinkBtn>} onPress={() => setOpen(!open)} />
      {error && <Hint error>{error}</Hint>}
      {open && (
        <>
          <Field placeholder={t("Tìm ngân hàng", "Search banks")} value={q} onChangeText={setQ} autoCorrect={false} />
          {value && <Row title={t("Bỏ chọn", "Clear")} onPress={() => pick("")} />}
          {BANKS.filter((b) => matches(q, b.name)).map((b) => (
            <Row key={b.bin} title={b.name} onPress={() => pick(b.bin)} />
          ))}
        </>
      )}
    </View>
  );
}
