# Đưa Amoframe lên Google Play và App Store

Giao diện app đã có sẵn trong web (thanh tab dưới đáy, tab "Tôi", ẩn menu và chân trang web, chừa vùng tai thỏ).
Nó chỉ bật khi web chạy **như một app**, nên web trên máy tính và trên trình duyệt điện thoại vẫn giữ nguyên.
Hai app cửa hàng dưới đây chỉ là "vỏ" mở web này, **không cần sửa layout**: sửa web là app cập nhật theo.

Web nhận ra đang chạy như app khi có một trong các dấu hiệu (xem `src/components/app/app-mode.ts`):

| Cách chạy | Dấu hiệu |
| --- | --- |
| PWA cài từ trình duyệt | `display-mode: standalone` |
| App Google Play (TWA) | standalone + mở bằng `start_url` có `?app=1` |
| App App Store / Android bằng Capacitor | user agent chứa `AmoframeApp` |

## Google Play (TWA, phí 25 USD một lần)

1. Tạo tài khoản nhà phát triển Google Play (25 USD, trả một lần).
2. Trên máy có Node.js: `npm i -g @bubblewrap/cli` rồi `bubblewrap init --manifest https://<tên-miền>/manifest.webmanifest`.
   - Tên gói (package): ví dụ `com.amoframe.app`.
   - URL khởi động: `/dashboard?app=1`.
3. `bubblewrap build` tạo file `.aab` để tải lên Play Console (và `.apk` để cài thử).
4. Trong Play Console → **Toàn vẹn ứng dụng** → **Ký ứng dụng**, chép **vân tay SHA-256**.
5. Trên máy chủ, thêm vào `deploy/prod.env` rồi chạy lại `./deploy/deploy.sh`:
   ```
   ANDROID_PACKAGE_NAME=com.amoframe.app
   ANDROID_CERT_SHA256=AB:CD:…   (nhiều vân tay thì cách nhau bằng dấu phẩy)
   ```
   Kiểm tra: `https://<tên-miền>/.well-known/assetlinks.json` hiện đúng tên gói và vân tay.
   Thiếu bước này thì app vẫn chạy nhưng hiện thanh địa chỉ trình duyệt ở trên.

## App Store (Capacitor, phí 99 USD mỗi năm, cần máy Mac có Xcode)

1. Tạo tài khoản Apple Developer (99 USD/năm).
2. Tạo dự án vỏ (thư mục riêng, không nằm trong web):
   ```
   npm init -y && npm i @capacitor/core @capacitor/cli @capacitor/ios
   npx cap init Amoframe com.amoframe.app
   ```
3. Trong `capacitor.config.ts`:
   ```ts
   server: { url: "https://<tên-miền>/dashboard?app=1" },
   appendUserAgent: "AmoframeApp",
   ios: { contentInset: "never" },
   ```
4. `npx cap add ios && npx cap open ios`, đặt biểu tượng (dùng `public/app/thiep-512.png`), rồi Archive và tải lên App Store Connect.
5. Apple thường từ chối app chỉ là trang web. Nên bổ sung trước khi gửi duyệt: thông báo đẩy, chia sẻ ảnh/thiệp bằng hộp chia sẻ của máy, đăng nhập bằng Apple
   (bắt buộc nếu app có đăng nhập Google/Facebook).

Có thể dùng cùng dự án Capacitor cho Android (`@capacitor/android`) thay cho TWA nếu cần tính năng gốc.
