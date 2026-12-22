import type { AppAlbumDetail, AppPhoto, AppPickGuest } from "@web/app-types";
import { pickTagLabel } from "@web/proofing";
import { router, useLocalSearchParams } from "expo-router";
import { memo, useMemo, useState } from "react";
import { FlatList, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { confirm } from "@/components/confirm";
import { Icon } from "@/components/icon";
import { Btn, Cover, Empty, Hint, LinkBtn, Mute, Photo, Row, RoundBtn, Screen, Seg, Tag, Thumb, Txt, Waiting } from "@/components/ui";
import { useActions } from "@/lib/actions";
import { request } from "@/lib/api";
import { setCached, useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";
import { UploadDock, useUpload } from "@/lib/upload";

type Tab = "photos" | "picks" | "cull";
/** Một hàng ảnh trong lưới so le: chiều cao chung, bề rộng theo tỉ lệ từng ảnh */
type PhotoRow = { key: string; height: number; photos: { p: AppPhoto; width: number }[] };

const GAP = 4;

/** Xếp ảnh thành từng hàng đầy bề ngang, giữ nguyên tỉ lệ và thứ tự ảnh; từng hàng nên cuộn album nghìn ảnh vẫn nhẹ */
function toRows(photos: AppPhoto[], width: number): PhotoRow[] {
  const rows: PhotoRow[] = [];
  let line: AppPhoto[] = [];
  let ratio = 0;
  const flush = (full: boolean) => {
    if (!line.length) return;
    const room = width - GAP * (line.length - 1);
    const height = full ? room / ratio : Math.min(room / ratio, 230);
    rows.push({ key: line[0].id, height, photos: line.map((p) => ({ p, width: height * (p.width / p.height || 1) })) });
    line = [];
    ratio = 0;
  };
  for (const p of photos) {
    line.push(p);
    ratio += p.width / p.height || 1;
    if (ratio >= 1.55) flush(true);
  }
  flush(false);
  return rows;
}

export default function Album() {
  const { id, tab: initial } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const path = `albums/${id}`;
  const { data: a, error, load } = useData<AppAlbumDetail>(path);
  const c = useColors();
  const { t, num } = useI18n();
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const { pick } = useUpload();
  const { run, web } = useActions();
  const [tab, setTab] = useState<Tab>(initial ?? "photos");

  const photos = useMemo(() => a?.photos.filter((p) => !p.hidden) ?? [], [a]);
  const picked = useMemo(() => new Set(a?.guests.flatMap((g) => g.picks.map((p) => p.photoId))), [a]);
  const rows = useMemo(() => toRows(photos, width - 12), [photos, width]);

  if (!a) {
    return (
      <Screen>
        <Waiting error={error} onRetry={load} />
      </Screen>
    );
  }
  const hidden = a.photos.filter((p) => p.hidden);
  const patch = async (body: object) => setCached(path, await request<AppAlbumDetail>("PATCH", `/api/app/${path}`, body));
  const share = () => router.push(`/album/share?id=${a.id}`);

  const head = (
    <>
      <Cover id={photos[0]?.id} title={a.title} sub={t(`${num(a.count)} ảnh, ${num(a.viewCount)} lượt xem`, `${num(a.count)} photos, ${num(a.viewCount)} views`)}>
        <RoundBtn solid icon="note" label={t("Cài đặt album", "Album settings")} onPress={() => router.push(`/album/settings?id=${a.id}`)} />
        <RoundBtn solid icon="share" label={t("Gửi album cho khách", "Send album to client")} onPress={share} />
      </Cover>
      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Btn icon="up" primary={!a.count} onPress={() => void pick({ id: a.id, title: a.title })} style={{ flex: 1 }}>
            {t("Tải ảnh lên", "Upload")}
          </Btn>
          {a.visibility !== "PRIVATE" && (
            <Btn icon="eye" onPress={() => web(a.link)} style={{ flex: 1 }}>
              {t("Xem như khách", "Client view")}
            </Btn>
          )}
        </View>
        {a.count > 0 && (
          <Seg<Tab>
            value={tab}
            onChange={setTab}
            options={[
              ["photos", t("Ảnh", "Photos")],
              ["picks", t("Khách chọn", "Picks") + (picked.size ? ` ${picked.size}` : "")],
              ["cull", t("Lọc ảnh", "Cull") + (a.groups.length ? ` ${a.groups.length}` : "")],
            ]}
          />
        )}
      </View>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={tab === "photos" ? rows : []}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) => <PhotoLine row={item} albumId={a.id} picked={picked} />}
        initialNumToRender={6}
        windowSize={9}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={head}
        contentContainerStyle={{ paddingBottom: bottom + 24 }}
        ListFooterComponent={
          tab === "picks" ? (
            <Picks a={a} onShare={share} onReopen={(visitorId) => run(() => patch({ reopen: visitorId }), t("Khách chọn lại được rồi", "The client can pick again"))} />
          ) : tab === "cull" ? (
            <Cull key={a.groups.map((g) => g.keep).join()} a={a} onHide={(ids) => run(() => patch({ hide: ids }), t(`Đã ẩn ${ids.length} ảnh khỏi khách`, `Hid ${ids.length} photos from the client`))} />
          ) : (
            <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 8 }}>
              {!a.count && <Txt color="mute">{t("Album chưa có ảnh. Tải ảnh từ máy lên, hoặc kéo thả từ máy tính trên bản web.", "No photos yet. Upload from this phone, or drag and drop on the web version.")}</Txt>}
              {hidden.length > 0 && (
                <>
                  <Mute>{t(`${hidden.length} ảnh đang ẩn khỏi khách.`, `${hidden.length} photos hidden from the client.`)}</Mute>
                  <LinkBtn onPress={() => void run(() => patch({ show: hidden.map((p) => p.id) }), t("Đã hiện lại ảnh", "Photos shown again"))}>{t("Hiện lại tất cả", "Show them all again")}</LinkBtn>
                </>
              )}
            </View>
          )
        }
      />
      <UploadDock />
    </View>
  );
}

const PhotoLine = memo(function PhotoLine({ row, albumId, picked }: { row: PhotoRow; albumId: string; picked: Set<string> }) {
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: "row", gap: GAP, marginBottom: GAP, paddingHorizontal: 6, height: row.height }}>
      {row.photos.map(({ p, width }) => (
        <Pressable key={p.id} role="button" aria-label={[t("Mở ảnh", "Open photo"), p.fileName, picked.has(p.id) && t("khách đã chọn", "picked")].filter(Boolean).join(" ")} onPress={() => router.push(`/album/view?id=${albumId}&photo=${p.id}`)} style={{ width, borderRadius: 10, overflow: "hidden" }}>
          <Photo id={p.id} variant={row.height > 260 ? "preview" : "thumb"} style={{ width: "100%", height: "100%" }} />
          {picked.has(p.id) && (
            <View style={{ position: "absolute", right: 7, bottom: 7, width: 30, height: 30, borderRadius: 15, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" }}>
              <Icon name="heart" size={18} color="#a5122d" filled />
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
});

function Picks({ a, onShare, onReopen }: { a: AppAlbumDetail; onShare: () => void; onReopen: (visitorId: string) => void }) {
  const { t } = useI18n();
  if (!a.guests.length) {
    return (
      <View style={{ paddingHorizontal: 20 }}>
        <Empty action={t("Gửi link cho khách", "Send link to client")} onPress={onShare}>
          {a.allowProofing ? t("Khách chưa chọn ảnh nào. Gửi link để khách bắt đầu chọn.", "No picks yet. Send the link so the client can start.") : t("Album này đang tắt phần khách chọn ảnh. Bật ở bản web, mục cài đặt album.", "Client picking is off for this album. Turn it on in the album settings on the web.")}
        </Empty>
      </View>
    );
  }
  return a.guests.map((g) => <GuestPicks key={g.visitorId} a={a} g={g} onReopen={() => onReopen(g.visitorId)} />);
}

function GuestPicks({ a, g, onReopen }: { a: AppAlbumDetail; g: AppPickGuest; onReopen: () => void }) {
  const { t, lang } = useI18n();
  const { copy } = useActions();
  const [all, setAll] = useState(false);
  const shown = all ? g.picks : g.picks.slice(0, 12);
  const n = g.picks.length;
  return (
    <View style={{ paddingHorizontal: 20, paddingBottom: 28 }}>
      <Txt size={19} weight="semibold" heading>
        {g.name || t("Khách chưa ghi tên", "Unnamed client")}
      </Txt>
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 6 }}>
        <Mute>{a.pickLimit ? t(`${n}/${a.pickLimit} ảnh`, `${n}/${a.pickLimit} photos`) : t(`${n} ảnh`, `${n} photos`)}</Mute>
        {g.submitted ? <Tag tone="ok">{t("Đã gửi lựa chọn", "Picks submitted")}</Tag> : <Tag tone="warn">{t("Đang chọn", "Still picking")}</Tag>}
      </View>
      {shown.map((p, i) => (
        <Row key={p.photoId} first={!i} left={<Thumb id={p.photoId} />} title={p.fileName ?? t("Ảnh", "Photo")} sub={[...p.tags.map((k) => pickTagLabel(k, lang)), p.note].filter(Boolean).join(", ") || undefined} href={`/album/view?id=${a.id}&photo=${p.photoId}`} />
      ))}
      <View style={{ gap: 10, marginTop: 12 }}>
        {!all && n > shown.length && <Btn onPress={() => setAll(true)}>{t(`Xem cả ${n} ảnh`, `Show all ${n}`)}</Btn>}
        {n > 0 && (
          <Btn primary icon="copy" onPress={() => void copy(g.lightroom)}>
            {t("Chép danh sách cho Lightroom", "Copy list for Lightroom")}
          </Btn>
        )}
        {g.submitted && (
          <Btn onPress={() => confirm({ title: t("Cho khách chọn lại?", "Let the client pick again?"), message: t("Các ảnh đã chọn vẫn giữ nguyên.", "The photos already picked are kept."), ok: t("Cho chọn lại", "Reopen"), cancel: t("Thôi", "Cancel") }, onReopen)}>{t("Cho khách chọn lại", "Let the client pick again")}</Btn>
        )}
      </View>
    </View>
  );
}

function Cull({ a, onHide }: { a: AppAlbumDetail; onHide: (ids: string[]) => Promise<boolean> }) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const [keep, setKeep] = useState(() => new Set(a.groups.map((g) => g.keep)));
  const [busy, setBusy] = useState(false);
  if (!a.groups.length) {
    return (
      <View style={{ paddingHorizontal: 20 }}>
        <Txt color="mute">{t("Không có nhóm ảnh giống nhau nào. Ảnh mới cần chạy bộ lọc trên bản web một lần trước khi hiện ở đây.", "No groups of similar photos. New photos need one run of the photo checker on the web before they show here.")}</Txt>
      </View>
    );
  }
  const drop = a.groups.flatMap((g) => g.ids.filter((id) => !keep.has(id)));
  const toggle = (id: string) =>
    setKeep((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <View style={{ paddingHorizontal: 20 }}>
      <Txt color="mute" style={{ marginBottom: 12 }}>
        {t("Chạm ảnh muốn giữ. Ảnh còn lại sẽ ẩn khỏi khách, không bị xóa.", "Tap the photos to keep. The rest are hidden from the client, not deleted.")}
      </Txt>
      {a.groups.map((g) => {
        // Nhóm 2–3 ảnh vừa một hàng; nhóm dài thì xuống hàng
        const cols = Math.min(g.ids.length, 3);
        const w = (width - 40 - 6 * (cols - 1)) / cols;
        return (
          <View key={g.keep} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
            {g.ids.map((id) => {
              const on = keep.has(id);
              return (
                <Pressable key={id} role="checkbox" aria-checked={on} aria-label={a.photos.find((p) => p.id === id)?.fileName ?? t("Ảnh", "Photo")} onPress={() => toggle(id)} style={{ width: w, height: cols === 2 ? 210 : 160, borderRadius: 14, overflow: "hidden", backgroundColor: "#000000" }}>
                  <Photo id={id} variant={cols === 2 ? "preview" : "thumb"} style={{ width: "100%", height: "100%", opacity: on ? 1 : 0.35 }} />
                  <View style={{ position: "absolute", right: 8, top: 8, width: 28, height: 28, borderRadius: 14, borderWidth: 1.6, borderColor: "#ffffff", backgroundColor: on ? "#a5122d" : "#00000055", alignItems: "center", justifyContent: "center" }}>{on && <Icon name="ok" size={16} color="#ffffff" />}</View>
                  {id === g.keep && (
                    <View style={{ position: "absolute", left: 8, bottom: 8, backgroundColor: "#ffffff", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Txt size={13} weight="semibold" color="#5b0d1e">
                        {t("Nét nhất", "Sharpest")}
                      </Txt>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        );
      })}
      <Btn
        primary
        busy={busy}
        disabled={!drop.length}
        onPress={async () => {
          setBusy(true);
          await onHide(drop);
          setBusy(false);
        }}
      >
        {t(`Giữ ảnh đã chọn, ẩn ${drop.length} ảnh`, `Keep selected, hide ${drop.length}`)}
      </Btn>
      <Hint>{t("Hiện lại được bất cứ lúc nào ở mục Ảnh.", "You can show them again any time under Photos.")}</Hint>
    </View>
  );
}
