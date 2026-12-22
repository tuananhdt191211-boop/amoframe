-- Admin dùng miễn phí mọi tính năng: thiệp admin tạo trước đây (hoặc trước khi thành admin) lên gói cao nhất.
-- Thiệp admin tạo mới đã ở gói VIP sẵn (initialPlan). Không tạo Order nên không tính vào doanh thu.
UPDATE "Wedding" w
SET "plan" = 'VIP', "publicBypassPayment" = true, "planGrantNote" = 'Thiệp của admin'
FROM "User" u
WHERE u."id" = w."ownerId" AND u."role" = 'ADMIN' AND w."plan" <> 'VIP';
