"use client";
/* eslint-disable @next/next/no-img-element -- ảnh vừa tải lên, phát qua /media */

import { startTransition, useActionState, useState, useTransition, type ReactNode } from "react";
import { saveVendor, searchGooglePlaces } from "@/app/actions/vendors";
import type { GooglePlace } from "@/lib/google-places";
import type { FormState } from "@/lib/validation";
import { ACTIVE_CATEGORIES, PROVINCES, STUDIO_CATEGORIES, VENDOR_CATEGORIES, VENDOR_LIMITS } from "@/lib/vendors";
import { Icon } from "@/components/MenuIcon";
import { useSiteLang, useTr } from "@/components/useSiteLang";

/** Ngoài React: chữ theo <html data-lang> */
const ui = (vi: string, en: string) => (document.documentElement.dataset.lang === "en" ? en : vi);

export type VendorInitial = {
  id?: string;
  name: string;
  category: string;
  province: string;
  tagline: string;
  description: string;
  address: string;
  priceFrom: string;
  phone: string;
  zalo: string;
  websiteUrl: string;
  facebookUrl: string;
  googlePlaceId: string;
  googlePlaceLabel: string;
  lat: string;
  lng: string;
  linkStudio: boolean;
  images: { id: string; url: string }[];
};

/** Vercel giới hạn ~4,5MB mỗi request: ảnh lớn hơn được thu nhỏ trong trình duyệt trước khi gửi */
const SEND_LIMIT = 4 * 1024 * 1024;

async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  for (const q of [0.9, 0.8, 0.7]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= SEND_LIMIT) return blob;
  }
  throw new Error(ui("Ảnh quá lớn, hãy thử ảnh nhỏ hơn", "The photo is too large, try a smaller one"));
}

async function upload(file: File) {
  const form = new FormData();
  if (file.size > SEND_LIMIT) form.set("file", await shrink(file), "anh.jpg");
  else form.set("file", file);
  const res = await fetch("/api/dich-vu-cuoi/images", { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { id?: string; key?: string; error?: string };
  if (!res.ok || !data.id || !data.key) throw new Error(data.error ?? ui("Tải ảnh thất bại, thử lại nhé", "Upload failed, please try again"));
  return { id: data.id, url: `/media/${data.key.replace(/-lg\.webp$/, "-sm.webp")}` };
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string[]; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {error?.length ? <span className="mt-1 block text-sm text-red-600">{error[0]}</span> : hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function VendorForm({ initial, isAdmin, hasStudio, mapsEnabled }: { initial: VendorInitial; isAdmin: boolean; hasStudio: boolean; mapsEnabled: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveVendor, {});
  const v = { ...initial, ...(state.values as Partial<Record<keyof VendorInitial, string>> | undefined) } as VendorInitial;
  const e = state.errors ?? {};
  const tr = useTr();
  const en = useSiteLang() === "en";

  const [category, setCategory] = useState(v.category);
  const [prov, setProv] = useState(v.province);
  const [address, setAddress] = useState(v.address);
  const [images, setImages] = useState(initial.images);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Gắn địa điểm Google Maps (lấy sao đánh giá) và tọa độ (tính khoảng cách cho khách)
  const [place, setPlace] = useState({ id: v.googlePlaceId, label: initial.googlePlaceLabel });
  const [coords, setCoords] = useState({ lat: v.lat, lng: v.lng });
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GooglePlace[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [locating, setLocating] = useState(false);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploadError(null);
    const list = [...files].slice(0, VENDOR_LIMITS.images - images.length);
    if (!list.length) return setUploadError(tr(`Tối đa ${VENDOR_LIMITS.images} ảnh`, `At most ${VENDOR_LIMITS.images} photos`));
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const img = await upload(f);
        setImages((prev) => [...prev, img]);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : tr("Tải ảnh thất bại", "Upload failed"));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const move = (i: number, d: -1 | 1) =>
    setImages((prev) => {
      const next = [...prev];
      const j = i + d;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const search = () => {
    setSearchError(null);
    startSearch(async () => {
      const r = await searchGooglePlaces(query || (document.getElementById("name") as HTMLInputElement | null)?.value || "", prov);
      if ("error" in r) {
        setResults(null);
        setSearchError(r.error);
      } else {
        setResults(r.places);
        if (!r.places.length) setSearchError(tr("Không tìm thấy. Thử gõ đúng tên như trên Google Maps.", "Nothing found. Try the exact name shown on Google Maps."));
      }
    });
  };

  const pick = (p: GooglePlace) => {
    setPlace({ id: p.id, label: `${p.name} — ${p.address}` });
    if (p.lat != null && p.lng != null) setCoords({ lat: String(p.lat), lng: String(p.lng) });
    if (!address.trim()) setAddress(p.address.replace(/, Việt Nam$/, ""));
    setResults(null);
  };

  const locate = () => {
    if (!("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setCoords({ lat: pos.coords.latitude.toFixed(5), lng: pos.coords.longitude.toFixed(5) });
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  return (
    <form
      // Gọi action trong transition: React không reset form, ảnh và nội dung không mất khi có lỗi
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-8"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="imageIds" value={images.map((i) => i.id).join(",")} />
      <input type="hidden" name="googlePlaceId" value={place.id} />
      <input type="hidden" name="lat" value={coords.lat} />
      <input type="hidden" name="lng" value={coords.lng} />

      {state.message && !state.ok && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{state.message}</p>}

      <section className="space-y-5">
        <h2 className="text-lg font-semibold text-stone-900">{tr("Thông tin chính", "Main details")}</h2>
        <Field label={tr("Tên cửa hàng / studio", "Shop / studio name")} error={e.name}>
          <input id="name" name="name" defaultValue={v.name} required maxLength={VENDOR_LIMITS.name[1]} className="field-input text-lg font-semibold" placeholder={tr("VD: Mây Studio", "E.g. Cloud Studio")} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={tr("Loại dịch vụ", "Service type")} error={e.category}>
            <select name="category" value={category} onChange={(ev) => setCategory(ev.target.value)} required className="field-input">
              <option value="" disabled>
                {tr("Chọn loại dịch vụ…", "Choose a service type…")}
              </option>
              {/* Chỉ studio / váy cưới / vest (giữ danh mục cũ của trang đang sửa để không mất giá trị) */}
              {VENDOR_CATEGORIES.filter((c) => ACTIVE_CATEGORIES.includes(c.value) || c.value === v.category).map((c) => (
                <option key={c.value} value={c.value}>
                  {en ? c.en : c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={tr("Tỉnh / thành phố", "Province / city")} error={e.province} hint={tr("Theo 34 tỉnh thành mới (từ 1/7/2025)", "The 34 provinces since 1/7/2025")}>
            <select name="province" value={prov} onChange={(ev) => setProv(ev.target.value)} required className="field-input">
              <option value="" disabled>
                {tr("Chọn tỉnh / thành…", "Choose a province…")}
              </option>
              {PROVINCES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field
          label={tr("Câu giới thiệu ngắn", "Short tagline")}
          error={e.tagline}
          hint={tr("Hiện dưới tên trên thẻ, VD: Chụp ảnh cưới phong cách Hàn Quốc, trọn gói từ 8 triệu", "Shown under the name on the card, e.g. Korean-style wedding photos, packages from 8M")}
        >
          <input name="tagline" defaultValue={v.tagline} maxLength={VENDOR_LIMITS.tagline} className="field-input" />
        </Field>
        <Field
          label={tr("Giới thiệu chi tiết", "Full description")}
          error={e.description}
          hint={tr("Dịch vụ, gói giá, phong cách, kinh nghiệm, chính sách đặt cọc…", "Services, packages, style, experience, deposit policy…")}
        >
          <textarea name="description" defaultValue={v.description} rows={7} maxLength={VENDOR_LIMITS.description} className="field-input resize-y" />
        </Field>
        <Field label={tr("Giá từ (đồng)", "Price from (VND)")} error={e.priceFrom} hint={tr("Không bắt buộc. Gói rẻ nhất, VD 5000000", "Optional. Your cheapest package, e.g. 5000000")}>
          <input name="priceFrom" defaultValue={v.priceFrom} inputMode="numeric" className="field-input sm:max-w-xs" placeholder="5000000" />
        </Field>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 className="text-lg font-semibold text-stone-900">{tr("Hình ảnh", "Photos")}</h2>
          <span className="text-xs text-stone-500">
            {images.length}/{VENDOR_LIMITS.images} · {tr("ảnh đầu tiên là ảnh bìa", "the first photo is the cover")}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((img, i) => (
            <div key={img.id} className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-stone-100">
              <img src={img.url} alt="" className="h-full w-full object-cover" />
              {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">{tr("Ảnh bìa", "Cover")}</span>}
              <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-gradient-to-t from-black/60 to-transparent p-1.5">
                <span className="flex gap-1">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded bg-white/90 px-1.5 text-xs disabled:opacity-30" aria-label={tr("Lên trước", "Move earlier")}>
                    <Icon name="arrowLeft" />
                  </button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1} className="rounded bg-white/90 px-1.5 text-xs disabled:opacity-30" aria-label="Ra sau">
                    <Icon name="arrowRight" />
                  </button>
                </span>
                <button type="button" onClick={() => setImages((p) => p.filter((x) => x.id !== img.id))} className="rounded bg-white/90 px-1.5 text-xs text-red-600" aria-label={tr("Bỏ ảnh", "Remove photo")}>
                  <Icon name="close" />
                </button>
              </div>
            </div>
          ))}
          {images.length < VENDOR_LIMITS.images && (
            <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white text-sm text-stone-500 transition hover:border-rose-300">
              <span className="text-2xl" aria-hidden>
                {uploading ? "…" : "＋"}
              </span>
              {uploading ? tr(`Đang tải ${uploading} ảnh…`, `Uploading ${uploading} photos…`) : tr("Thêm ảnh", "Add photos")}
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(ev) => (addFiles(ev.target.files), (ev.target.value = ""))} />
            </label>
          )}
        </div>
        {(uploadError || e.imageIds) && <p className="text-sm text-red-600">{uploadError ?? e.imageIds?.[0]}</p>}
      </section>

      <section className="space-y-5">
        <h2 className="text-lg font-semibold text-stone-900">{tr("Địa chỉ & Google Maps", "Address & Google Maps")}</h2>
        <Field label={tr("Địa chỉ", "Address")} error={e.address}>
          <input name="address" value={address} onChange={(ev) => setAddress(ev.target.value)} maxLength={200} className="field-input" placeholder={tr("Số nhà, đường, phường/xã", "Number, street, ward")} />
        </Field>

        <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
          <p className="text-sm font-semibold text-stone-800">{tr("Gắn với địa điểm trên Google Maps", "Link a Google Maps place")}</p>
          <p className="mt-1 text-xs text-stone-500">
            {tr(
              "Trang của bạn sẽ hiện số sao và lượt đánh giá Google, và khách thấy bạn khi tìm “gần tôi”.",
              "Your page shows your Google stars and review count, and couples find you when they search “near me”.",
            )}
          </p>
          {place.id ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-emerald-200">
              <span className="text-emerald-800"><Icon name="check" /> {place.label || tr("Đã gắn địa điểm Google", "Linked to Google")}</span>
              <button type="button" onClick={() => setPlace({ id: "", label: "" })} className="text-xs font-semibold text-stone-500 hover:text-red-600">
                {tr("Bỏ gắn", "Unlink")}
              </button>
            </div>
          ) : mapsEnabled ? (
            <>
              <div className="mt-3 flex gap-2">
                <input
                  value={query}
                  onChange={(ev) => setQuery(ev.target.value)}
                  onKeyDown={(ev) => ev.key === "Enter" && (ev.preventDefault(), search())}
                  className="field-input !mt-0"
                  aria-label={tr("Gõ tên như trên Google Maps", "Type the name as on Google Maps")} placeholder={tr("Gõ tên như trên Google Maps", "Type the name as on Google Maps")}
                />
                <button type="button" onClick={search} disabled={searching} className="btn-secondary shrink-0 px-4 text-sm">
                  {searching ? "…" : tr("Tìm", "Search")}
                </button>
              </div>
              {searchError && <p className="mt-2 text-sm text-rose-600">{searchError}</p>}
              {results && results.length > 0 && (
                <ul className="mt-2 divide-y divide-stone-100 overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => pick(p)} className="block w-full px-3 py-2 text-left text-sm hover:bg-rose-50">
                        <b className="text-stone-900">{p.name}</b>
                        <span className="block text-xs text-stone-500">{p.address}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs text-stone-500">
              {tr("Tính năng tìm trên Google Maps chưa được bật. Bạn vẫn có thể đặt vị trí bên dưới.", "Google Maps search is not enabled. You can still set your location below.")}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-stone-500">
            {coords.lat ? (
              <span>
                <Icon name="pin" /> {tr("Đã có vị trí trên bản đồ", "Map location set")}
              </span>
            ) : (
              <span>{tr("Chưa có vị trí trên bản đồ", "No map location yet")}</span>
            )}
            <button type="button" onClick={locate} disabled={locating} className="font-semibold text-rose-600 hover:underline">
              {locating ? tr("Đang lấy vị trí…", "Getting location…") : tr("Dùng vị trí hiện tại (khi đang ở cửa hàng)", "Use my current location (when at the shop)")}
            </button>
            {coords.lat && (
              <button type="button" onClick={() => setCoords({ lat: "", lng: "" })} className="hover:text-red-600">
                {tr("Xóa vị trí", "Clear location")}
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="text-lg font-semibold text-stone-900">{tr("Liên hệ", "Contact")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={tr("Số điện thoại", "Phone number")} error={e.phone}>
            <input name="phone" defaultValue={v.phone} inputMode="tel" className="field-input" placeholder="0901 234 567" />
          </Field>
          <Field label={tr("Số Zalo", "Zalo number")} error={e.zalo}>
            <input name="zalo" defaultValue={v.zalo} inputMode="tel" className="field-input" placeholder="0901234567" />
          </Field>
          <Field label="Website" error={e.websiteUrl}>
            <input name="websiteUrl" defaultValue={v.websiteUrl} className="field-input" placeholder="tenban.com" />
          </Field>
          <Field label="Facebook" error={e.facebookUrl}>
            <input name="facebookUrl" defaultValue={v.facebookUrl} className="field-input" placeholder="facebook.com/tenban" />
          </Field>
        </div>
        {hasStudio && STUDIO_CATEGORIES.includes(category) && (
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" name="linkStudio" defaultChecked={v.linkStudio} className="h-4 w-4 accent-rose-500" />
            {tr("Hiện nút “Xem portfolio” dẫn tới Studio của tôi", "Show a “View portfolio” button linking to my Studio")}
          </label>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
        <p className="text-sm text-stone-500">{isAdmin ? tr("Bạn là admin: trang hiện ngay.", "You are an admin: the listing goes live at once.") : tr("Trang sẽ hiện sau khi được duyệt (thường trong 24 giờ).", "The listing goes live after review (usually within 24 hours).")}</p>
        <button type="submit" disabled={pending || uploading > 0} className="btn-primary">
          {pending
            ? tr("Đang gửi…", "Sending…")
            : isAdmin
              ? tr("Lưu & hiện ngay", "Save & publish")
              : initial.id
                ? tr("Gửi lại để duyệt", "Resend for review")
                : tr("Gửi đăng ký", "Submit")}
        </button>
      </div>
    </form>
  );
}
