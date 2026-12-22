# Amoframe Studio

App iPhone và Android cho nhiếp ảnh, studio cưới và artist. Dùng chung tài khoản và dữ liệu với Amoframe trên web. Song ngữ Việt / Anh, có chế độ tối.

## Xem thử trên điện thoại

App nối sẵn tới web thật `https://thiepxinh.vercel.app`. Web phải có API của app (thư mục `src/app/api/app`), tức là sau khi pull request của app được hợp nhất và Vercel cập nhật xong.

1. Cài app **Expo Go** (bản hỗ trợ SDK 58) trên điện thoại, nối cùng Wi-Fi với máy tính.
2. Trên máy tính, trong thư mục này:

   ```bash
   npm install
   npx expo start
   ```

3. Quét mã QR bằng Camera (iPhone) hoặc Expo Go (Android), đăng nhập bằng email và mật khẩu.

Trong Expo Go, nút "Dùng Google hoặc Facebook" không dùng được với web thật: web thật chỉ chuyển về app đã cài (`amoframestudio://auth`). Thử nút này với máy chủ chạy ở nhà, hoặc với bản cài đóng gói.

Muốn nối tới máy chủ ở nhà: chạy `npm run dev` ở thư mục gốc, rồi `cp .env.example .env` và điền `EXPO_PUBLIC_API_URL`.

## Bản cài thẳng từ web

`npm run build:web-app` đóng gói app vào `public/studio-app` của web; commit thư mục đó cùng thay đổi. Người dùng mở `/apps` hoặc `/studio-app` rồi thêm vào màn hình chính.

## Đóng gói bản cài

Chưa thiết lập vì chưa đưa lên store. Khi cần: `npx eas-cli@latest build` (cần tài khoản Expo, Apple Developer cho iPhone, Google Play cho Android). Mã app là `com.amoframe.studio`, đổi trong `app.json` trước lần đóng gói đầu tiên nếu muốn.

## Kiểm tra trước khi gửi mã

```bash
npm run typecheck && npm run lint
```

Ghi chú kỹ thuật: `docs/agents/app.md` ở thư mục gốc.
