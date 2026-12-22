import type { AppProfileForm } from "@web/app-types";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { Icon } from "@/components/icon";
import { Bar, Btn, Chip, Field, goBack, Hint, Label, LinkBtn, Mute, Screen, Section, Seg, Toggle, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { fileSource, request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";
import { pickProfileImage, type ImageKind } from "@/lib/profile-image";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

const PATH = "profile";

/** Tạo hồ sơ Studio (tài khoản mới) hoặc sửa hồ sơ đang có */
export default function Profile() {
  const { data, error, load } = useData<AppProfileForm>(PATH);
  const { t } = useI18n();
  if (data) return <Form data={data} />;
  return (
    <Screen modal header={<Bar close title={t("Hồ sơ Studio", "Studio profile")} />}>
      <Waiting error={error} onRetry={load} />
    </Screen>
  );
}

function Form({ data }: { data: AppProfileForm }) {
  const { t, lang } = useI18n();
  const { busy, errors, save } = useSave();
  const { retry } = useSession();
  const wasClient = !data.isNew && data.values.role === "CLIENT";
  const creating = data.isNew || wasClient;
  const [f, setF] = useState(data.values);
  const [role, setRole] = useState<"PHOTOGRAPHER" | "ARTIST">(data.values.role === "ARTIST" ? "ARTIST" : "PHOTOGRAPHER");
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const flip = (v: string) => setF((o) => ({ ...o, specialties: o.specialties.includes(v) ? o.specialties.filter((x) => x !== v) : [...o.specialties, v] }));
  const submit = async () => {
    const ok = await save(async () => {
      setCached(PATH, await request("POST", `/api/app/${PATH}`, { ...f, role }));
      await retry();
    }, t("Đã lưu hồ sơ", "Profile saved"));
    if (!ok) return;
    if (creating) router.replace("/");
    else goBack();
  };
  return (
    <Screen
      modal
      header={<Bar close title={creating ? t("Tạo hồ sơ Studio", "Create your Studio profile") : t("Sửa hồ sơ", "Edit profile")} />}
      footer={
        <Btn primary busy={busy} onPress={() => void submit()}>
          {creating ? t("Tạo hồ sơ", "Create profile") : t("Lưu hồ sơ", "Save profile")}
        </Btn>
      }
    >
      {creating ? (
        wasClient && (
          <Txt color="warn" style={{ paddingHorizontal: 20 }}>
            {t("Tài khoản này đang có hồ sơ khách tìm thợ. Lưu ở đây sẽ đổi thành hồ sơ của thợ.", "This account has a client request profile. Saving here turns it into a creator profile.")}
          </Txt>
        )
      ) : (
        <Images images={data.images} />
      )}
      <Section style={creating ? { paddingTop: 8 } : undefined} title={creating ? undefined : t("Thông tin cơ bản", "Basics")}>
        <Label>{t("Bạn là", "You are a")}</Label>
        <Seg
          value={role}
          onChange={setRole}
          options={[
            ["PHOTOGRAPHER", t("Thợ ảnh, studio", "Photographer")],
            ["ARTIST", t("Họa sĩ", "Artist")],
          ]}
        />
        {errors.role && <Hint error>{errors.role}</Hint>}
        <Field label={t("Tên hiển thị", "Display name")} value={f.displayName} onChangeText={set("displayName")} error={errors.displayName} maxLength={60} />
        <Field label={t("Đường dẫn trang", "Page address")} value={f.username} onChangeText={(v) => set("username")(v.toLowerCase().replace(/\s+/g, "-"))} error={errors.username} hint={`/studio/${f.username || "…"}`} autoCapitalize="none" autoCorrect={false} maxLength={30} />
        <Field label={t("Khu vực hoạt động", "Where you work")} value={f.location} onChangeText={set("location")} error={errors.location} placeholder={t("Vd: Hà Nội, nhận chụp toàn quốc", "e.g. Hanoi, nationwide")} maxLength={80} />
        <Field label={t("Số Zalo", "Zalo number")} value={f.contactZalo} onChangeText={set("contactZalo")} error={errors.contactZalo} keyboardType="phone-pad" maxLength={20} />
      </Section>
      <Section title={t("Chuyên môn", "Specialties")}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
          {data.specialties[role].map((s) => (
            <Chip key={s.value} on={f.specialties.includes(s.value)} onPress={() => flip(s.value)}>
              {s[lang]}
            </Chip>
          ))}
        </View>
        <Field label={t("Giới thiệu", "About")} value={f.bio} onChangeText={set("bio")} error={errors.bio} multiline maxLength={1500} style={{ minHeight: 150 }} />
      </Section>
      <Section title={t("Liên kết", "Links")}>
        {(
          [
            ["websiteUrl", "Website", t("tenban.com hoặc link Behance", "yourname.com or a Behance link")],
            ["instagramUrl", "Instagram", t("@tenban", "@yourname")],
            ["facebookUrl", "Facebook", t("facebook.com/tenban", "facebook.com/yourname")],
            ["tiktokUrl", "TikTok", t("@tenban", "@yourname")],
          ] as const
        ).map(([k, label, placeholder]) => (
          <Field key={k} label={label} value={f[k]} onChangeText={set(k)} error={errors[k]} placeholder={placeholder} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        ))}
      </Section>
      <Section>
        <Toggle label={t("Công khai trang Studio", "Public page")} on={f.isPublic} onChange={(v) => setF((o) => ({ ...o, isPublic: v }))} />
        <Mute>{data.adminHidden ? t("Quản trị viên đang ẩn trang của bạn. Liên hệ hỗ trợ để biết lý do.", "An administrator has hidden your page. Contact support to learn why.") : t("Tắt thì chỉ bạn xem được trang. Album có PIN vẫn gửi khách được.", "When off, only you can see the page. PIN albums still work for clients.")}</Mute>
      </Section>
    </Screen>
  );
}

/** Ảnh đổi là lưu ngay, không chờ nút Lưu */
function Images({ images }: { images: AppProfileForm["images"] }) {
  const { t } = useI18n();
  const { run } = useActions();
  const { retry } = useSession();
  const [busy, setBusy] = useState<ImageKind | null>(null);
  const reload = async () => {
    setCached(PATH, await request("GET", `/api/app/${PATH}`));
    await retry();
  };
  const change = async (kind: ImageKind) => {
    setBusy(kind);
    await run(async () => {
      if (await pickProfileImage(kind)) await reload();
    });
    setBusy(null);
  };
  const remove = (kind: ImageKind) =>
    confirm({ title: t("Gỡ ảnh này?", "Remove this image?"), ok: t("Gỡ", "Remove"), cancel: t("Giữ lại", "Keep it"), danger: true }, () => {
      setBusy(kind);
      void run(async () => {
        await request("DELETE", `/api/app/profile/image?kind=${kind}`);
        await reload();
      }).then(() => setBusy(null));
    });
  const slots: [ImageKind, string, string][] = [
    ["avatar", t("Ảnh đại diện", "Profile photo"), t("Dùng chung với tài khoản Amoframe", "Shared with your Amoframe account")],
    ["cover", t("Ảnh bìa", "Cover photo"), t("Ảnh ngang, tự cắt cho vừa", "A wide photo, cropped to fit")],
    ["watermark", t("Logo đóng dấu ảnh", "Watermark logo"), t("File PNG nền trong suốt", "A PNG with a transparent background")],
  ];
  return (
    <Section style={{ paddingTop: 4 }}>
      {slots.map(([kind, title, hint], i) => (
        <ImageRow key={kind} first={!i} round={kind === "avatar"} contain={kind === "watermark"} title={title} hint={hint} path={images[kind]} busy={busy === kind} onChange={() => void change(kind)} onRemove={() => remove(kind)} />
      ))}
    </Section>
  );
}

function ImageRow({ first, round, contain, title, hint, path, busy, onChange, onRemove }: { first: boolean; round: boolean; contain: boolean; title: string; hint: string; path: string | null; busy: boolean; onChange: () => void; onRemove: () => void }) {
  const c = useColors();
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderColor: c.line }}>
      <View style={{ width: 64, height: 64, borderRadius: round ? 32 : 14, backgroundColor: c.soft, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
        {path ? <Image source={fileSource(path)} style={{ width: 64, height: 64 }} contentFit={contain ? "contain" : "cover"} alt={title} /> : <Icon name="album" color="mute" />}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt weight="semibold">{title}</Txt>
        <Mute>{busy ? t("Đang lưu…", "Saving…") : hint}</Mute>
        {!busy && (
          <View style={{ flexDirection: "row", gap: 20 }}>
            <LinkBtn onPress={onChange}>{path ? t("Đổi ảnh", "Change") : t("Chọn ảnh", "Choose")}</LinkBtn>
            {path && <LinkBtn onPress={onRemove}>{t("Gỡ", "Remove")}</LinkBtn>}
          </View>
        )}
      </View>
    </View>
  );
}
