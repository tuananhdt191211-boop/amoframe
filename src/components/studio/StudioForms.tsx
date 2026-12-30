"use client";

import { useActionState, useState } from "react";
import {
  createStudioAlbum,
  saveCreatorProfile,
  updateAlbumVisibility,
  type StudioActionState,
} from "@/app/actions/studio";
import { Field, FieldErrors, FormMessage, SubmitButton, TextArea } from "@/components/ui";
import { SPECIALTIES_BY_ROLE, type StudioRole } from "@/lib/studio-tags";
import { LINK_KINDS, LINK_META } from "@/lib/studio-links";
import { EXPIRY_BANNER_DAYS, EXPIRY_MAX_DAYS, EXPIRY_PRESETS, dayFromNow } from "@/lib/studio-expiry";
import { SocialIcon } from "./SocialLinks";
import { Icon, type IconName } from "@/components/MenuIcon";
import type { L } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

type Visibility = "PUBLIC" | "PASSCODE" | "PRIVATE";

/** "Ảnh cưới Đà Lạt" -> "anh-cuoi-da-lat" (bản cho trình duyệt; src/lib/slug.ts dùng node:crypto nên không import được) */
export function toSlug(text: string, max = 60) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");
}

/** Như toSlug nhưng giữ dấu gạch cuối để người dùng gõ tiếp được "anh-cuoi-…" */
function slugInput(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-/, "")
    .slice(0, 60);
}

const VISIBILITY_OPTIONS: { value: Visibility; icon: IconName; label: L; hint: L }[] = [
  { value: "PUBLIC", icon: "domain", label: { vi: "Công khai", en: "Public" }, hint: { vi: "Ai cũng xem được, hiện trên trang cá nhân và Khám phá", en: "Anyone can see it, shown on your page and on Explore" } },
  { value: "PASSCODE", icon: "key", label: { vi: "Khóa PIN", en: "PIN locked" }, hint: { vi: "Gửi link + mã PIN cho khách để trả ảnh", en: "Send the link + PIN to deliver photos to clients" } },
  { value: "PRIVATE", icon: "lock", label: { vi: "Riêng tư", en: "Private" }, hint: { vi: "Chỉ bạn xem được", en: "Only you can see it" } },
];

function VisibilityPicker({ value, onChange }: { value: Visibility; onChange: (v: Visibility) => void }) {
  const tr = useTr();
  return (
    // Xếp theo độ rộng khung chứa (container query): hẹp thì mỗi lựa chọn một hàng ngang, rộng thì ba cột
    <fieldset className="@container">
      <legend className="field-label">{tr("Ai được xem album?", "Who can see the album?")}</legend>
      <div className="grid gap-2 @xl:grid-cols-3">
        {VISIBILITY_OPTIONS.map((o) => {
          const on = value === o.value;
          return (
            <label
              key={o.value}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-rose-300 @xl:flex-col @xl:gap-2 ${
                on ? "border-rose-400 bg-rose-50/70 ring-1 ring-rose-400" : "border-stone-200 bg-white hover:border-stone-300"
              }`}
            >
              <input type="radio" name="visibility" value={o.value} checked={on} onChange={() => onChange(o.value)} className="sr-only" />
              <span className={`grid size-9 shrink-0 place-items-center rounded-full text-base ${on ? "bg-rose-500 text-white" : "bg-stone-100 text-stone-600"}`}>
                <Icon name={o.icon} />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{tr(o.label)}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-stone-500">{tr(o.hint)}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Toggle({ name, label, hint, defaultChecked }: { name: string; label: string; hint?: string; defaultChecked?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-stone-200 bg-white p-3 text-sm transition hover:border-stone-300 has-[:checked]:border-rose-300 has-[:checked]:bg-rose-50/50">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 shrink-0 accent-rose-500" />
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-stone-500">{hint}</span>}
      </span>
    </label>
  );
}

type ProfileInput = {
  username: string;
  displayName: string;
  role: StudioRole;
  bio: string | null;
  contactZalo: string | null;
  location: string | null;
  websiteUrl: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  specialties: string[];
  isPublic: boolean;
  /** Quản trị viên đã ẩn hồ sơ vì vi phạm: không tự công khai lại được */
  adminHidden?: boolean;
} | null;

const ROLE_CARDS: { role: StudioRole; icon: IconName; title: L; desc: L }[] = [
  { role: "PHOTOGRAPHER", icon: "camera", title: { vi: "Nhiếp ảnh gia", en: "Photographer" }, desc: { vi: "Khoe ảnh, mở album trả ảnh cho khách, bán bản gốc", en: "Show your photos, deliver albums to clients, sell originals" } },
  { role: "ARTIST", icon: "palette", title: { vi: "Họa sĩ", en: "Artist" }, desc: { vi: "Khoe tranh, nhận đặt vẽ, ký họa tiệc cưới, thiết kế thiệp", en: "Show your paintings, take commissions, live wedding sketches, card design" } },
  { role: "CLIENT", icon: "handshake", title: { vi: "Khách hàng", en: "Client" }, desc: { vi: "Đăng nhu cầu để thợ chụp, họa sĩ tìm đến bạn", en: "Post what you need so photographers and artists find you" } },
];

/** Gợi ý theo vai trò cho ô giới thiệu và tiêu đề nhóm thẻ */
const ROLE_COPY: Record<StudioRole, { tags: L; tagsHint: L; bio: L; bioPlaceholder: L }> = {
  PHOTOGRAPHER: {
    tags: { vi: "Chuyên môn", en: "Specialties" },
    tagsHint: { vi: "Khách lọc theo các thẻ này ở trang Khám phá.", en: "Clients filter by these tags on Explore." },
    bio: { vi: "Giới thiệu (phong cách, kinh nghiệm, gói chụp, bảng giá…)", en: "About (style, experience, packages, prices…)" },
    bioPlaceholder: {
      vi: "Mình là nhiếp ảnh gia cưới 6 năm kinh nghiệm, phong cách tự nhiên, ánh sáng mềm. Gói phóng sự cưới từ…",
      en: "I am a wedding photographer with 6 years of experience, natural style, soft light. Reportage packages from…",
    },
  },
  ARTIST: {
    tags: { vi: "Chuyên môn", en: "Specialties" },
    tagsHint: { vi: "Khách lọc theo các thẻ này ở trang Khám phá.", en: "Clients filter by these tags on Explore." },
    bio: { vi: "Giới thiệu (chất liệu, phong cách, thời gian hoàn thành, giá…)", en: "About (medium, style, turnaround, prices…)" },
    bioPlaceholder: {
      vi: "Mình vẽ chân dung màu nước và ký họa trực tiếp tại tiệc cưới, hoàn thành tranh trong 7 ngày…",
      en: "I paint watercolor portraits and sketch live at wedding parties, finished within 7 days…",
    },
  },
  CLIENT: {
    tags: { vi: "Bạn đang cần", en: "You are looking for" },
    tagsHint: { vi: "Thợ chụp và họa sĩ xem nhu cầu này ở mục “Khách tìm thợ”.", en: "Photographers and artists see this under “Client requests”." },
    bio: { vi: "Mô tả nhu cầu (ngày cưới, địa điểm, phong cách thích, ngân sách…)", en: "Describe what you need (wedding date, place, style, budget…)" },
    bioPlaceholder: {
      vi: "Bọn mình cưới tháng 12/2027 ở Đà Nẵng, cần thợ chụp phóng sự cả ngày, thích màu phim, ngân sách khoảng…",
      en: "We are getting married in December 2027 in Da Nang and need a full-day reportage photographer, film colors, budget around…",
    },
  },
};

function FormSection({ step, title, hint, children }: { step: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-stone-200/80 bg-white p-4 sm:p-5">
      <h3 className="flex items-center gap-2.5 font-bold text-stone-900">
        <span className="grid h-7 w-7 shrink-0 place-content-center rounded-full bg-gradient-to-br from-rose-500 to-orange-400 text-xs text-white">{step}</span>
        {title}
      </h3>
      {hint && <p className="ml-[2.375rem] mt-0.5 text-xs text-stone-500">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/**
 * Tạo / sửa hồ sơ (username là đường dẫn /studio/{username}), chia 5 phần đánh số.
 * Thẻ chuyên môn đổi ngay theo vai trò đang chọn; thẻ đã tick của từng vai trò được giữ lại nếu đổi qua đổi lại.
 */
export function StudioProfileForm({ profile, suggestedName }: { profile: ProfileInput; suggestedName?: string }) {
  const [state, action] = useActionState<StudioActionState, FormData>(saveCreatorProfile, {});
  const tr = useTr();
  const v = state.values;
  const errors = state.fieldErrors ?? {};
  const savedRole = (v?.role ?? profile?.role ?? "PHOTOGRAPHER") as StudioRole;
  const [role, setRole] = useState<StudioRole>(savedRole);
  const [tags, setTags] = useState<Set<string>>(() => new Set(v ? v.specialties.split(",").filter(Boolean) : (profile?.specialties ?? [])));
  const isPublic = v ? v.isPublic === "on" : (profile?.isPublic ?? true);
  const copy = ROLE_COPY[role];
  const roleTags = SPECIALTIES_BY_ROLE[role];
  const picked = roleTags.filter((t) => tags.has(t.value)).length;

  const toggleTag = (value: string) =>
    setTags((cur) => {
      const next = new Set(cur);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });

  return (
    <form action={action} className="space-y-4">
      <FormSection step={1} title={tr("Bạn là ai?", "Who are you?")}>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={tr("Vai trò", "Role")}>
          {ROLE_CARDS.map((c) => (
            <label key={c.role} className="cursor-pointer">
              <input type="radio" name="role" value={c.role} checked={role === c.role} onChange={() => setRole(c.role)} className="peer sr-only" />
              <span className="flex h-full gap-3 rounded-2xl border-2 border-stone-200 bg-white p-3 transition hover:border-rose-200 peer-checked:border-rose-400 peer-checked:bg-rose-50/60 peer-focus-visible:ring-2 peer-focus-visible:ring-rose-300 sm:flex-col sm:gap-1.5">
                <span className="text-2xl leading-none text-rose-600"><Icon name={c.icon} /></span>
                <span>
                  <span className="block font-semibold text-stone-900">{tr(c.title)}</span>
                  <span className="block text-xs leading-snug text-stone-500">{tr(c.desc)}</span>
                </span>
              </span>
            </label>
          ))}
        </div>
        <FieldErrors errors={errors.role} />
      </FormSection>

      <FormSection step={2} title={tr("Thông tin cơ bản", "Basics")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={tr("Tên hiển thị", "Display name")}
            name="displayName"
            required
            maxLength={60}
            defaultValue={v?.displayName ?? profile?.displayName ?? suggestedName ?? ""}
            errors={errors.displayName}
          />
          <label className="block">
            <span className="field-label">{tr("Đường dẫn trang cá nhân", "Page address")}</span>
            <span className="flex items-center overflow-hidden rounded-xl">
              <span className="shrink-0 pr-1 text-sm text-stone-500">/studio/</span>
              <input
                name="username"
                required
                minLength={3}
                maxLength={30}
                pattern="[a-z0-9\-]+"
                defaultValue={v?.username ?? profile?.username ?? (suggestedName ? toSlug(suggestedName, 30) : "")}
                className="field-input"
                aria-invalid={!!errors.username?.length}
              />
            </span>
            <FieldErrors errors={errors.username} />
          </label>
          <Field
            label={role === "CLIENT" ? tr("Khu vực của bạn", "Your area") : tr("Khu vực hoạt động", "Where you work")}
            name="location"
            maxLength={80}
            placeholder={role === "CLIENT" ? tr("Đà Nẵng", "Da Nang") : tr("Hà Nội · nhận chụp toàn quốc", "Hanoi · nationwide")}
            defaultValue={v?.location ?? profile?.location ?? ""}
            errors={errors.location}
          />
          <Field
            label={tr("Số Zalo liên hệ", "Zalo number")}
            name="contactZalo"
            inputMode="tel"
            maxLength={20}
            placeholder="09xx xxx xxx"
            defaultValue={v?.contactZalo ?? profile?.contactZalo ?? ""}
            errors={errors.contactZalo}
          />
        </div>
      </FormSection>

      <FormSection step={3} title={`${tr(copy.tags)} & ${tr("giới thiệu", "about")}`} hint={tr(copy.tagsHint)}>
        <fieldset>
          <legend className="field-label">
            {tr(copy.tags)} <span className="font-normal text-stone-500">· {tr("đã chọn", "selected")} {picked}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {roleTags.map((t) => {
              const on = tags.has(t.value);
              return (
                <button
                  key={t.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleTag(t.value)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                    on ? "border-transparent bg-gradient-to-r from-rose-500 to-orange-400 text-white shadow-sm" : "border-stone-200 bg-white text-stone-600 hover:border-rose-300 hover:text-rose-600"
                  }`}
                >
                  {on ? "✓ " : "+ "}
                  {tr(t.label, t.en)}
                </button>
              );
            })}
          </div>
          {/* Chỉ gửi thẻ của vai trò đang chọn */}
          {roleTags.filter((t) => tags.has(t.value)).map((t) => (
            <input key={t.value} type="hidden" name="specialties" value={t.value} />
          ))}
        </fieldset>
        <TextArea
          label={tr(copy.bio)}
          name="bio"
          rows={6}
          maxLength={1500}
          placeholder={tr(copy.bioPlaceholder)}
          defaultValue={v?.bio ?? profile?.bio ?? ""}
          errors={errors.bio}
        />
      </FormSection>

      <FormSection
        step={4}
        title={tr("Liên kết cá nhân", "Your links")}
        hint={tr("Hiện thành nút trên trang của bạn. Với Instagram / TikTok chỉ cần gõ @tên tài khoản.", "Shown as buttons on your page. For Instagram / TikTok just type @username.")}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {LINK_KINDS.map((k) => {
            const m = LINK_META[k];
            const field = m.field as "websiteUrl" | "instagramUrl" | "facebookUrl" | "tiktokUrl";
            return (
              <label key={k} className="block">
                <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-stone-600">
                  <SocialIcon kind={k} className="h-4 w-4" /> {m.label}
                </span>
                <input
                  name={field}
                  maxLength={300}
                  placeholder={tr(m.placeholder, m.placeholderEn)}
                  defaultValue={v?.[field] ?? profile?.[field] ?? ""}
                  className="field-input text-sm"
                  aria-invalid={!!errors[field]?.length}
                  autoComplete="url"
                  inputMode="url"
                />
                <FieldErrors errors={errors[field]} />
              </label>
            );
          })}
        </div>
      </FormSection>

      <FormSection step={5} title={tr("Hiển thị", "Visibility")}>
        <Toggle
          name="isPublic"
          label={tr("Công khai trang cá nhân", "Public page")}
          hint={
            role === "CLIENT"
              ? tr("Bật để thợ chụp, họa sĩ thấy nhu cầu của bạn ở mục “Khách tìm thợ”.", "Turn on so photographers and artists see your request under “Client requests”.")
              : tr("Tắt thì chỉ bạn xem được trang /studio của mình; album PIN vẫn trả khách được.", "When off, only you can see your /studio page; PIN albums still work for clients.")
          }
          defaultChecked={isPublic}
        />
        {profile?.adminHidden && (
          <p className="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {tr(
              "Trang của bạn đang bị quản trị viên tạm ẩn nên chưa công khai lại được. Liên hệ hỗ trợ để biết lý do.",
              "Your page has been hidden by an administrator and cannot be made public. Contact support to learn why.",
            )}
          </p>
        )}
      </FormSection>

      {/* Thanh lưu dính đáy màn hình để không phải cuộn tìm nút */}
      <div className="above-tabbar sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-stone-200 bg-white/90 p-2 shadow-lg backdrop-blur sm:gap-3 sm:p-3">
        {(state.ok || state.error) && (
          <div className="mr-auto min-w-0 px-1">
            <FormMessage message={state.ok ? tr("Đã lưu hồ sơ.", "Profile saved.") : state.error} ok={state.ok} />
          </div>
        )}
        <SubmitButton className="w-full sm:w-auto">{profile ? tr("Lưu hồ sơ", "Save profile") : role === "CLIENT" ? tr("Tạo hồ sơ khách hàng", "Create client profile") : tr("Tạo Studio", "Create Studio")}</SubmitButton>
      </div>
    </form>
  );
}

/** Tạo album: slug tự sinh từ tên (không dấu) cho tới khi người dùng tự sửa slug */
export function CreateAlbumForm() {
  const [state, action] = useActionState<StudioActionState, FormData>(createStudioAlbum, {});
  const tr = useTr();
  const errors = state.fieldErrors ?? {};
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>("PRIVATE");

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={tr("Tên album", "Album title")}
          name="title"
          required
          maxLength={80}
          placeholder={tr("Ảnh cưới Minh & Lan", "Minh & Lan wedding")}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (!slugEdited) setSlug(toSlug(e.target.value));
          }}
          errors={errors.title}
        />
        <Field
          label={tr("Đường dẫn (slug)", "Address (slug)")}
          name="slug"
          required
          maxLength={60}
          pattern="[a-z0-9\-]+"
          value={slug}
          onChange={(e) => {
            setSlugEdited(true);
            setSlug(slugInput(e.target.value));
          }}
          hint={tr("Tự tạo từ tên album", "Made from the album title")}
          errors={errors.slug}
        />
      </div>
      <TextArea label={tr("Mô tả", "Description")} name="description" rows={2} maxLength={400} defaultValue={state.values?.description ?? ""} errors={errors.description} />
      <VisibilityPicker value={visibility} onChange={setVisibility} />
      {visibility === "PASSCODE" && (
        <Field
          label={tr("Mã PIN cho khách", "Client PIN")}
          name="passcode"
          required
          minLength={4}
          maxLength={32}
          autoComplete="off"
          placeholder={tr("Tối thiểu 4 ký tự", "At least 4 characters")}
          errors={errors.passcode}
        />
      )}
      <div className="@container">
        <div className="grid gap-2 @xl:grid-cols-3">
          <Toggle name="watermarkPreview" label={tr("Đóng watermark ảnh xem trước", "Watermark previews")} hint={tr("Dùng logo PNG trong hồ sơ Studio", "Uses the PNG logo from your Studio profile")} defaultChecked />
          <Toggle name="allowDownload" label={tr("Cho phép tải bản gốc", "Allow original downloads")} hint={tr("Chỉ với ảnh đã lưu kèm bản gốc", "Only for photos uploaded with originals")} />
          <Toggle name="allowProofing" label={tr("Cho khách chọn ảnh", "Let clients pick photos")} hint={tr("Khách bấm chọn ảnh và ghi chú chỉnh sửa", "Clients pick photos and add retouch notes")} />
        </div>
      </div>
      <FormMessage message={state.error} />
      <SubmitButton>{tr("Tạo album", "Create album")}</SubmitButton>
    </form>
  );
}

type AlbumSettings = {
  id: string;
  visibility: Visibility;
  hasPasscode: boolean;
  watermarkPreview: boolean;
  allowDownload: boolean;
  allowProofing: boolean;
  allowPrints: boolean;
  pickLimit: number | null;
  unlockPriceVnd: number | null;
  /** Ngày cuối khách còn mở được album ("YYYY-MM-DD", giờ VN); "" = không hạn */
  expiresOn: string;
};

/** Hạn bàn giao album khóa PIN: chọn ngày hoặc bấm nhanh +30 / +90 ngày… */
function ExpiryField({ initial }: { initial: string }) {
  const tr = useTr();
  const [value, setValue] = useState(initial);
  const today = dayFromNow(0);
  const left = value ? Math.round((Date.parse(`${value}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) + 1 : null;
  return (
    <div className="rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
      <label className="block">
        <span className="field-label">{tr("Hạn bàn giao", "Delivery deadline")}</span>
        <input type="date" name="expiresOn" value={value} min={value && value < today ? value : today} max={dayFromNow(EXPIRY_MAX_DAYS)} onChange={(e) => setValue(e.target.value)} className="field-input w-full sm:w-52" />
      </label>
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
        {EXPIRY_PRESETS.map((d) => (
          <button key={d} type="button" onClick={() => setValue(dayFromNow(d - 1))} className="rounded-full bg-white px-2.5 py-1 text-stone-700 ring-1 ring-stone-200 hover:ring-rose-300">
            {d >= 365 ? tr("1 năm", "1 year") : tr(`${d} ngày`, `${d} days`)}
          </button>
        ))}
        {value && (
          <button type="button" onClick={() => setValue("")} className="rounded-full px-2.5 py-1 text-stone-500 hover:text-red-600">
            {tr("Không hạn", "No deadline")}
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-stone-500">
        {!value
          ? tr("Album mở mãi cho tới khi bạn đổi.", "The album stays open until you change it.")
          : left !== null && left <= 0
            ? tr("Đã quá hạn: khách không mở được album. Chọn ngày mới rồi lưu để mở lại.", "Expired: clients can't open the album. Pick a new date and save to reopen it.")
            : tr(
                `Khách xem và tải ảnh hết ngày này (còn ${left} ngày), sau đó album khóa lại, ảnh vẫn giữ. Khách được nhắc tải ảnh trên album từ ${EXPIRY_BANNER_DAYS} ngày trước, và qua email 7 ngày, 1 ngày trước nếu hồ sơ khách có email.`,
                `Clients can view and download until the end of this day (${left} days left), then the album locks; photos are kept. Clients see a download reminder ${EXPIRY_BANNER_DAYS} days before, and get an email 7 days and 1 day before if the client has an email.`,
              )}
      </p>
    </div>
  );
}

/** Đổi nhanh quyền xem album và các tùy chọn trả ảnh */
export function AlbumSettingsForm({ album, paymentReady }: { album: AlbumSettings; paymentReady: boolean }) {
  const [state, action] = useActionState<StudioActionState, FormData>(updateAlbumVisibility.bind(null, album.id), {});
  const [visibility, setVisibility] = useState<Visibility>(album.visibility);
  const tr = useTr();

  return (
    <form action={action} className="space-y-4">
      <VisibilityPicker value={visibility} onChange={setVisibility} />
      {visibility === "PASSCODE" && (
        <Field
          label={album.hasPasscode ? tr("Đổi mã PIN", "Change PIN") : tr("Mã PIN cho khách", "Client PIN")}
          name="passcode"
          minLength={4}
          maxLength={32}
          autoComplete="off"
          required={!album.hasPasscode}
          placeholder={album.hasPasscode ? tr("Để trống để giữ mã cũ", "Leave empty to keep the current PIN") : tr("Tối thiểu 4 ký tự", "At least 4 characters")}
        />
      )}
      {visibility === "PASSCODE" && <ExpiryField initial={album.expiresOn} />}
      <div className="grid gap-2">
        <Toggle
          name="watermarkPreview"
          label={tr("Đóng watermark ảnh xem trước", "Watermark previews")}
          hint={tr("Áp dụng cho ảnh tải lên từ giờ", "Applies to photos uploaded from now on")}
          defaultChecked={album.watermarkPreview}
        />
        <Toggle name="allowDownload" label={tr("Cho tải bản gốc miễn phí", "Free original downloads")} defaultChecked={album.allowDownload} />
        <Toggle
          name="allowProofing"
          label={tr("Cho khách chọn ảnh", "Let clients pick photos")}
          hint={tr("Khách bấm chọn ảnh và ghi chú chỉnh sửa, bạn xem danh sách bên dưới", "Clients pick photos and add retouch notes; you see the list below")}
          defaultChecked={album.allowProofing}
        />
        <Toggle
          name="allowPrints"
          label={tr("Cho khách đặt in ảnh", "Let clients order prints")}
          hint={tr("Khách chọn ảnh đặt in lẻ, khung, album theo bảng giá in của bạn (Đơn in ảnh)", "Clients order prints, frames and photo books from your print price list (Print orders)")}
          defaultChecked={album.allowPrints}
        />
      </div>
      <Field
        label={tr("Mỗi khách chọn tối đa (ảnh)", "Max picks per client (photos)")}
        name="pickLimit"
        inputMode="numeric"
        maxLength={4}
        placeholder={tr("Để trống nếu không giới hạn", "Leave empty for no limit")}
        defaultValue={album.pickLimit ? String(album.pickLimit) : ""}
        hint={tr("Theo số ảnh trong gói của khách, VD 60. Khách thấy “Đã chọn 12/60” và không chọn quá được.", "Match the client's package, e.g. 60. Clients see “Picked 12/60” and cannot go over.")}
      />
      <Field
        label={tr("Giá mở khóa tải bản gốc (đồng)", "Price to unlock originals (VND)")}
        name="unlockPriceVnd"
        inputMode="numeric"
        maxLength={12}
        placeholder={tr("Để trống nếu không bán", "Leave empty if not for sale")}
        defaultValue={album.unlockPriceVnd ? String(album.unlockPriceVnd) : ""}
        hint={
          paymentReady
            ? tr("Khách chuyển khoản VietQR, tiền về thì trình duyệt của khách tự được tải bản gốc. Chỉ áp dụng khi tắt “tải miễn phí”.", "Clients pay by VietQR transfer; once it arrives their browser can download the originals. Only when free downloads are off.")
            : tr("Trang chưa cấu hình tài khoản nhận tiền nên khách chưa mua được (quản trị viên cài ở /admin/settings).", "The site has no receiving account yet, so clients cannot buy (the admin sets it at /admin/settings).")
        }
      />
      <FormMessage message={state.ok ? tr("Đã lưu cài đặt album.", "Album settings saved.") : state.error} ok={state.ok} />
      <SubmitButton>{tr("Lưu cài đặt", "Save settings")}</SubmitButton>
    </form>
  );
}
