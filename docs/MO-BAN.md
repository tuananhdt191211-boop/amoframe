# Mở bán Amoframe

## Trước khi cập nhật

- Thử trên môi trường riêng với PostgreSQL riêng. Cài bằng `npm ci`, chạy `npx prisma migrate deploy`, sau đó `npm run typecheck`, `npm run lint`, `npm test` và `npm run build`. Chỉ trên cơ sở dữ liệu thử nghiệm tại localhost, chạy `TEST_LOCAL_POSTGRES=1 npm test` để thử cả các lần chuyển đồng thời.
- Sao lưu PostgreSQL và kho ảnh, thử khôi phục sang máy riêng. Với Docker có thể dùng `bash deploy/backup.sh` và sao lưu thêm kho S3/R2 nếu đang dùng.
- Tạm dừng tiếp nhận đơn và webhook trong lúc nâng cấp. Đối chiếu các đơn đã nhận một phần với sao kê. Bản cũ chỉ giữ mã giao dịch cuối trên từng đơn. Migration `20270101060000_bank_receipts` nhập được các mã còn lưu, để trống số tiền giao dịch cũ. Đừng phát lại thông báo lịch sử chưa đối chiếu.
- Cập nhật cấu trúc dữ liệu trước khi chạy máy chủ mới. Dừng các phiên bản cũ trước khi bật lại webhook. Nếu phải quay lui, tạm dừng webhook, giữ bảng BankReceipt và đối chiếu các khoản phát sinh trong thời gian chuyển đổi trước khi tiếp tục.

## Cấu hình và nghiệm thu

1. Kiểm tra tên miền HTTPS, SITE_URL, SESSION_SECRET, CRON_SECRET, kho tệp, email khôi phục và tác vụ định kỳ. Đặt bí mật trong hệ thống triển khai. Trên /admin/system xem mục **Kiểm tra trước khi mở bán**.
2. Nhập thông tin người bán, email, Zalo, tài khoản nhận tiền trong /admin/settings. Xem lại /terms, /privacy, /refund-policy và giá ở /admin/pricing. Xác nhận quyền sử dụng thương mại đối với các hình ảnh, phông chữ và nhạc dự định cung cấp.
3. Dùng tài khoản khách thông thường đăng ký, đặt lại mật khẩu, chọn mẫu miễn phí, tạo thiệp, tải ảnh, xuất bản và mở liên kết trên máy khác. Gửi RSVP và lời chúc, kiểm tra trong tài khoản chủ thiệp. Thử trên Safari iPhone và Chrome Android.
4. Nếu tự động đối soát, đặt webhook SePay tại `https://<tên-miền>/api/thanh-toan/sepay` với cùng khóa API. Dùng tài khoản nhận riêng cho kinh doanh. Xác minh trường accountNumber, id và số tiền VND trên thông báo thật. Nếu xác nhận tay, chỉ cấp quyền sau khi kiểm tra sao kê.
5. Thử một đơn có kiểm soát khi chủ tài khoản cho phép. Đối chiếu người nhận, số tiền, mã đơn, trạng thái sau từng lần chuyển và quyền lợi sau khi trả đủ. Kiểm tra riêng các đơn Studio, thư tay và Gems nếu mở bán.

## Đối soát hằng ngày

Mở /admin/orders?ds=sepay. So khớp từng mã SePay, số tiền và mã đơn với sao kê. Kiểm tra cả đơn đang chờ nhận một phần. Khoản dư, thiếu mã, nhiều mã, đơn hết hạn, đã hủy hoặc đã trả cần người xử lý. Giao dịch không đúng tài khoản nhận không vào sổ này.

Người có quyền xác nhận đơn ghi kết quả và mã tham chiếu sau khi xử lý. Đánh dấu đã xử lý không chuyển tiền và không mở gói. Không ghi thông tin tài khoản cá nhân vào ghi chú. Khi số liệu không khớp, tạm dừng xác nhận tự động, lưu mã giao dịch để tra soát và tránh duyệt cùng một khoản hai lần.
