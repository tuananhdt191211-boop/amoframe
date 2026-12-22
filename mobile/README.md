# Amoframe Studio

App iPhone và Android cho nhiếp ảnh, studio cưới và artist. Dùng chung tài khoản và dữ liệu với Amoframe trên web. Song ngữ Việt / Anh, có chế độ tối.

## Xem thử trên điện thoại

1. Cài app **Expo Go** (bản hỗ trợ SDK 58) trên điện thoại, nối cùng Wi-Fi với máy tính.
2. Chạy web Amoframe ở thư mục gốc: `npm run dev`. Bản web phải có API của app (thư mục `src/app/api/app`).
3. Trong thư mục này:

   ```bash
   npm install
   cp .env.example .env      # điền EXPO_PUBLIC_API_URL, vd http://192.168.1.10:3000
   npx expo start
   ```

4. Quét mã QR bằng Camera (iPhone) hoặc Expo Go (Android).

Khi web thật đã có API này, đặt `EXPO_PUBLIC_API_URL` là địa chỉ web thật thì không cần bước 2.

Nút "Dùng Google hoặc Facebook" cần `SITE_URL` của web trỏ đúng địa chỉ mà điện thoại mở được.

## Đóng gói bản cài

Chưa thiết lập vì chưa đưa lên store. Khi cần: `npx eas-cli@latest build` (cần tài khoản Expo, Apple Developer cho iPhone, Google Play cho Android). Mã app là `com.amoframe.studio`, đổi trong `app.json` trước lần đóng gói đầu tiên nếu muốn.

## Kiểm tra trước khi gửi mã

```bash
npm run typecheck && npm run lint
```

Ghi chú kỹ thuật: `docs/agents/app.md` ở thư mục gốc.
