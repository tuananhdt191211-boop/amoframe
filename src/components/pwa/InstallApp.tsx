"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SITE_NAME } from "@/lib/site";
import { promptInstall, useInstallState } from "./install";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { useTr } from "@/components/useSiteLang";

/**
 * Nút "Cài app trên điện thoại". Android/Chrome: mở hộp cài của trình duyệt.
 * iPhone/iPad: mở khung hướng dẫn 3 bước (Apple không cho web tự hiện hộp cài).
 * Đang ở trong Zalo/Facebook…: hướng dẫn mở lại bằng trình duyệt thật.
 * Đang mở trong app rồi thì không hiện gì.
 */
/** Cài một "app" khác app chính (vd album của studio): tên và biểu tượng hiện trong hướng dẫn */
export type InstallBrand = { name: string; icon: string; note: string };

export function InstallApp({ render, brand }: { render: (open: () => void, label: string) => ReactNode; brand?: InstallBrand }) {
  const state = useInstallState();
  const [guide, setGuide] = useState(false);
  const tr = useTr();
  if (state === "installed" || state === "server") return null;

  const open = async () => {
    if (state === "prompt" && (await promptInstall())) return;
    setGuide(true);
  };
  return (
    <>
      {render(open, state === "prompt" ? tr("Cài app trên điện thoại", "Install the phone app") : tr("Cài app lên màn hình chính", "Add the app to your home screen"))}
      {guide && createPortal(<Guide kind={state === "ios" || state === "inapp" ? state : "manual"} brand={brand} onClose={() => setGuide(false)} />, document.body)}
    </>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-orange-400 text-sm font-bold text-white">{n}</span>
      <span className="pt-0.5 text-[15px] leading-relaxed text-stone-700">{children}</span>
    </li>
  );
}

/** Biểu tượng nút Chia sẻ của Safari (ô vuông có mũi tên lên) */
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="mx-0.5 inline h-5 w-5 -translate-y-0.5 text-sky-600" aria-label="Chia sẻ">
      <path d="M12 3v12M8 7l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Chép địa chỉ trang để dán vào Safari / Chrome; trình duyệt trong app chặn chép thì hiện địa chỉ để tự chép */
function CopyLink() {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  if (state === "manual") return <span className="mt-2 block select-all break-all rounded-xl bg-stone-100 px-3 py-2 text-sm">{window.location.href}</span>;
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setState("copied");
        } catch {
          setState("manual");
        }
      }}
      className="btn-secondary mt-2 block px-4 py-1.5 text-sm"
    >
      {state === "copied" ? <T vi="✓ Đã chép" en="✓ Copied" /> : <T vi="Chép liên kết" en="Copy link" />}
    </button>
  );
}

function Guide({ kind, brand, onClose }: { kind: "ios" | "inapp" | "manual"; brand?: InstallBrand; onClose: () => void }) {
  const tr = useTr();
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-stone-900/50 p-3 backdrop-blur-sm sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label={tr("Cách cài app", "How to install the app")}>
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl [animation:am-in_.2s_ease-out]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- biểu tượng app tĩnh */}
          <img src={brand?.icon ?? "/app/icon-192.png"} alt="" className="h-12 w-12 rounded-2xl object-cover shadow-md" />
          <div>
            <p className="font-semibold text-stone-900">
              <T vi={`Cài ${brand?.name ?? SITE_NAME} lên điện thoại`} en={`Install ${brand?.name ?? SITE_NAME} on your phone`} />
            </p>
            <p className="text-xs text-stone-500">
              <T vi="Miễn phí, không cần tải từ cửa hàng ứng dụng" en="Free, no app store needed" />
            </p>
          </div>
        </div>
        {kind === "inapp" ? (
          <ol className="mt-5 space-y-3">
            <Step n={1}>
              <T
                vi={<>Bạn đang xem trong Zalo, Facebook hoặc app khác, nơi không cài app được. Bấm menu <b>⋯</b> ở góc màn hình, chọn <b>“Mở bằng trình duyệt”</b>.</>}
                en={<>You are inside Zalo, Facebook or another app, which cannot install apps. Tap the <b>⋯</b> menu in the corner and choose <b>“Open in browser”</b>.</>}
              />
            </Step>
            <Step n={2}>
              <T
                vi={<>Không thấy mục đó? Chép liên kết rồi dán vào <b>Safari</b> (iPhone) hoặc <b>Chrome</b> (Android).</>}
                en={<>Not there? Copy the link and paste it into <b>Safari</b> (iPhone) or <b>Chrome</b> (Android).</>}
              />
              <CopyLink />
            </Step>
            <Step n={3}>
              <T vi={<>Ở trình duyệt, bấm <b>“Cài app”</b> lần nữa.</>} en={<>In the browser, tap <b>“Get the app”</b> again.</>} />
            </Step>
          </ol>
        ) : kind === "ios" ? (
          <ol className="mt-5 space-y-3">
            <Step n={1}>
              <T vi={<>Mở trang này bằng <b>Safari</b> (hoặc Chrome từ iOS 16.4).</>} en={<>Open this page in <b>Safari</b> (or Chrome on iOS 16.4+).</>} />
            </Step>
            <Step n={2}>
              <T
                vi={<>Bấm nút <b>Chia sẻ</b> <ShareIcon />. Không thấy nút này (iOS 26) thì bấm <b>⋯</b> cạnh thanh địa chỉ rồi chọn <b>Chia sẻ</b>.</>}
                en={<>Tap <b>Share</b> <ShareIcon />. If you do not see it (iOS 26), tap <b>⋯</b> next to the address bar, then <b>Share</b>.</>}
              />
            </Step>
            <Step n={3}>
              <T vi={<>Kéo xuống, chọn <b>“Thêm vào MH chính”</b> rồi bấm <b>Thêm</b>.</>} en={<>Scroll down, choose <b>“Add to Home Screen”</b>, then tap <b>Add</b>.</>} />
            </Step>
          </ol>
        ) : (
          <ol className="mt-5 space-y-3">
            <Step n={1}>
              <T vi={<>Mở trang này bằng <b>Chrome</b>, <b>Edge</b> hoặc <b>Samsung Internet</b>.</>} en={<>Open this page in <b>Chrome</b>, <b>Edge</b> or <b>Samsung Internet</b>.</>} />
            </Step>
            <Step n={2}>
              <T vi={<>Bấm nút menu <b>⋮</b> ở góc trên bên phải.</>} en={<>Tap the <b>⋮</b> menu at the top right.</>} />
            </Step>
            <Step n={3}>
              <T vi={<>Chọn <b>“Cài đặt ứng dụng”</b> hoặc <b>“Thêm vào màn hình chính”</b>.</>} en={<>Choose <b>“Install app”</b> or <b>“Add to Home screen”</b>.</>} />
            </Step>
          </ol>
        )}
        <p className="mt-5 rounded-2xl bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-800">
          {brand?.note ?? (
            <T
              vi={`Biểu tượng ${SITE_NAME} sẽ nằm trên màn hình chính, mở ra toàn màn hình như app thật. Web cập nhật là app cập nhật theo.`}
              en={`The ${SITE_NAME} icon sits on your home screen and opens full screen like a real app. It updates with the website.`}
            />
          )}
        </p>
        <button type="button" onClick={onClose} className="btn-primary mt-5 w-full py-3">
          <T vi="Đã hiểu" en="Got it" />
        </button>
      </div>
    </div>
  );
}

/** Liên kết "📲 Cài app" dạng chữ (chân trang); dùng được trong server component */
export function InstallLink({ className = "" }: { className?: string }) {
  return (
    <InstallApp
      render={(open) => (
        <button type="button" onClick={open} className={className}>
          <Icon name="install" /> <T vi="Cài app" en="Get the app" />
        </button>
      )}
    />
  );
}
