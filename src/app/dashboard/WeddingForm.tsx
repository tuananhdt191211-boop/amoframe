"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject, type SyntheticEvent } from "react";
import { flushSync } from "react-dom";
import type { Plan } from "@/generated/prisma/enums";
import { Field, FieldErrors, FormMessage, SubmitButton, TextArea } from "@/components/ui";
import { formatWeddingDate, formatWeddingTime, parseVietnamDateTime } from "@/lib/dates";
import { ALBUM_SECONDS, ALBUM_SECONDS_DEFAULT, ALBUM_STYLES, ALBUM_STYLE_LABEL } from "@/lib/album";
import { encodeDraft } from "@/lib/draft";
import { SIDES, SIDES_EN } from "@/lib/events";
import { formatLunarDate } from "@/lib/lunar";
import { PLANS, type PlanPrices, limitMessage, nextPlanFor } from "@/lib/plans";
import type { PickerTrack } from "@/lib/tracks";
import type { FormState } from "@/lib/validation";
import { BANKS } from "@/lib/vietqr";
import { WEDDING_FORM_FIELDS, type WeddingFormField, type WeddingFormValues } from "@/lib/wedding-form";
import { EventsEditor } from "./EventsEditor";
import { parseDraft, useFormDraft, type FormDraft } from "./form-draft";
import { LivePreview, type OpeningPlay, type SlotFocus } from "./LivePreview";
import { MusicPicker } from "./MusicPicker";
import { TemplatePicker } from "./TemplatePicker";
import { DesignEditor } from "./DesignEditor";
import { setPortrait, setSectionPhoto } from "@/app/actions/media";
import { SectionGalleryField } from "@/components/SectionGalleryField";
import { QrCropUploader } from "@/components/QrCropUploader";
import { SectionPhotoField, type PickerPhotoItem } from "@/components/SectionPhotoField";
import { MAX_EXTRA_EVENTS } from "@/lib/events";
import { FIXED_PHOTO_SLOTS, autoPhotoIndex, parseSectionPhotos, type FixedPhotoSlot, type SectionPhotoSlot } from "@/lib/section-photos";
import { photoUrl } from "@/lib/media";
import { Icon, type IconName } from "@/components/MenuIcon";
import { WEDDING_LANGS, isWeddingLang, type WeddingLang } from "@/templates/i18n";
import { useAiEnabled } from "@/components/Translatable";
import { WEDDING_EN_PAIRS, type WeddingEnSource } from "@/lib/translate";
import { useSiteLang, useTr } from "@/components/useSiteLang";
import type { L } from "@/components/T";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  plan: Plan;
  /** Giá gói đang bán, cho câu gợi ý nâng cấp */
  prices: PlanPrices;
  defaults: WeddingFormValues;
  submitLabel: string;
  /** Có khi sửa thiệp: xem trước dùng ảnh/nhạc thật của thiệp, cho tải nhạc riêng */
  weddingId?: string;
  photos?: PickerPhotoItem[];
  sectionPhotos?: unknown;
  groomPhotoId?: string | null;
  bridePhotoId?: string | null;
  library: PickerTrack[];
  ownTracks?: PickerTrack[];
};

type Step = {
  /** Khoá cố định của bước (chọn nội dung bước, không phụ thuộc thứ tự) */
  id: "template" | "design" | "couple" | "ceremony" | "album" | "music" | "dress" | "gift";
  title: L;
  icon: IconName;
  hint: L;
  /** id mục trên thiệp để khung xem trước cuộn tới ("top" = đầu thiệp) */
  section: string;
  fields: WeddingFormField[];
  /** Bắt buộc điền mới coi là xong; bỏ trống = bước tùy chọn, xong khi có điền gì đó */
  required?: WeddingFormField[];
};

const BANK_FIELDS: WeddingFormField[] = [
  "groomBankBin",
  "groomBankAccount",
  "groomBankHolder",
  "groomQrKey",
  "brideBankBin",
  "brideBankAccount",
  "brideBankHolder",
  "brideQrKey",
];

/** Thứ tự 7 chỗ ảnh cố định trong bảng "Tất cả ảnh trên thiệp" */
const FIXED_SLOT_KEYS = Object.keys(FIXED_PHOTO_SLOTS) as FixedPhotoSlot[];

const STEPS: Step[] = [
  {
    id: "template",
    title: { vi: "Mẫu thiệp", en: "Template" },
    icon: "palette",
    hint: { vi: "Đổi mẫu bất cứ lúc nào, thông tin đã nhập được giữ nguyên.", en: "Change the template any time, everything you typed is kept." },
    section: "top",
    fields: ["templateId", "lang"],
    required: ["templateId"],
  },
  {
    id: "design",
    title: { vi: "Thiết kế", en: "Design" },
    icon: "edit",
    hint: {
      vi: "Tự thiết kế trên mẫu: màu, phông chữ, màn mở, hiệu ứng, hoa trang trí, ẩn bớt mục. Không chỉnh gì thì thiệp giữ nguyên như mẫu.",
      en: "Make the template yours: colors, fonts, opening, effects, flowers, hidden sections. Leave it alone to keep the template as is.",
    },
    section: "top",
    fields: ["design"],
  },
  {
    id: "couple",
    title: { vi: "Cặp đôi", en: "Couple" },
    icon: "users",
    hint: { vi: "Tên hai bạn và đôi lời giới thiệu. Thông tin gia đình không bắt buộc.", en: "Your names and a few words about you. Family details are optional." },
    section: "inv-couple",
    fields: ["groomName", "brideName", "coupleStory", "coupleStoryEn", "groomFather", "groomMother", "groomFamilyAddress", "groomFamilyMapUrl", "brideFather", "brideMother", "brideFamilyAddress", "brideFamilyMapUrl"],
    required: ["groomName", "brideName"],
  },
  {
    id: "ceremony",
    title: { vi: "Lễ cưới", en: "Ceremony" },
    icon: "heart",
    hint: {
      vi: "Ngày giờ, địa điểm và lịch trình. Ngày âm lịch được tự tính. Hai họ tổ chức lễ khác ngày, khác nơi thì thêm lễ ở cuối bước.",
      en: "Date, venue and timeline. The lunar date is calculated for you. If the families hold ceremonies on other days or places, add them at the end of this step.",
    },
    section: "inv-ceremony",
    fields: ["eventTitle", "eventDate", "venueName", "venueAddress", "mapUrl", "eventSide", "message", "messageEn", "eventTitleEn", "timeline", "extraEvents"],
    required: ["eventDate", "venueName", "venueAddress"],
  },
  {
    id: "album",
    title: { vi: "Album", en: "Album" },
    icon: "image",
    hint: {
      vi: "Cách album ảnh hiện trên thiệp: theo mẫu, carousel 3D hay lật ảnh, và bao nhiêu giây thì tự chuyển ảnh.",
      en: "How the photo album shows: template default, 3D carousel or flip prints, and how many seconds between photos.",
    },
    section: "inv-album",
    fields: ["albumStyle", "albumSeconds"],
  },
  {
    id: "music",
    title: { vi: "Nhạc", en: "Music" },
    icon: "music",
    hint: { vi: "Trạm phát nhạc: chọn bài phát trên thiệp và cho khách gửi yêu cầu bài hát.", en: "Music station: pick the songs on the invitation and let guests request songs." },
    section: "inv-music",
    fields: ["tracks", "musicShuffle", "songRequests"],
  },
  {
    id: "dress",
    title: { vi: "Trang phục", en: "Dress code" },
    icon: "dress",
    hint: { vi: "Gợi ý trang phục và khách sạn cho khách ở xa. Không bắt buộc.", en: "Dress suggestions and a hotel for guests from far away. Optional." },
    section: "inv-dress",
    fields: ["dressCode", "dressColors", "hotelShown", "hotelName", "hotelAddress", "hotelUrl"],
  },
  {
    id: "gift",
    title: { vi: "Quà mừng", en: "Gifts" },
    icon: "gift",
    hint: { vi: "Khách quét mã QR để chuyển khoản mừng cưới. Không bắt buộc.", en: "Guests scan a QR code to send a wedding gift by bank transfer. Optional." },
    section: "inv-gift",
    fields: BANK_FIELDS,
  },
];

/** Trường không tính khi xét "đã điền" (luôn có giá trị mặc định) */
const ALWAYS_SET = new Set<WeddingFormField>(["songRequests", "musicShuffle", "eventTitle", "albumStyle", "albumSeconds", "lang", "hotelShown"]);

function stepDone(step: Step, values: Partial<Record<WeddingFormField, string>>) {
  if (step.required) return step.required.every((f) => values[f]?.trim());
  return step.fields.some((f) => !ALWAYS_SET.has(f) && values[f]?.trim());
}

const INVITE_SAMPLES = [
  "Sự hiện diện của quý khách là niềm vinh hạnh cho gia đình chúng tôi.",
  "Trân trọng kính mời quý khách đến dự bữa tiệc thân mật mừng lễ thành hôn của chúng tôi.",
  "Rất mong bạn dành chút thời gian đến chung vui cùng chúng mình trong ngày đặc biệt này!",
];
const STORY_SAMPLES = [
  "Đi qua bao ngày tháng cùng nhau, cuối cùng tụi mình cũng chọn dừng chân ở bến đỗ mang tên gia đình. Hẹn gặp bạn trong ngày vui nhất của chúng mình!",
  "Từ hai người xa lạ, chúng mình đã cùng nhau đi qua bao mùa mưa nắng. Và giờ đây, chúng mình chọn nắm tay nhau về chung một nhà.",
  "Cảm ơn bạn đã đồng hành cùng tụi mình suốt chặng đường qua. Ngày vui này sẽ trọn vẹn hơn khi có bạn!",
];
const TIMELINE_PRESETS_EN: [string, string][] = [
  ["Evening party", "17:30 Guests arrive\n18:00 Ceremony\n18:30 Dinner\n20:30 Farewell"],
  ["Lunch party", "10:30 Guests arrive\n11:00 Ceremony\n11:30 Lunch\n13:30 Farewell"],
  ["At home", "08:00 Bride's family ceremony\n09:30 Bride procession\n10:30 Groom's family ceremony\n11:30 Celebration"],
];
const INVITE_SAMPLES_EN = [
  "We would be honoured by your presence as we celebrate our wedding.",
  "Together with our families, we invite you to celebrate our marriage.",
  "We can't wait to share this special day with you!",
];
const STORY_SAMPLES_EN = [
  "After many years side by side, we have chosen to build a home together. See you on the happiest day of our lives!",
  "From two strangers to one family: thank you for walking this road with us.",
];
const TIMELINE_PRESETS: [string, string][] = [
  ["Tiệc tối", "17:30 Đón khách\n18:00 Làm lễ\n18:30 Khai tiệc\n20:30 Tiễn khách"],
  ["Tiệc trưa", "10:30 Đón khách\n11:00 Làm lễ\n11:30 Khai tiệc\n13:30 Tiễn khách"],
  ["Lễ tại nhà", "08:00 Lễ gia tiên nhà gái\n09:30 Rước dâu\n10:30 Lễ gia tiên nhà trai\n11:30 Tiệc mừng"],
];
const EVENT_TITLES = ["Lễ Thành Hôn", "Lễ Vu Quy", "Tiệc Cưới", "Lễ Báo Hỷ", "Tiệc Mừng Hôn Lễ", "Lễ Đính Hôn"];

/**
 * Form tạo/sửa thiệp theo từng bước, kèm khung xem trước thiệp thật cập nhật khi gõ.
 * Mọi bước nằm chung một <form> (bước khác chỉ bị ẩn) nên một lần bấm lưu gửi đủ dữ liệu.
 * Ô bắt buộc nằm ở bước đang ẩn mà còn trống: tự chuyển tới bước đó và báo lỗi.
 */
export function WeddingForm(
  props: Props & {
    draftKey: string;
    pickedTemplate?: boolean;
    /** Thiệp mới điền sẵn từ thiệp cũ: tên thiệp nguồn và bộ giá trị trống để "Điền mới từ đầu" */
    prefill?: { from: string; blank: WeddingFormValues };
  },
) {
  const { draftKey, pickedTemplate, prefill, ...rest } = props;
  const [startBlank, setStartBlank] = useState(false);
  const { raw, save, clear } = useFormDraft(draftKey);
  const base = JSON.stringify(rest.defaults);

  // Quyết định khôi phục nháp đúng một lần, ngay khi đọc được localStorage (undefined = chưa quyết định).
  // Thiệp mới: luôn khôi phục; sửa thiệp: chỉ khi thiệp chưa được lưu khác đi kể từ lúc bắt đầu nháp.
  const [draft, setDraft] = useState<FormDraft | null | undefined>(undefined);
  if (draft === undefined && raw !== null) {
    const d = parseDraft(raw);
    setDraft(d && (!rest.weddingId || d.base === base) && JSON.stringify({ ...rest.defaults, ...d.v }) !== base ? d : null);
  }
  const [bannerHidden, setBannerHidden] = useState(false);
  const tr = useTr();
  const defaults = startBlank
    ? prefill!.blank
    : draft
      ? { ...rest.defaults, ...draft.v, ...(pickedTemplate ? { templateId: rest.defaults.templateId } : {}) }
      : rest.defaults;

  const onDraft = useCallback((v: WeddingFormValues) => save(v, base), [save, base]);
  const onSaved = useCallback(() => {
    clear();
    setBannerHidden(true);
  }, [clear]);

  return (
    <>
      {draft && !bannerHidden && (
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="flex-1">
            <Icon name="edit" /> {tr("Đã khôi phục thông tin bạn điền dở lúc", "Restored what you were filling in at")} <b>{draftTime(draft.at)}</b>
            {rest.weddingId ? tr(" (chưa lưu vào thiệp).", " (not saved to the invitation yet).") : "."}
            {pickedTemplate && tr(" Mẫu thiệp dùng mẫu bạn vừa chọn.", " The template is the one you just picked.")}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!confirm(tr("Bỏ bản nháp và quay về thông tin ban đầu?", "Discard the draft and go back to the saved details?"))) return;
              clear();
              setDraft(null);
            }}
            className="font-semibold underline underline-offset-2"
          >
            {tr("Bỏ bản nháp", "Discard draft")}
          </button>
        </div>
      )}
      {prefill && !draft && !startBlank && !bannerHidden && (
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <span className="w-full sm:w-auto sm:flex-1">
            <Icon name="check" /> {tr("Đã điền sẵn thông tin từ thiệp", "Pre-filled with the details from")} <b>{prefill.from}</b>
            {tr(": tên, gia đình, ngày giờ, địa điểm, lời mời, tài khoản mừng cưới… Chỉ cần chọn mẫu và sửa chỗ khác.", ": names, families, date, venue, message, gift accounts… Just pick a template and change what differs.")}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!confirm(tr("Xóa thông tin điền sẵn và bắt đầu thiệp trống?", "Clear the pre-filled details and start from a blank invitation?"))) return;
              clear();
              setStartBlank(true);
            }}
            className="font-semibold underline underline-offset-2"
          >
            {tr("Điền mới từ đầu", "Start blank")}
          </button>
        </div>
      )}
      <WeddingFormInner
        key={startBlank ? "blank" : draft ? `draft-${draft.at}` : "saved"}
        {...rest}
        defaults={defaults}
        isNew={!rest.weddingId}
        onDraft={onDraft}
        onSaved={onSaved}
      />
    </>
  );
}

function draftTime(at: number) {
  const d = new Date(at);
  const loc = typeof document !== "undefined" && document.documentElement.dataset.lang === "en" ? "en-US" : "vi-VN";
  const time = d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${time} ${d.toLocaleDateString(loc)}`;
}

function WeddingFormInner({
  action,
  plan,
  prices,
  defaults: initial,
  submitLabel,
  weddingId,
  photos,
  sectionPhotos,
  groomPhotoId,
  bridePhotoId,
  library,
  ownTracks = [],
  isNew,
  onDraft,
  onSaved,
}: Props & { isNew: boolean; onDraft: (v: WeddingFormValues) => void; onSaved: () => void }) {
  const [state, formAction] = useActionState(action, {});
  const tr = useTr();
  const ui = useSiteLang();
  const v: WeddingFormValues = { ...initial, ...state.values };
  const e = state.errors ?? {};
  const limits = PLANS[plan];
  const secPhotos = parseSectionPhotos(sectionPhotos);
  // Ảnh bìa của khách (ảnh đã chọn cho Hero, không thì ảnh đầu tiên) để ảnh thu nhỏ các mẫu dùng ảnh thật
  const heroSaved = secPhotos.hero && !Array.isArray(secPhotos.hero) ? secPhotos.hero.photoId : null;
  const coverPhoto = photos?.find((p) => p.id === heroSaved) ?? photos?.[0];
  const coverThumb = coverPhoto ? photoUrl(coverPhoto.storageKey, "sm") : undefined;
  /** Khung chân dung đã chỉnh (lưu ở sectionPhotos.<side>Portrait), chỉ khi còn đúng ảnh đang gắn */
  const portraitSlot = (key: string, photoId: string | null): SectionPhotoSlot | null => {
    if (!photoId) return null;
    const saved = secPhotos[key];
    return saved && !Array.isArray(saved) && saved.photoId === photoId ? saved : { photoId };
  };
  const form = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const stepList = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = stepList.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !active || !list.clientWidth) return;
    const delta = active.getBoundingClientRect().left - list.getBoundingClientRect().left;
    if (delta < 0 || delta + active.offsetWidth > list.clientWidth) {
      list.scrollLeft += delta - (list.clientWidth - active.offsetWidth) / 2;
    }
  }, [step]);
  // Thiệp tiếng Anh / song ngữ: hiện thêm ô bản tiếng Anh cạnh lời mời, câu chuyện, tên lễ, trang phục
  const [lang, setLang] = useState<WeddingLang>(isWeddingLang(v.lang) ? v.lang : "vi");
  const en = lang !== "vi";
  const [done, setDone] = useState<boolean[]>(() => STEPS.map((s) => stepDone(s, v)));
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [photoRev, setPhotoRev] = useState(0);
  const [groomPic, setGroomPic] = useState<string | null>(groomPhotoId ?? null);
  const [bridePic, setBridePic] = useState<string | null>(bridePhotoId ?? null);
  const bumpPhotoPreview = useCallback(() => setPhotoRev((n) => n + 1), []);
  /** Chân dung: setPortrait bật/tắt, nên chỉ gọi khi đổi ảnh hoặc gỡ ảnh, không gọi khi chỉ chỉnh khung */
  const savePortrait = async (side: "groom" | "bride", next: SectionPhotoSlot | null) => {
    if (!weddingId) return;
    const current = side === "groom" ? groomPic : bridePic;
    if (!next) {
      if (current) await setPortrait(weddingId, current, side);
    } else if (next.photoId !== current) await setPortrait(weddingId, next.photoId, side);
    await setSectionPhoto(weddingId, `${side}Portrait`, next);
    (side === "groom" ? setGroomPic : setBridePic)(next?.photoId ?? null);
    bumpPhotoPreview();
  };
  /** Props của từng chỗ ảnh cố định, dùng chung cho ô ở từng bước và bảng "Tất cả ảnh trên thiệp" ở bước Album */
  /** Ô chưa chọn ảnh: nói rõ thiệp đang tự dùng ảnh nào (khớp autoPhotoIndex / Invitation.tsx), không để khách đoán */
  const autoFor = (key: string) => {
    const i = autoPhotoIndex(key, photos?.length ?? 0);
    if (i === null || !photos) {
      return {
        photo: null,
        text: key.endsWith("Portrait")
          ? tr("Chưa có ảnh nên khung chân dung này chưa hiện.", "No photo yet, so this portrait is hidden.")
          : tr("Chưa có ảnh nên phần này đang ẩn trên thiệp.", "No photo yet, so this part is hidden."),
      };
    }
    const which = i === 0 ? tr("ảnh bìa (ảnh đầu tiên trong thư viện)", "the cover (first photo in your library)") : tr(`ảnh thứ ${i + 1} trong thư viện`, `photo ${i + 1} of your library`);
    return { photo: photos[i], text: tr(`Thiệp đang tự dùng ${which}.`, `The invitation uses ${which} for now.`) };
  };
  /** Thứ tự các ô ảnh đang hiện trên khung xem trước (iframe báo về); số trên ảnh ở khung xem trước = vị trí + 1 */
  const [slotOrder, setSlotOrder] = useState<string[] | null>(null);
  const [slotFocus, setSlotFocus] = useState<SlotFocus | null>(null);
  /** Số của ô trên khung xem trước, "absent" nếu mẫu đang chọn không hiện ô này; chưa có khung xem trước thì không hiện số */
  const placementOf = (slot: string): number | "absent" | undefined => {
    if (!slotOrder) return undefined;
    const i = slotOrder.indexOf(slot);
    return i < 0 ? "absent" : i + 1;
  };
  const locate = (slot: string) => (open: boolean | null) => setSlotFocus((f) => ({ slot: open === null ? null : slot, n: (f?.n ?? 0) + 1, open: !!open }));
  const photoSlot = (key: FixedPhotoSlot) => {
    const label = tr(FIXED_PHOTO_SLOTS[key].vi, FIXED_PHOTO_SLOTS[key].en);
    const common = {
      slotKey: key,
      label,
      hint: tr(FIXED_PHOTO_SLOTS[key].hint.vi, FIXED_PHOTO_SLOTS[key].hint.en),
      auto: autoFor(key),
      placement: placementOf(key),
      onLocate: locate(key),
    };
    if (key === "groomPortrait" || key === "bridePortrait") {
      const side = key === "groomPortrait" ? "groom" : "bride";
      return { ...common, value: portraitSlot(key, side === "groom" ? groomPic : bridePic), onCustomSave: (next: SectionPhotoSlot | null) => savePortrait(side, next) };
    }
    return { ...common, value: (secPhotos[key] as SectionPhotoSlot | null) ?? null, onChange: bumpPhotoPreview };
  };
  /** Tên các lễ thêm đang có trong form (EventsEditor báo khi thêm / sửa / xóa), mỗi lễ một ô ảnh `event:<i>` */
  const [eventTitles, setEventTitles] = useState<string[]>(() => {
    try {
      const list = JSON.parse(v.extraEvents || "[]");
      return Array.isArray(list) ? list.slice(0, MAX_EXTRA_EVENTS).map((e) => String(e?.title ?? "")) : [];
    } catch {
      return [];
    }
  });
  /** Thẻ từng lễ trên thiệp (chỉ hiện khi có lễ thêm): lễ chính "event:main", lễ thêm "event:<i>" (src/lib/events.ts) */
  const eventSlots = eventTitles.length
    ? [
        { key: "event:main", title: v.eventTitle?.trim() || tr("Lễ chính", "Main ceremony") },
        ...eventTitles.map((t, i) => ({ key: `event:${i}`, title: t.trim() || tr(`Lễ thêm ${i + 1}`, `Extra ceremony ${i + 1}`) })),
      ]
    : [];
  const eventSlot = (key: string) => (secPhotos[key] as SectionPhotoSlot | null) ?? null;
  const slotCount = FIXED_SLOT_KEYS.length + eventSlots.length;
  const pickedSlots = FIXED_SLOT_KEYS.filter((k) => photoSlot(k).value).length + eventSlots.filter((e) => eventSlot(e.key)?.photoId).length;
  /** Bấm vào ảnh trong khung xem trước: mở bước Album và hộp chọn ảnh của đúng ô đó */
  const [pick, setPick] = useState<{ slot: string; n: number } | null>(null);
  const albumStep = STEPS.findIndex((s) => s.id === "album");
  const pickPhoto = useCallback(
    (slot: string) => {
      if (!weddingId) return;
      setStep(albumStep);
      if (slot === "album") {
        setTimeout(() => document.getElementById("album-photos")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
        return;
      }
      setPick((p) => ({ slot, n: (p?.n ?? 0) + 1 }));
    },
    [weddingId, albumStep],
  );
  const [date, setDate] = useState(v.eventDate);
  const [songRequests, setSongRequests] = useState(v.songRequests !== "0");
  const [hotelOn, setHotelOn] = useState(v.hotelShown === "1");
  const [musicShuffle, setMusicShuffle] = useState(v.musicShuffle === "1");
  const last = STEPS.length - 1;

  // Server báo lỗi: chuyển tới bước đầu tiên có lỗi (điều chỉnh state theo kết quả mới, không cần effect)
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    const bad = STEPS.findIndex((s) => s.fields.some((f) => state.errors?.[f]?.length));
    if (bad >= 0) setStep(bad);
  }

  /* ---------- Xem trước trực tiếp: đọc form, nén, đổi src iframe (debounce) ---------- */
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Khách đã sửa gì đó trong form: từ đó mới lưu nháp (mở form không thôi thì không) */
  const dirty = useRef(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const update = useCallback(
    (edited: boolean) => {
      if (edited) dirty.current = true;
      clearTimeout(timer.current);
      timer.current = setTimeout(async () => {
        if (!form.current) return;
        const fd = new FormData(form.current);
        const values: Partial<Record<WeddingFormField, string>> = {};
        const all = {} as WeddingFormValues;
        for (const k of WEDDING_FORM_FIELDS) {
          const val = fd.get(k);
          all[k] = typeof val === "string" ? val : "";
          if (all[k] !== "") values[k] = all[k];
        }
        setDone(STEPS.map((s) => stepDone(s, values)));
        if (dirty.current) {
          onDraft(all);
          setDraftSavedAt(Date.now());
        }
        const d = await encodeDraft(values);
        setPreviewSrc(`/preview?${weddingId ? `w=${weddingId}&` : ""}r=${photoRev}&d=${d}`);
      }, 450);
    },
    [weddingId, onDraft, photoRev],
  );
  const refresh = useCallback(() => update(true), [update]);
  /** Khung xem trước đang hiện màn mở (bước Thiết kế hoặc nút trên khung) */
  const [opening, setOpening] = useState<OpeningPlay | null>(null);
  const playOpening = useCallback((on: boolean, open?: boolean) => setOpening((cur) => (on ? { n: (cur?.n ?? 0) + 1, open } : null)), []);
  useEffect(() => {
    update(false);
    return () => clearTimeout(timer.current);
  }, [update]);

  // Lưu xong thì bỏ nháp; server báo lỗi thì giữ lại đúng những gì vừa gửi
  useEffect(() => {
    if (state.ok) onSaved();
    else if (state.values) onDraft({ ...initial, ...state.values });
  }, [state, onSaved, onDraft, initial]);

  /* ---------- Điều hướng giữa các bước ---------- */
  const stepEl = (i: number) => form.current?.querySelector<HTMLElement>(`[data-step="${i}"]`);
  /** Kiểm tra ô bắt buộc của bước đang mở trước khi sang bước sau */
  const validStep = (i: number) => {
    for (const el of stepEl(i)?.querySelectorAll<HTMLInputElement>("input, textarea, select") ?? []) {
      if (!el.checkValidity()) {
        el.reportValidity();
        return false;
      }
    }
    return true;
  };
  const go = (i: number) => {
    setOpening(null);
    setStep(Math.max(0, Math.min(last, i)));
    form.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
  };
  const next = () => validStep(step) && go(step + 1);

  // Trình duyệt chặn gửi vì ô bắt buộc ở bước đang ẩn: mở bước đó rồi hiện thông báo của trình duyệt
  const handledInvalid = useRef(0);
  const onInvalid = (ev: SyntheticEvent<HTMLFormElement>) => {
    const el = ev.target as HTMLInputElement;
    ev.preventDefault();
    if (Date.now() - handledInvalid.current < 500) return;
    handledInvalid.current = Date.now();
    const i = Number(el.closest<HTMLElement>("[data-step]")?.dataset.step);
    if (!Number.isNaN(i) && i !== step) flushSync(() => setStep(i));
    el.reportValidity();
  };

  // Enter trong ô nhập: sang bước sau thay vì gửi form
  const onKeyDown = (ev: KeyboardEvent<HTMLFormElement>) => {
    const t = ev.target as HTMLElement;
    if (ev.key !== "Enter" || t.tagName !== "INPUT" || (t as HTMLInputElement).type === "submit") return;
    ev.preventDefault();
    if (step < last) next();
  };

  /** Điền nhanh câu mẫu vào một ô */
  const fill = (name: WeddingFormField, text: string) => {
    const el = form.current?.elements.namedItem(name);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      el.value = text;
      el.focus();
      refresh();
    }
  };

  const f = (name: WeddingFormField) => ({ name, defaultValue: v[name], errors: e[name] });
  const parsedDate = parseVietnamDateTime(date);
  const doneCount = done.filter(Boolean).length;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <form
        ref={form}
        action={formAction}
        onInput={refresh}
        onChange={refresh}
        onInvalidCapture={onInvalid}
        onKeyDown={onKeyDown}
        // Thiệp mới tạo xong thì chuyển trang ngay: bỏ nháp từ lúc gửi (lỗi thì effect ở trên lưu lại)
        onSubmit={() => isNew && onSaved()}
        className="wedding-editor min-w-0 scroll-mt-20"
      >
        {/* Thanh các bước */}
        <div className="mb-2 flex items-center justify-between text-xs text-stone-500">
          <span>
            {tr("Bước", "Step")} {step + 1}/{STEPS.length}
          </span>
          <span>
            {tr(`Đã điền ${doneCount}/${STEPS.length} mục`, `${doneCount}/${STEPS.length} sections filled`)}
          </span>
        </div>
        <div className="mb-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(doneCount / STEPS.length) * 100}%` }} />
        </div>
        <select
          className="field-input mb-6 mt-3 min-h-12 text-base md:hidden"
          aria-label={tr("Chuyển đến bước", "Jump to step")}
          value={step}
          onChange={(event) => go(Number(event.target.value))}
        >
          {STEPS.map((s, i) => (
            <option key={s.id} value={i}>
              {i + 1}. {tr(s.title)}{s.fields.some((field) => e[field]?.length) ? tr(" · Có lỗi", " · Error") : done[i] ? " ✓" : ""}
            </option>
          ))}
        </select>
        <ol ref={stepList} className="-mx-1 mb-6 hidden gap-1.5 overflow-x-auto px-1 py-3 md:flex">
          {STEPS.map((s, i) => {
            const hasError = s.fields.some((fl) => e[fl]?.length);
            return (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={i === step ? "step" : undefined}
                  className={`relative flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 text-sm transition ${
                    i === step ? "bg-brand text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  <span aria-hidden>{done[i] && i !== step ? <Icon name="check" /> : <Icon name={s.icon} />}</span>
                  {tr(s.title)}
                  {!s.required && i !== 0 && i !== step && !done[i] && <span className="text-[10px] opacity-60">({tr("tùy chọn", "optional")})</span>}
                  {hasError && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-red-500" aria-label={tr("Có lỗi", "Has errors")} />}
                </button>
              </li>
            );
          })}
        </ol>

        {STEPS.map((s, i) => (
          <section key={s.id} data-step={i} hidden={i !== step}>
            <h2 className="text-xl font-semibold">
              <Icon name={s.icon} /> {tr(s.title)}
            </h2>
            <p className="mb-6 mt-1 text-sm text-stone-500">{tr(s.hint)}</p>

            {s.id === "template" && (
              <div className="space-y-8">
                <fieldset>
                  <legend className="mb-1 text-sm font-semibold">{tr("Ngôn ngữ thiệp", "Invitation language")}</legend>
                  <p className="mb-3 text-sm text-stone-500">
                    {tr(
                      "Chữ cố định trên thiệp (nút, tiêu đề, ngày giờ) tự đổi theo ngôn ngữ. Lời mời, câu chuyện, trang phục có ô tiếng Anh riêng ở các bước sau.",
                      "Fixed texts on the invitation (buttons, headings, dates) follow the language. The invitation message, story and dress code get their own English fields in the next steps.",
                    )}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {WEDDING_LANGS.map((l) => (
                      <label
                        key={l.value}
                        className="flex cursor-pointer flex-col gap-1 rounded-xl border border-stone-200 p-4 transition has-[:checked]:border-brand has-[:checked]:bg-brand/5 has-[:checked]:ring-1 has-[:checked]:ring-brand"
                      >
                        <span className="flex items-center gap-2 font-semibold">
                          <input
                            type="radio"
                            name="lang"
                            value={l.value}
                            checked={lang === l.value}
                            onChange={() => setLang(l.value)}
                            className="accent-brand"
                          />
                          {ui === "en" ? l.labelEn : l.label}
                        </span>
                        <span className="text-sm text-stone-500">{ui === "en" ? l.hintEn : l.hint}</span>
                      </label>
                    ))}
                  </div>
                  <FieldErrors errors={e.lang} />
                </fieldset>
                <TemplatePicker value={v.templateId} plan={plan} errors={e.templateId} photo={coverThumb} />
                {weddingId && photos ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SectionPhotoField weddingId={weddingId} photos={photos} {...photoSlot("hero")} />
                    <SectionPhotoField weddingId={weddingId} photos={photos} {...photoSlot("invitation")} />
                  </div>
                ) : (
                  <p className="rounded-xl bg-stone-50 p-3 text-xs text-stone-500">
                    {tr("Sau khi tạo thiệp, bạn có thể tải ảnh và chọn ảnh riêng cho từng mục tại đây.", "After creating the invitation, you can pick photos for each section here.")}
                  </p>
                )}
              </div>
            )}

            {s.id === "design" && (
              <DesignEditor
                defaultValue={v.design}
                templateId={v.templateId}
                allowed={limits.customDesign}
                upgradeHref={weddingId ? `/dashboard/${weddingId}/upgrade` : undefined}
                onChange={refresh}
                onOpening={playOpening}
              />
            )}

            {s.id === "couple" && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={tr("Tên chú rể *", "Groom's name *")} required autoComplete="off" placeholder={tr("VD: Minh Khang", "e.g. Minh Khang")} {...f("groomName")} />
                  <Field label={tr("Tên cô dâu *", "Bride's name *")} required autoComplete="off" placeholder={tr("VD: Thu Hà", "e.g. Thu Ha")} {...f("brideName")} />
                </div>
                <div>
                  <TextArea
                    label={tr("Đôi lời về hai bạn", "About the two of you")}
                    placeholder={tr("Kể ngắn về chuyện tình của hai bạn…", "A few words about your love story…")}
                    hint={tr("Ảnh chân dung cô dâu, chú rể chọn ở phần Ảnh cưới.", "Pick the bride and groom portraits under Wedding photos.")}
                    rows={4}
                    maxLength={800}
                    {...f("coupleStory")}
                  />
                  <Suggestions label={tr("Gợi ý", "Ideas")} items={STORY_SAMPLES} onPick={(t) => fill("coupleStory", t)} />
                </div>
                {weddingId && photos && (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <SectionPhotoField weddingId={weddingId} photos={photos} {...photoSlot("groomPortrait")} />
                      <SectionPhotoField weddingId={weddingId} photos={photos} {...photoSlot("bridePortrait")} />
                    </div>
                    <SectionPhotoField weddingId={weddingId} photos={photos} {...photoSlot("couple")} />
                  </div>
                )}
                <div hidden={!en}>
                  <AiTranslate from={["coupleStory"]} form={form} onDone={refresh} />
                  <TextArea
                    label={tr("Đôi lời về hai bạn (tiếng Anh)", "About the two of you (English)")}
                    placeholder="Our story in a few words…"
                    hint={tr("Bỏ trống thì thiệp tiếng Anh dùng bản tiếng Việt.", "Leave empty to use the Vietnamese text on the English invitation.")}
                    rows={4}
                    maxLength={800}
                    {...f("coupleStoryEn")}
                  />
                  <Suggestions label={tr("Gợi ý", "Ideas")} items={STORY_SAMPLES_EN} onPick={(t) => fill("coupleStoryEn", t)} />
                </div>
                <SubGroup title={tr("Gia đình hai bên", "Families")} hint={tr("Bỏ trống thì thiệp không hiện phần này.", "Leave empty to hide this part.")}>
                  <div className="grid gap-6 sm:grid-cols-2">
                    <div className="space-y-3">
                      <p className="text-sm font-semibold text-brand">{tr("Nhà trai", "Groom's family")}</p>
                      <Field label={tr("Bố (Ông)", "Father")} placeholder="Nguyễn Văn A" {...f("groomFather")} />
                      <Field label={tr("Mẹ (Bà)", "Mother")} placeholder="Trần Thị B" {...f("groomMother")} />
                      <Field label={tr("Địa chỉ tư gia", "Home address")} placeholder={tr("Số nhà, đường, phường, TP", "Street, ward, city")} {...f("groomFamilyAddress")} />
                      <Field label={tr("Link Google Maps (không bắt buộc)", "Google Maps link (optional)")} placeholder="https://maps.app.goo.gl/..." {...f("groomFamilyMapUrl")} />
                    </div>
                    <div className="space-y-3">
                      <p className="text-sm font-semibold text-brand">{tr("Nhà gái", "Bride's family")}</p>
                      <Field label={tr("Bố (Ông)", "Father")} {...f("brideFather")} />
                      <Field label={tr("Mẹ (Bà)", "Mother")} {...f("brideMother")} />
                      <Field label={tr("Địa chỉ tư gia", "Home address")} placeholder={tr("Số nhà, đường, phường, TP", "Street, ward, city")} {...f("brideFamilyAddress")} />
                      <Field label={tr("Link Google Maps (không bắt buộc)", "Google Maps link (optional)")} placeholder="https://maps.app.goo.gl/..." {...f("brideFamilyMapUrl")} />
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-stone-500">
                    {tr(
                      "Có địa chỉ tư gia thì mục Địa điểm trên thiệp hiện thêm khối \"Tư gia hai họ\" kèm nút chỉ đường (link riêng cho nhà trai / nhà gái chỉ hiện nhà bên đó).",
                      "With a home address, the Venue part of the invitation also shows \"Family homes\" with directions (a link for one side only shows that side's home).",
                    )}
                  </p>
                </SubGroup>
              </div>
            )}

            {s.id === "ceremony" && (
              <div className="space-y-6">
                <p className="-mt-2 text-sm font-semibold text-brand">{tr("Lễ chính", "Main ceremony")}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Field label={tr("Tên lễ", "Ceremony name")} list="event-titles" placeholder="Lễ Thành Hôn" {...f("eventTitle")} />
                    <datalist id="event-titles">
                      {EVENT_TITLES.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <Field
                      label={tr("Ngày giờ tổ chức *", "Date and time *")}
                      type="datetime-local"
                      required
                      onChange={(ev) => setDate(ev.target.value)}
                      {...f("eventDate")}
                    />
                    {parsedDate && !e.eventDate && (
                      <p className="mt-1 text-xs text-stone-600">
                        <span className="capitalize">{formatWeddingDate(parsedDate, ui)}</span> {tr("lúc", "at")} {formatWeddingTime(parsedDate)}
                        <br />
                        {tr("Âm lịch:", "Lunar date:")} {formatLunarDate(parsedDate)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={tr("Địa điểm *", "Venue *")} placeholder={tr("VD: Nhà hàng Hoa Sen, sảnh A", "e.g. Hoa Sen Restaurant, Hall A")} required {...f("venueName")} />
                  <Field label={tr("Địa chỉ *", "Address *")} placeholder={tr("Số nhà, đường, quận/huyện, tỉnh", "Street, district, city")} required {...f("venueAddress")} />
                </div>
                <div>
                  <Field
                    label={tr("Link Google Maps", "Google Maps link")}
                    type="url"
                    placeholder="https://maps.app.goo.gl/..."
                    hint={tr("Không bắt buộc: bỏ trống thì nút Chỉ đường tự tìm theo địa chỉ.", "Optional: if empty, the Directions button searches the address.")}
                    {...f("mapUrl")}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const fd = new FormData(form.current!);
                      const q = `${fd.get("venueName") ?? ""} ${fd.get("venueAddress") ?? ""}`.trim();
                      window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`, "_blank", "noopener");
                    }}
                    className="mt-1 text-xs font-semibold text-brand hover:underline"
                  >
                    <Icon name="search" />{" "}
                    {tr(
                      "Tìm địa điểm trên Google Maps (rồi bấm Chia sẻ → Sao chép đường liên kết, dán vào ô trên)",
                      "Find the venue on Google Maps (then Share → Copy link, and paste it above)",
                    )}
                  </button>
                </div>
                <label className="block sm:max-w-xs">
                  <span className="field-label">{tr("Lễ này dành cho", "This ceremony is for")}</span>
                  <select name="eventSide" defaultValue={v.eventSide} className="field-input">
                    {SIDES.map(([val, label]) => (
                      <option key={val} value={val}>
                        {ui === "en" ? SIDES_EN[val] : label}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-xs text-stone-500">
                    {tr(
                      "Chọn một bên khi lễ chỉ mời khách nhà trai hoặc nhà gái (gửi link riêng cho từng bên ở trang quản lý thiệp).",
                      "Pick one side when only the groom's or the bride's guests are invited (send each side its own link from the invitation page).",
                    )}
                  </span>
                  <FieldErrors errors={e.eventSide} />
                </label>
                <div>
                  <TextArea label={tr("Lời mời", "Invitation message")} placeholder={INVITE_SAMPLES[0]} rows={3} maxLength={1000} {...f("message")} />
                  <Suggestions label={tr("Gợi ý", "Ideas")} items={INVITE_SAMPLES} onPick={(t) => fill("message", t)} />
                </div>
                <div hidden={!en} className="space-y-4">
                  <AiTranslate from={["message", "eventTitle"]} form={form} onDone={refresh} />
                  <TextArea
                    label={tr("Lời mời (tiếng Anh)", "Invitation message (English)")}
                    placeholder="We would be honoured by your presence as we celebrate our wedding."
                    hint={tr("Bỏ trống thì thiệp tiếng Anh dùng bản tiếng Việt.", "Leave empty to use the Vietnamese text on the English invitation.")}
                    rows={3}
                    maxLength={1000}
                    {...f("messageEn")}
                  />
                  <Suggestions label={tr("Gợi ý", "Ideas")} items={INVITE_SAMPLES_EN} onPick={(t) => fill("messageEn", t)} />
                  <Field
                    label={tr("Tên lễ chính (tiếng Anh)", "Main ceremony name (English)")}
                    placeholder="Wedding Ceremony"
                    hint={tr(
                      "Bỏ trống thì tự dịch các tên lễ quen thuộc (Lễ Thành Hôn → Wedding ceremony, Lễ Vu Quy → Bride's family ceremony…).",
                      "Leave empty to translate common names automatically (Lễ Thành Hôn → Wedding ceremony, Lễ Vu Quy → Bride's family ceremony…).",
                    )}
                    maxLength={40}
                    {...f("eventTitleEn")}
                  />
                </div>
                <div>
                  <TextArea
                    label={tr("Lịch trình ngày cưới", "Wedding day timeline")}
                    hint={tr('Mỗi mốc một dòng, bắt đầu bằng giờ. VD: "18:00 Làm lễ"', 'One item per line, starting with the time. E.g. "18:00 Ceremony"')}
                    rows={5}
                    {...f("timeline")}
                  />
                  <Suggestions
                    label={tr("Mẫu lịch trình", "Timeline presets")}
                    items={(lang === "en" ? TIMELINE_PRESETS_EN : TIMELINE_PRESETS).map(([name]) => name)}
                    onPick={(name) => fill("timeline", [...TIMELINE_PRESETS, ...TIMELINE_PRESETS_EN].find(([n]) => n === name)![1])}
                    short
                  />
                </div>
                <SubGroup
                  title={tr("Có thêm lễ ở nơi khác, ngày khác?", "More ceremonies on other days or places?")}
                  hint={tr(
                    "VD: Lễ Vu Quy tại nhà gái ngày 14, Lễ Thành Hôn tại nhà trai ngày 15. Mỗi lễ có ngày giờ, địa điểm, bản đồ riêng và hiện trong mục Các lễ cưới trên thiệp.",
                    "E.g. the bride's family ceremony on the 14th, the wedding at the groom's home on the 15th. Each has its own date, venue and map, listed under Ceremonies on the invitation.",
                  )}
                >
                  {weddingId && photos && (
                    <div className="mb-4">
                      <SectionPhotoField weddingId={weddingId} photos={photos} {...photoSlot("countdown")} />
                    </div>
                  )}
                  <EventsEditor
                    defaultValue={v.extraEvents}
                    errors={e.extraEvents}
                    onChange={refresh}
                    weddingId={weddingId}
                    photos={photos}
                    sectionPhotos={secPhotos}
                    onEvents={setEventTitles}
                    familyAddress={(side) => {
                      const val = form.current ? new FormData(form.current).get(`${side}FamilyAddress`) : null;
                      return typeof val === "string" ? val : "";
                    }}
                  />
                </SubGroup>
              </div>
            )}

            {s.id === "album" && (
              <div className="space-y-6">
                <fieldset>
                  <legend className="mb-3 text-sm font-semibold">{tr("Kiểu album ảnh", "Album style")}</legend>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {ALBUM_STYLES.map((s) => (
                      <label
                        key={s}
                        className="flex cursor-pointer flex-col gap-1 rounded-xl border border-stone-200 p-4 transition has-[:checked]:border-brand has-[:checked]:bg-brand/5 has-[:checked]:ring-1 has-[:checked]:ring-brand"
                      >
                        <span className="flex items-center gap-2 font-semibold">
                          <input type="radio" name="albumStyle" value={s} defaultChecked={(v.albumStyle || "auto") === s} className="accent-brand" />
                          {ui === "en" ? ALBUM_STYLE_LABEL[s].titleEn : ALBUM_STYLE_LABEL[s].title}
                        </span>
                        <span className="text-sm text-stone-500">{ui === "en" ? ALBUM_STYLE_LABEL[s].hintEn : ALBUM_STYLE_LABEL[s].hint}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <label htmlFor="albumSeconds" className="mb-1 block text-sm font-semibold">
                    {tr("Tự chuyển ảnh sau", "Next photo after")}
                  </label>
                  <select
                    id="albumSeconds"
                    name="albumSeconds"
                    defaultValue={v.albumSeconds || String(ALBUM_SECONDS_DEFAULT)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 sm:w-60"
                  >
                    {ALBUM_SECONDS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec === 0 ? tr("Không tự chuyển", "Never") : tr(`${sec} giây`, `${sec} seconds`)}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-sm text-stone-500">
                    {tr(
                      "Áp dụng cho Carousel 3D và Lật ảnh (và các mẫu có sẵn carousel). Khách vuốt ngang để xem ảnh khác, chạm vào ảnh để phóng to; tự chuyển tạm dừng khi khách đang xem.",
                      "For the 3D carousel and flip prints (and templates with a built-in carousel). Guests swipe to see other photos and tap to zoom; it pauses while they look.",
                    )}
                  </p>
                  <FieldErrors errors={e.albumSeconds} />
                </div>
                {weddingId && photos && (
                  <section className="rounded-2xl border border-stone-200 p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold">{tr("Tất cả ảnh trên thiệp", "Every photo on the invitation")}</h3>
                      <span className="text-xs text-stone-500">{tr(`Đã chọn riêng ${pickedSlots}/${slotCount} chỗ`, `${pickedSlots}/${slotCount} picked`)}</span>
                    </div>
                    <p className="mt-1 text-sm text-stone-500">
                      {tr(
                        "Mỗi ô là một chỗ có ảnh trên thiệp. Số đỏ ở mỗi ô trùng với số gắn trên ảnh trong khung xem trước bên cạnh (đếm từ trên xuống); rê chuột lên ô là khung xem trước cuộn tới đúng ảnh đó. Bấm để đổi, sửa hoặc chỉnh khung; cũng có thể bấm thẳng vào ảnh trong khung xem trước. Ô gạch ngang là chỗ mẫu đang chọn không dùng.",
                        "Each box is a spot with a photo on the invitation. The red number on each box matches the number on that photo in the preview (top to bottom); hover a box and the preview scrolls to it. Tap to change, edit or reframe, or tap the photo in the preview. A dash means the current template does not use that spot.",
                      )}
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {[...FIXED_SLOT_KEYS]
                        .sort((a, b) => {
                          const pa = placementOf(a);
                          const pb = placementOf(b);
                          return (typeof pa === "number" ? pa : 999) - (typeof pb === "number" ? pb : 999);
                        })
                        .map((k) => (
                        <SectionPhotoField key={k} weddingId={weddingId} photos={photos} {...photoSlot(k)} openRequest={pick?.slot === k ? pick.n : undefined} />
                      ))}
                    </div>
                    {eventSlots.length > 0 && (
                      <>
                        <h4 className="mt-5 text-xs font-semibold text-stone-500">{tr("Ảnh từng lễ", "Ceremony photos")}</h4>
                        <div className="mt-2 grid gap-3 sm:grid-cols-2">
                          {eventSlots.map((ev) => (
                            <SectionPhotoField
                              key={ev.key}
                              weddingId={weddingId}
                              photos={photos}
                              slotKey={ev.key}
                              label={tr(`Ảnh lễ: ${ev.title}`, `Ceremony: ${ev.title}`)}
                              hint={tr("Ảnh trên thẻ của lễ này trong mục Các lễ cưới", "The photo on this ceremony's card under Ceremonies")}
                              auto={autoFor(ev.key)}
                              value={eventSlot(ev.key)}
                              onChange={bumpPhotoPreview}
                              openRequest={pick?.slot === ev.key ? pick.n : undefined}
                              placement={placementOf(ev.key)}
                              onLocate={locate(ev.key)}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </section>
                )}
                {weddingId && photos ? (
                  <div id="album-photos" className="scroll-mt-4">
                  <SectionGalleryField
                    weddingId={weddingId}
                    slotKey="album"
                    photos={photos}
                    initialSlots={Array.isArray(secPhotos.album) ? (secPhotos.album as SectionPhotoSlot[]) : null}
                    onChange={bumpPhotoPreview}
                  />
                  </div>
                ) : (
                  <p className="rounded-xl bg-stone-50 p-4 text-sm text-stone-600">
                    {tr("Ảnh trong album lấy từ phần", "Album photos come from")} <b>{tr("Ảnh cưới", "Wedding photos")}</b>{" "}
                    {tr("ở trang quản lý thiệp (cần ít nhất 2 ảnh).", "on the invitation page (at least 2 photos).")}
                  </p>
                )}
              </div>
            )}

            {s.id === "music" && (
              <div className="space-y-6">
                <MusicPicker
                  weddingId={weddingId}
                  library={library}
                  ownTracks={ownTracks}
                  defaultValue={v.tracks}
                  maxTracks={limits.maxTracks}
                  upgradeHint={nextPlanFor(plan, "maxTracks") ? limitMessage(prices, plan, "maxTracks", "playlist", ui) : undefined}
                  errors={e.tracks}
                  onChange={refresh}
                />
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-4">
                  <input type="hidden" name="musicShuffle" value={musicShuffle ? "1" : "0"} />
                  <input
                    type="checkbox"
                    checked={musicShuffle}
                    onChange={(ev) => setMusicShuffle(ev.target.checked)}
                    className="mt-1 h-4 w-4 accent-brand"
                  />
                  <span>
                    <span className="block font-semibold"><Icon name="shuffle" /> {tr("Phát ngẫu nhiên mỗi lần mở thiệp", "Shuffle every time the invitation opens")}</span>
                    <span className="block text-sm text-stone-500">
                      {tr(
                        "Mỗi lần khách mở thiệp, thứ tự bài được xáo lại nên bài phát đầu tiên sẽ khác nhau. Tắt nếu bạn muốn luôn phát bài đầu danh sách trước.",
                        "Each time a guest opens the invitation the order is shuffled, so the first song changes. Turn it off to always start with the first song.",
                      )}
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-4">
                  <input type="hidden" name="songRequests" value={songRequests ? "1" : "0"} />
                  <input
                    type="checkbox"
                    checked={songRequests}
                    onChange={(ev) => {
                      setSongRequests(ev.target.checked);
                      refresh();
                    }}
                    className="mt-1 h-4 w-4 accent-brand"
                  />
                  <span>
                    <span className="block font-semibold">{tr("Cho khách gửi yêu cầu bài hát", "Let guests request songs")}</span>
                    <span className="block text-sm text-stone-500">
                      {tr(
                        "Khách gửi tên bài muốn nghe kèm lời nhắn. Bạn xem danh sách ở trang quản lý thiệp để gửi ban nhạc/DJ.",
                        "Guests send the song they want with a message. You see the list on the invitation page to pass to the band or DJ.",
                      )}
                    </span>
                  </span>
                </label>
              </div>
            )}

            {s.id === "dress" && (
              <div className="space-y-5">
                <Field label="Dress code" placeholder={tr("VD: Tông màu pastel, trắng, kem", "e.g. Pastel tones, white, cream")} {...f("dressCode")} />
                <div hidden={!en}>
                  <AiTranslate from={["dressCode"]} form={form} onDone={refresh} />
                  <Field label={tr("Dress code (tiếng Anh)", "Dress code (English)")} placeholder="E.g. Pastel tones, white, cream" maxLength={200} {...f("dressCodeEn")} />
                </div>
                <DressColors defaultValue={v.dressColors} onChange={refresh} />
                <div className="space-y-3 border-t border-stone-200 pt-5">
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-4">
                    <input type="hidden" name="hotelShown" value={hotelOn ? "1" : "0"} />
                    <input
                      type="checkbox"
                      checked={hotelOn}
                      onChange={(ev) => {
                        setHotelOn(ev.target.checked);
                        refresh();
                      }}
                      className="mt-1 h-4 w-4 accent-brand"
                    />
                    <span>
                      <span className="block font-semibold">{tr("Gợi ý khách sạn / nhà nghỉ cho khách ở xa", "Recommend a hotel for guests from far away")}</span>
                      <span className="block text-sm text-stone-500">
                        {tr(
                          "Chỉ bật khi có khách ở xa cần nghỉ lại. Tắt thì thiệp ẩn mục này, thông tin đã nhập vẫn được giữ.",
                          "Turn on only if guests travel from far away. Off hides it from the invitation; what you typed is kept.",
                        )}
                      </span>
                    </span>
                  </label>
                  <div hidden={!hotelOn} className="space-y-3">
                    <Field label={tr("Tên khách sạn / nhà nghỉ", "Hotel name")} placeholder={tr("VD: Khách sạn Hoa Sen", "e.g. Hoa Sen Hotel")} {...f("hotelName")} />
                    <Field
                      label={tr("Địa chỉ / ghi chú", "Address / note")}
                      placeholder={tr("VD: Cách nhà hàng 5 phút, báo tên cô dâu để được giá ưu đãi", "e.g. 5 minutes from the venue, mention the bride's name for a discount")}
                      {...f("hotelAddress")}
                    />
                    <Field label={tr("Link đặt phòng hoặc bản đồ", "Booking or map link")} placeholder="https://..." {...f("hotelUrl")} />
                  </div>
                </div>
              </div>
            )}

            {s.id === "gift" && (
              <div>
                {!limits.giftBox && (
                  <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    {tr(
                      "Hộp quà mừng là tính năng Premium. Bạn có thể điền trước, hộp quà sẽ hiện trên thiệp sau khi nâng cấp.",
                      "The gift box is a Premium feature. You can fill it in now; it shows on the invitation after you upgrade.",
                    )}
                  </p>
                )}
                <div className="grid gap-6 sm:grid-cols-2">
                  {(["groom", "bride"] as const).map((side) => (
                    <div key={side} className="space-y-3">
                      <p className="text-sm font-semibold text-brand">{side === "groom" ? tr("Chú rể", "Groom") : tr("Cô dâu", "Bride")}</p>
                      <QrCropUploader
                        side={side}
                        defaultKey={v[`${side}QrKey`]}
                        onChange={refresh}
                        onDetected={(info) => {
                          const binEl = form.current?.elements.namedItem(`${side}BankBin`);
                          if (info.bankBin && binEl instanceof HTMLSelectElement && !binEl.value) {
                            binEl.value = info.bankBin;
                          }
                          const accEl = form.current?.elements.namedItem(`${side}BankAccount`);
                          if (info.bankAccount && accEl instanceof HTMLInputElement && !accEl.value) {
                            accEl.value = info.bankAccount;
                          }
                          const holderEl = form.current?.elements.namedItem(`${side}BankHolder`);
                          if (info.bankHolder && holderEl instanceof HTMLInputElement && !holderEl.value) {
                            holderEl.value = info.bankHolder;
                          }
                        }}
                      />
                      <label className="block">
                        <span className="field-label">{tr("Ngân hàng", "Bank")}</span>
                        <select
                          name={`${side}BankBin`}
                          defaultValue={v[`${side}BankBin`]}
                          className="field-input"
                          aria-invalid={!!e[`${side}BankBin`]?.length}
                        >
                          <option value="">{tr("-- Không dùng --", "-- None --")}</option>
                          {BANKS.map((b) => (
                            <option key={b.bin} value={b.bin}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                        <FieldErrors errors={e[`${side}BankBin`]} />
                      </label>
                      <Field label={tr("Số tài khoản", "Account number")} inputMode="numeric" {...f(`${side}BankAccount`)} />
                      <Field label={tr("Tên chủ tài khoản", "Account holder")} placeholder="NGUYEN VAN A" style={{ textTransform: "uppercase" }} {...f(`${side}BankHolder`)} />
                    </div>
                  ))}
                </div>
                {weddingId && photos && (
                  <div className="mt-5">
                    <SectionPhotoField weddingId={weddingId} photos={photos} {...photoSlot("gift")} />
                  </div>
                )}
              </div>
            )}
          </section>
        ))}

        {/* Thanh bước dưới đáy: một hàng gọn trên điện thoại (không che nội dung), chừa vùng an toàn của iPhone */}
        <div
          className="editor-actions sticky bottom-0 z-10 -mx-6 mt-10 border-t border-stone-200 bg-white/95 px-4 pt-3 backdrop-blur sm:px-6 sm:pt-4"
          style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}
        >
          <div className="flex items-center gap-2 sm:gap-3">
            {step > 0 ? (
              <button type="button" onClick={() => go(step - 1)} className="btn-secondary shrink-0 px-3.5 sm:px-5" aria-label={tr("Quay lại bước trước", "Previous step")}>
                <Icon name="arrowLeft" /><span className="hidden sm:inline"> {tr("Quay lại", "Back")}</span>
              </button>
            ) : (
              <Link href="/dashboard" className="shrink-0 px-1 text-sm font-semibold text-stone-600">
                {tr("Hủy", "Cancel")}
              </Link>
            )}
            {step < last && (
              <button type="button" onClick={next} className="btn-secondary min-w-0 flex-1 truncate px-3 sm:flex-none sm:px-5">
                <span className="truncate">
                  {/* Điện thoại hẹp: bỏ chữ "Tiếp:" để tên bước kế tiếp không bị cắt */}
                  <span className="max-[419px]:hidden">{tr("Tiếp:", "Next:")} </span>
                  {tr(STEPS[step + 1].title)} <Icon name="arrowRight" />
                </span>
              </button>
            )}
            {draftSavedAt && !state.ok && (
              <span className="ml-auto hidden text-xs text-stone-500 sm:inline" title={tr("Lưu trên trình duyệt này; bấm nút bên cạnh để lưu vào thiệp", "Saved in this browser; press the button beside it to save to the invitation")}>
                <Icon name="check" /> {tr("Đã lưu nháp", "Draft saved")} {draftTime(draftSavedAt)}
              </span>
            )}
            <SubmitButton className={`shrink-0 px-4 sm:px-6 ${step < last ? "" : "ml-auto"} ${draftSavedAt && !state.ok ? "" : "sm:ml-auto"}`}>{submitLabel}</SubmitButton>
          </div>
          {draftSavedAt && !state.ok && <p className="mt-1.5 text-center text-[11px] text-stone-500 sm:hidden"><Icon name="check" /> {tr("Đã lưu nháp", "Draft saved")} {draftTime(draftSavedAt)}</p>}
          {state.message && (
            <div className="mt-2 w-full">
              <FormMessage message={state.message} ok={state.ok} />
            </div>
          )}
        </div>
      </form>

      <LivePreview
        src={previewSrc}
        opening={opening}
        onPlayOpening={playOpening}
        section={STEPS[step].section}
        onPickPhoto={weddingId ? pickPhoto : undefined}
        onSlots={weddingId ? setSlotOrder : undefined}
        focus={slotFocus}
      />
    </div>
  );
}

/** Nút điền nhanh câu mẫu */
function Suggestions({ label, items, onPick, short }: { label: string; items: string[]; onPick: (t: string) => void; short?: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-stone-500">{label}:</span>
      {items.map((t, i) => (
        <button
          key={t}
          type="button"
          onClick={() => onPick(t)}
          title={t}
          className="max-w-[16rem] truncate rounded-full bg-stone-100 px-2.5 py-1 text-xs text-stone-700 hover:bg-brand/10 hover:text-brand"
        >
          {short ? t : `${i + 1}. ${t}`}
        </button>
      ))}
    </div>
  );
}

function SubGroup({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-stone-200 p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {hint && <p className="mb-3 text-xs text-stone-500">{hint}</p>}
      {children}
    </fieldset>
  );
}

const PALETTES: [L, string[]][] = [
  [{ vi: "Pastel", en: "Pastel" }, ["#f8d7da", "#fde2c8", "#d8e8d0", "#d6e4f0"]],
  [{ vi: "Trắng – be", en: "White – beige" }, ["#ffffff", "#f5efe2", "#e6d5b8", "#c8b08a"]],
  [{ vi: "Xanh rêu", en: "Moss green" }, ["#f5efe2", "#a8c2a5", "#6d7650", "#3f4a2f"]],
  [{ vi: "Đỏ – vàng", en: "Red – gold" }, ["#b3122e", "#e8b04a", "#f6e7c1", "#7a0f1f"]],
  [{ vi: "Đen – trắng", en: "Black – white" }, ["#111111", "#ffffff", "#9ca3af"]],
];

/** Chọn tối đa 6 màu trang phục; gửi lên dạng "#111111,#a8c2a5" */
function DressColors({ defaultValue, onChange }: { defaultValue: string; onChange: () => void }) {
  const [colors, setColors] = useState(() => defaultValue.split(",").filter(Boolean));
  const tr = useTr();
  const set = (next: string[]) => {
    setColors(next);
    onChange(); // debounce trong form cha: đọc input ẩn sau khi đã render giá trị mới
  };
  return (
    <div>
      <span className="field-label">{tr("Bảng màu trang phục", "Dress colors")}</span>
      <input type="hidden" name="dressColors" value={colors.join(",")} />
      <div className="flex flex-wrap items-center gap-2">
        {colors.map((c, i) => (
          <span key={i} className="relative">
            <input
              type="color"
              value={c}
              onChange={(e) => set(colors.map((x, j) => (j === i ? e.target.value : x)))}
              className="h-10 w-10 cursor-pointer rounded-full border border-stone-300 p-0.5"
              aria-label={tr(`Màu ${i + 1}`, `Color ${i + 1}`)}
            />
            <button
              type="button"
              onClick={() => set(colors.filter((_, j) => j !== i))}
              className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-stone-700 text-[10px] leading-4 text-white"
              aria-label={tr("Bỏ màu", "Remove color")}
            >
              ×
            </button>
          </span>
        ))}
        {colors.length < 6 && (
          <button
            type="button"
            onClick={() => set([...colors, "#a8c2a5"])}
            className="h-10 rounded-full border border-dashed border-stone-400 px-3 text-sm text-stone-600 hover:border-brand hover:text-brand"
          >
            + {tr("Thêm màu", "Add color")}
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-stone-500">{tr("Bảng màu gợi ý:", "Suggested palettes:")}</span>
        {PALETTES.map(([name, list]) => (
          <button
            key={name.vi}
            type="button"
            onClick={() => set(list)}
            className="flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-xs text-stone-700 hover:bg-stone-200"
          >
            <span className="flex -space-x-1">
              {list.map((c) => (
                <span key={c} className="h-3 w-3 rounded-full ring-1 ring-white" style={{ background: c }} />
              ))}
            </span>
            {tr(name)}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * "Dịch bằng AI": đọc các ô tiếng Việt của bước này, điền bản dịch vào ô tiếng Anh tương ứng (/api/ai/dich, kind "wedding").
 * Chỉ điền ô tiếng Anh còn trống; ô nào cũng đã có chữ thì hỏi trước khi ghi đè. Ẩn khi admin chưa bật Trợ lý AI.
 */
function AiTranslate({ from, form, onDone }: { from: WeddingEnSource[]; form: RefObject<HTMLFormElement | null>; onDone: () => void }) {
  const on = useAiEnabled();
  const tr = useTr();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!on) return null;

  const input = (name: string) => {
    const el = form.current?.elements.namedItem(name);
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : null;
  };
  const pairs = WEDDING_EN_PAIRS.filter(([vi]) => from.includes(vi));

  const run = async () => {
    const fields = Object.fromEntries(pairs.map(([vi]) => [vi, input(vi)?.value.trim() ?? ""]).filter(([, v]) => v));
    if (!Object.keys(fields).length) return setMsg({ ok: false, text: tr("Điền chữ tiếng Việt trước đã", "Fill in the Vietnamese text first") });
    const targets = pairs.filter(([vi]) => fields[vi]).map(([, en]) => en);
    const empty = targets.filter((en) => !input(en)?.value.trim());
    const overwrite = !empty.length;
    if (overwrite && !window.confirm(tr("Các ô tiếng Anh đã có chữ. Dịch lại và ghi đè?", "The English fields already have text. Translate again and overwrite?"))) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/ai/dich", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "wedding", fields }) });
      const j = (await r.json().catch(() => ({}))) as { fields?: Record<string, string>; error?: string };
      if (!r.ok || !j.fields) throw new Error(j.error || tr("Không dịch được, thử lại sau", "Could not translate, try again later"));
      let n = 0;
      for (const en of overwrite ? targets : empty) {
        const el = input(en);
        const v = j.fields[en];
        if (el && v) {
          el.value = v.slice(0, el.maxLength > 0 ? el.maxLength : 1000);
          n++;
        }
      }
      onDone();
      setMsg({ ok: true, text: n ? tr(`Đã điền ${n} ô tiếng Anh, bạn đọc lại và sửa nếu cần`, `Filled ${n} English fields, read them over and edit if needed`) : tr("Không có ô nào cần điền", "Nothing to fill in") });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : tr("Không dịch được, thử lại sau", "Could not translate, try again later") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-600 transition hover:bg-rose-100 disabled:opacity-60"
      >
        <Icon name="translate" /> {busy ? tr("Đang dịch…", "Translating…") : tr("Dịch sang tiếng Anh bằng AI", "Translate to English with AI")}
      </button>
      {msg && <span className={msg.ok ? "text-emerald-700" : "text-red-600"}>{msg.text}</span>}
    </p>
  );
}
