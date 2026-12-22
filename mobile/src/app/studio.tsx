import { useEffect, useState } from "react";
import { View } from "react-native";
import { Avatar } from "@/components/avatar";
import { confirm } from "@/components/confirm";
import { InstallCard } from "@/components/install";
import { Bar, Btn, Label, Mute, Row, RoundBtn, Screen, Section, Seg, Toggle, Txt } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSession, useStudio } from "@/lib/session";
import { storage } from "@/lib/storage";
import { useColors } from "@/lib/theme";
import { KEEP_ORIGINAL } from "@/lib/upload";

export default function Studio() {
  const c = useColors();
  const { t, lang, setLang, num } = useI18n();
  const studio = useStudio();
  const { me, logout } = useSession();
  const { web, share } = useActions();
  const [keep, setKeep] = useState(false);
  useEffect(() => void storage.get(KEEP_ORIGINAL).then((v) => setKeep(v === "on")), []);
  const gb = (n: number) => String(Math.round((n / 1024 ** 3) * 10) / 10).replace(".", lang === "vi" ? "," : ".");
  const { used, limit } = studio.storage;
  return (
    <Screen
      header={
        <Bar title={t("Studio của tôi", "My studio")}>
          <RoundBtn icon="share" label={t("Chia sẻ trang Studio", "Share studio page")} onPress={() => void share(studio.publicUrl)} />
        </Bar>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingTop: 8 }}>
        <Avatar size={64} />
        <View style={{ flex: 1 }}>
          <Txt size={23} weight="display" heading>
            {studio.displayName}
          </Txt>
          <Mute>{me?.email}</Mute>
        </View>
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 18 }}>
        <InstallCard />
      </View>
      <Section>
        <Row first icon="money" title={t("Thu chi và công nợ", "Money and debts")} href="/money" />
        <Row icon="doc" title={t("Hợp đồng", "Contracts")} href="/contracts" />
        <Row icon="bell" title={t("Thông báo", "Notifications")} href="/notifications" />
        <Row icon="eye" title={t("Trang giới thiệu của tôi", "My public page")} sub={studio.publicUrl.replace(/^https?:\/\//, "")} onPress={() => web(studio.publicUrl)} />
        <Row icon="web" title={t("Mở bản web", "Open the web version")} sub={t("Soạn hợp đồng, sửa hồ sơ, bảng giá, tên miền", "Write contracts, edit your profile, packages and domain")} onPress={() => web(`${BASE}/dashboard/studio`)} />
      </Section>
      <Section title={t("Dung lượng", "Storage")}>
        <View role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((used / limit) * 100)} style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: "hidden", marginVertical: 6 }}>
          <View style={{ height: 8, width: `${Math.min(100, (used / limit) * 100)}%`, backgroundColor: c.red }} />
        </View>
        <Mute>{t(`Đã dùng ${gb(used)} trên ${num(Math.round(limit / 1024 ** 3))} GB`, `${gb(used)} of ${num(Math.round(limit / 1024 ** 3))} GB used`)}</Mute>
        <Toggle
          label={t("Lưu kèm bản gốc khi tải ảnh lên", "Keep originals when uploading")}
          on={keep}
          onChange={(v) => {
            setKeep(v);
            void storage.set(KEEP_ORIGINAL, v ? "on" : null);
          }}
        />
        <Mute>{t("Bật để khách tải được file gốc chất lượng cao, tốn thêm dung lượng.", "Lets clients download high-quality originals, and uses more storage.")}</Mute>
      </Section>
      <Section>
        <Label>{t("Ngôn ngữ", "Language")}</Label>
        <Seg
          value={lang}
          onChange={setLang}
          options={[
            ["vi", "Tiếng Việt"],
            ["en", "English"],
          ]}
        />
        <Btn icon="exit" style={{ marginTop: 28 }} onPress={() => confirm({ title: t("Đăng xuất khỏi app?", "Log out of the app?"), ok: t("Đăng xuất", "Log out"), cancel: t("Ở lại", "Stay") }, () => void logout())}>
          {t("Đăng xuất", "Log out")}
        </Btn>
      </Section>
    </Screen>
  );
}
