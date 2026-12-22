import type { AppReview, AppReviews } from "@web/app-types";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { confirm } from "@/components/confirm";
import { Bar, Btn, Chip, Field, Hint, Label, LinkBtn, Mute, Row, Screen, Section, Tag, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useSave } from "@/lib/form";
import { useI18n } from "@/lib/i18n";
import { useStudio } from "@/lib/session";
import { useColors } from "@/lib/theme";

const PATH = "reviews";

const Stars = ({ n }: { n: number }) => (
  <Txt size={17} color="warn">
    {"★".repeat(n) + "☆".repeat(5 - n)}
  </Txt>
);

export default function Reviews() {
  const { t, dm, lang } = useI18n();
  const { data, error, refreshing, refresh, load } = useData<AppReviews>(PATH);
  const { copy, run } = useActions();
  const drop = (r: AppReview) =>
    confirm({ title: t(`Xóa lời mời ${r.clientName}?`, `Delete the invite for ${r.clientName}?`), message: t("Link đã gửi sẽ không mở được nữa.", "The link you sent will stop working."), ok: t("Xóa", "Delete"), cancel: t("Giữ lại", "Keep it"), danger: true }, () => void run(async () => setCached(PATH, await request("DELETE", `/api/app/${PATH}/${r.id}`)), t("Đã xóa lời mời", "Invite deleted")));
  return (
    <Screen refreshing={refreshing} onRefresh={refresh} header={<Bar title={t("Đánh giá từ khách", "Client reviews")} />}>
      {!data ? (
        <Waiting error={error} onRetry={load} />
      ) : (
        <>
          {data.count > 0 && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingTop: 6 }}>
              <Txt size={38} weight="display">
                {String(data.average).replace(".", lang === "vi" ? "," : ".")}
              </Txt>
              <View>
                <Stars n={Math.round(data.average)} />
                <Mute>{t(`${data.count} đánh giá đang hiện`, `${data.count} shown on your page`)}</Mute>
              </View>
            </View>
          )}
          <Invite albums={data.albums} onDone={load} />
          {data.invites.length > 0 && (
            <Section title={t("Chờ khách trả lời", "Waiting for a reply")}>
              {data.invites.map((r, i) => (
                <Row
                  key={r.id}
                  first={!i}
                  title={r.clientName}
                  sub={[t(`Tạo ${dm(r.day)}`, `Created ${dm(r.day)}`), r.albumTitle].filter(Boolean).join(", ")}
                  right={
                    <View style={{ flexDirection: "row", gap: 18 }}>
                      <LinkBtn onPress={() => void copy(r.link)}>{t("Chép link", "Copy link")}</LinkBtn>
                      <LinkBtn onPress={() => drop(r)}>{t("Xóa", "Delete")}</LinkBtn>
                    </View>
                  }
                />
              ))}
            </Section>
          )}
          <Section title={t("Đánh giá đã nhận", "Reviews received")}>
            {data.reviews.length ? data.reviews.map((r, i) => <Review key={r.id} r={r} first={!i} />) : <Txt color="mute">{t("Chưa có đánh giá. Gửi link mời sau khi giao ảnh cho khách.", "No reviews yet. Send an invite after delivering the photos.")}</Txt>}
            {data.reviews.length > 0 && <Hint>{t("Đánh giá của khách không sửa hay xóa được, chỉ ẩn khỏi trang Studio.", "Client reviews cannot be edited or deleted, only hidden from your page.")}</Hint>}
          </Section>
        </>
      )}
    </Screen>
  );
}

function Invite({ albums, onDone }: { albums: AppReviews["albums"]; onDone: () => Promise<void> }) {
  const params = useLocalSearchParams<{ clientId?: string; clientName?: string }>();
  const { t } = useI18n();
  const studio = useStudio();
  const { share } = useActions();
  const { busy, save } = useSave();
  const [name, setName] = useState(params.clientName ?? "");
  const [albumId, setAlbumId] = useState("");
  const [all, setAll] = useState(false);
  const create = async () => {
    let link = "";
    // Sửa tên khác đi thì là mời người khác, không gắn vào hồ sơ khách đang mở
    const clientId = name.trim() === params.clientName ? params.clientId : undefined;
    const ok = await save(async () => {
      ({ link } = await request<{ link: string }>("POST", `/api/app/${PATH}`, { clientName: name, albumId, clientId }));
    });
    if (!ok) return;
    const to = name.trim();
    setName("");
    setAlbumId("");
    await share(t(`${studio.displayName} cảm ơn ${to} đã tin tưởng. Bạn dành một phút chấm sao và viết vài dòng cảm nhận giúp mình nhé:\n${link}`, `${studio.displayName} thanks ${to} for the trust. Could you take a minute to rate us and write a few words?\n${link}`));
    await onDone();
  };
  const shown = all ? albums : albums.slice(0, 4);
  return (
    <Section title={t("Mời khách đánh giá", "Ask for a review")}>
      <Field label={t("Tên khách", "Client name")} value={name} onChangeText={setName} placeholder={t("Vd: Minh và Quỳnh", "e.g. Minh and Quynh")} autoCapitalize="words" maxLength={80} />
      {albums.length > 0 && (
        <>
          <Label>{t("Album đã giao (không bắt buộc)", "Delivered album (optional)")}</Label>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {shown.map((a) => (
              <Chip key={a.id} on={albumId === a.id} onPress={() => setAlbumId(albumId === a.id ? "" : a.id)}>
                {a.title}
              </Chip>
            ))}
            {albums.length > shown.length && <Chip onPress={() => setAll(true)}>{t("Xem thêm", "More")}</Chip>}
          </View>
        </>
      )}
      <Btn primary icon="share" busy={busy} disabled={name.trim().length < 2} onPress={() => void create()} style={{ marginTop: 16 }}>
        {t("Tạo link và gửi", "Create and send link")}
      </Btn>
    </Section>
  );
}

function Review({ r, first }: { r: AppReview; first: boolean }) {
  const c = useColors();
  const { t, dm } = useI18n();
  const { run } = useActions();
  const { busy, save } = useSave();
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState(r.reply ?? "");
  const patch = async (body: object) => setCached(PATH, await request("PATCH", `/api/app/${PATH}/${r.id}`, body));
  const send = async () => {
    if (await save(() => patch({ reply }), reply.trim() ? t("Đã lưu câu trả lời", "Reply saved") : t("Đã xóa câu trả lời", "Reply removed"))) setOpen(false);
  };
  return (
    <View style={{ paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderColor: c.line, gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Txt weight="semibold" style={{ flex: 1 }}>
          {r.clientName}
        </Txt>
        {r.hidden && <Tag tone="warn">{t("Đang ẩn", "Hidden")}</Tag>}
      </View>
      <Stars n={r.rating ?? 0} />
      <Mute>{[dm(r.day), r.albumTitle].filter(Boolean).join(", ")}</Mute>
      {!!r.body && <Txt>{r.body}</Txt>}
      {!!r.reply && !open && (
        <View style={{ backgroundColor: c.soft, borderRadius: 14, padding: 12 }}>
          <Mute>{t("Bạn đã trả lời", "Your reply")}</Mute>
          <Txt>{r.reply}</Txt>
        </View>
      )}
      {open && (
        <>
          <Field aria-label={t("Câu trả lời", "Reply")} value={reply} onChangeText={setReply} placeholder={t("Viết lời cảm ơn, hiện công khai dưới đánh giá", "Write a thank-you, shown publicly")} multiline maxLength={1000} />
          <Btn primary busy={busy} onPress={() => void send()}>
            {t("Lưu câu trả lời", "Save reply")}
          </Btn>
        </>
      )}
      <View style={{ flexDirection: "row", gap: 24, marginTop: 4 }}>
        <LinkBtn onPress={() => setOpen(!open)}>{open ? t("Đóng", "Close") : r.reply ? t("Sửa trả lời", "Edit reply") : t("Trả lời", "Reply")}</LinkBtn>
        <LinkBtn onPress={() => void run(() => patch({ hidden: !r.hidden }), r.hidden ? t("Đã hiện lại", "Shown again") : t("Đã ẩn khỏi trang Studio", "Hidden from your page"))}>{r.hidden ? t("Hiện lại", "Show") : t("Ẩn", "Hide")}</LinkBtn>
      </View>
    </View>
  );
}
