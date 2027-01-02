"use client";

/** Chữ theo nút VI / EN (đọc <html data-lang>, file này chạy ngoài React) */
const ui = (vi: string, en: string) => (document.documentElement.dataset.lang === "en" ? en : vi);

/**
 * Google Picker + Google Identity Services, nạp khi cần (không thư viện).
 * Quyền drive.file: ứng dụng chỉ đọc được đúng các file người dùng tick trong Picker.
 * Token chỉ giữ trong bộ nhớ trang (hết hạn sau ~1 giờ), không lưu ở đâu khác.
 */

export type PickerConfig = { apiKey: string; appId: string; clientId: string };
export type PickedFile = { id: string; name: string; size: number; mime: string };

type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void; callback: (r: TokenResponse) => void };
type PickerDoc = { id: string; name: string; mimeType: string; sizeBytes?: number };
type GoogleNs = {
  accounts: { oauth2: { initTokenClient: (o: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => TokenClient } };
  picker: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [k: string]: any;
  };
};
type Win = Window & { google?: GoogleNs; gapi?: { load: (lib: string, cb: () => void) => void } };

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const loaded = new Map<string, Promise<void>>();

function script(src: string) {
  let p = loaded.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loaded.delete(src);
        reject(new Error(ui("Không tải được Google Drive, kiểm tra mạng", "Could not load Google Drive, check your connection")));
      };
      document.head.appendChild(s);
    });
    loaded.set(src, p);
  }
  return p;
}

/** Nạp sẵn khi trang mở để lúc bấm nút mở ngay cửa sổ đăng nhập (trình duyệt chỉ cho mở popup trong cú chạm) */
export async function preloadPicker() {
  const w = window as Win;
  await Promise.all([script("https://accounts.google.com/gsi/client"), script("https://apis.google.com/js/api.js")]);
  if (!w.google?.picker) await new Promise<void>((r) => w.gapi!.load("picker", r));
}

let client: TokenClient | null = null;
/** Lỗi cửa sổ Google trả về lượt bấm hiện tại (client chỉ tạo một lần, không giữ reject của lượt đầu) */
let failToken: (e: Error) => void = () => {};
let token: { value: string; until: number } | null = null;

export const pickerReady = () => !!(window as Win).google?.accounts && !!(window as Win).google?.picker;

/** Lấy token (mở popup Google nếu cần). Gọi ngay trong cú chạm. */
function getToken(clientId: string) {
  if (token && token.until > Date.now() + 60_000) return Promise.resolve(token.value);
  const g = (window as Win).google!;
  return new Promise<string>((resolve, reject) => {
    failToken = reject;
    client ??= g.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: () => {},
      error_callback: (e) => failToken(new Error(e.type === "popup_closed" ? ui("Bạn đã đóng cửa sổ Google", "You closed the Google window") : ui("Không đăng nhập được Google, cho phép cửa sổ bật lên rồi thử lại", "Could not sign in to Google. Allow pop-ups and try again"))),
    });
    client.callback = (r) => {
      if (!r.access_token) return reject(new Error(r.error === "access_denied" ? ui("Bạn chưa cho phép truy cập Google Drive", "You did not allow access to Google Drive") : ui("Không đăng nhập được Google", "Could not sign in to Google")));
      token = { value: r.access_token, until: Date.now() + (r.expires_in ?? 3600) * 1000 };
      resolve(r.access_token);
    };
    client.requestAccessToken({ prompt: token ? "" : undefined });
  });
}

/** Mở Picker: trả về token + các ảnh được chọn, hoặc null nếu người dùng đóng */
export async function pickFromDrive(cfg: PickerConfig): Promise<{ token: string; files: PickedFile[] } | null> {
  const access = await getToken(cfg.clientId);
  const P = (window as Win).google!.picker;
  return new Promise((resolve) => {
    const view = new P.DocsView(P.ViewId.DOCS_IMAGES).setIncludeFolders(true).setSelectFolderEnabled(false).setMode(P.DocsViewMode.GRID);
    const shared = new P.DocsView(P.ViewId.DOCS_IMAGES).setEnableDrives(true).setIncludeFolders(true).setSelectFolderEnabled(false).setMode(P.DocsViewMode.GRID);
    const picker = new P.PickerBuilder()
      .addView(view)
      .addView(shared)
      .enableFeature(P.Feature.MULTISELECT_ENABLED)
      .enableFeature(P.Feature.SUPPORT_DRIVES)
      .setMaxItems(500)
      .setOAuthToken(access)
      .setDeveloperKey(cfg.apiKey)
      .setAppId(cfg.appId)
      .setLocale(ui("vi", "en"))
      .setTitle(ui("Chọn ảnh để nhập vào album", "Choose photos to import into the album"))
      .setCallback((data: { action: string; docs?: PickerDoc[] }) => {
        if (data.action === P.Action.PICKED) {
          resolve({
            token: access,
            files: (data.docs ?? []).map((d) => ({ id: d.id, name: d.name, size: Number(d.sizeBytes ?? 0), mime: d.mimeType })),
          });
        } else if (data.action === P.Action.CANCEL) resolve(null);
      })
      .build();
    picker.setVisible(true);
  });
}

/** Token hết hạn giữa chừng (nhập rất nhiều ảnh): bỏ để lần sau đăng nhập lại */
export const dropToken = () => {
  token = null;
};
