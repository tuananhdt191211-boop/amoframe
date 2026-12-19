# Đưa web lên Oracle Cloud (miễn phí)

Web chạy trên một máy chủ Oracle Cloud **Always Free** (ARM 4 nhân, 24GB RAM, 200GB ổ đĩa, miễn phí lâu dài), gồm:
app Next.js + database Postgres + Caddy (tự cấp HTTPS), tất cả trong Docker. Ảnh, nhạc, database nằm ở thư mục `data/` trên máy chủ.

Các file liên quan: `Dockerfile`, `docker-compose.prod.yml`, thư mục `deploy/`.

---

## 1. Chuẩn bị

- **Tên miền** (khuyên dùng): mua .com/.vn (~250–500k/năm) ở Mắt Bão, PA Việt Nam, Namecheap... Sau đó chuyển tên miền về **Cloudflare** (miễn phí): tạo tài khoản cloudflare.com → Add site → làm theo hướng dẫn đổi nameserver ở nơi mua tên miền.
  - Chưa có tên miền thì tạm dùng `IP-máy-chủ.sslip.io` (ví dụ `140-245-1-2.sslip.io`, thay dấu chấm bằng gạch ngang) để chạy thử.
- **Thẻ Visa/Mastercard** để Oracle xác minh (không bị trừ tiền nếu chỉ dùng tài nguyên miễn phí).

## 2. Tạo tài khoản và máy chủ Oracle

1. Vào https://signup.cloud.oracle.com và đăng ký.
   - **Home Region: chọn `Singapore`** (gần Việt Nam nhất). Chọn rồi **không đổi được**, và máy miễn phí chỉ tạo được ở home region.
2. Vào **Compute → Instances → Create instance**:
   - **Image**: Canonical Ubuntu 24.04.
   - **Shape**: Change shape → Ampere → `VM.Standard.A1.Flex`, **4 OCPU, 24 GB** (có nhãn *Always Free-eligible*).
   - **Networking**: để mặc định (tạo VCN mới, *Assign a public IPv4 address*).
   - **SSH keys**: chọn *Generate a key pair for me* → **tải cả hai file khóa về và cất kỹ** (mất là không vào được máy).
   - **Boot volume**: có thể tăng lên 100–200 GB (vẫn miễn phí trong tổng 200 GB).
   - Bấm **Create**. Nếu báo *Out of capacity*: thử lại sau vài giờ, đổi *Availability domain*, hoặc tạm chọn 2 OCPU / 12 GB.
3. **Mở cổng web**: trang máy chủ → *Subnet* → *Security List* (Default) → **Add Ingress Rules**:
   - Source `0.0.0.0/0`, TCP, Destination port `80`
   - Source `0.0.0.0/0`, TCP, Destination port `443`
   - Source `0.0.0.0/0`, UDP, Destination port `443`
4. **Nên làm**: nâng tài khoản lên **Pay As You Go** (Billing → Upgrade). Vẫn miễn phí nếu chỉ dùng tài nguyên Always Free, nhưng Oracle **không thu hồi máy** khi web còn ít khách (tài khoản free thuần có thể bị thu hồi máy nếu máy "rảnh" 7 ngày liền). Tạo thêm *Budget* 1 USD có cảnh báo email để yên tâm.

Ghi lại **Public IP** của máy chủ.

## 3. Trỏ tên miền (Cloudflare)

Cloudflare → tên miền → **DNS** → thêm:

| Type | Name | Content | Proxy |
|---|---|---|---|
| A | `@` | Public IP máy chủ | **DNS only** (mây xám) |
| A | `www` | Public IP máy chủ | **DNS only** (mây xám) |

Để *DNS only* cho tới khi web chạy HTTPS xong (bước 5), rồi mới bật mây cam (xem bước 7).

## 4. Cài máy chủ (một lần)

Trên máy tính của bạn (Windows: mở PowerShell):

```bash
ssh -i duong-dan/ssh-key.key ubuntu@PUBLIC_IP
```

Trên máy chủ:

```bash
git clone https://github.com/tuananhdt191211-boop/amoframe.git
cd amoframe
bash deploy/setup-server.sh
exit
```

> Repo để *private* thì `git clone` sẽ hỏi đăng nhập: dùng tên GitHub + **Personal access token** (GitHub → Settings → Developer settings → Fine-grained tokens, quyền *Contents: Read-only* cho repo này) thay cho mật khẩu.

SSH vào lại, tạo file cấu hình bí mật:

```bash
cd amoframe
cp deploy/prod.env.example deploy/prod.env
openssl rand -hex 24   # chép làm POSTGRES_PASSWORD
openssl rand -hex 32   # chép làm SESSION_SECRET
nano deploy/prod.env   # điền DOMAIN, SITE_URL, 2 chuỗi trên; Ctrl+O, Enter, Ctrl+X để lưu
```

Ví dụ:

```
DOMAIN=thiepcuoi.vn
SITE_URL=https://thiepcuoi.vn
POSTGRES_PASSWORD=9f2c...
SESSION_SECRET=4ab1...
```

## 5. Chạy web

```bash
chmod +x deploy/*.sh
./deploy/deploy.sh
```

Lần đầu mất khoảng 5–10 phút. Xong mở `https://tên-miền-của-bạn` để kiểm tra.

Tạo tài khoản admin:

```bash
docker compose --env-file deploy/prod.env -f docker-compose.prod.yml exec app npm run admin:create -- email-cua-ban@gmail.com "Tên admin"
```

## 6. Sao lưu tự động mỗi đêm

```bash
crontab -e
```

Thêm dòng (đổi đường dẫn nếu khác):

```
0 3 * * * /home/ubuntu/amoframe/deploy/backup.sh >> /home/ubuntu/backup.log 2>&1
```

Bản sao lưu nằm ở `data/backups/` (giữ 14 ngày). Thỉnh thoảng tải về máy mình cho chắc:

```bash
scp -i duong-dan/ssh-key.key -r ubuntu@PUBLIC_IP:amoframe/data/backups ./backup-thiepcuoi
```

## 6b. Thông báo trên điện thoại (nhắc lịch chụp)

Thông báo đẩy (người theo dõi mới, lượt thích, bình luận, tác phẩm mới, khách đặt lịch) chạy sẵn, không cần cài gì: khóa VAPID tự tạo lần đầu và lưu trong database. Người dùng bật ở **Tài khoản → 🔔 Thông báo trên điện thoại** (iPhone phải cài app lên màn hình chính trước).

Riêng **nhắc lịch** (20:00 nhắc lịch ngày mai, 06:00 nhắc lịch hôm nay) cần một lịch chạy:

1. Thêm `CRON_SECRET=` (chuỗi `openssl rand -hex 32`) vào `deploy/prod.env`, rồi chạy lại web (mục 8).
2. `crontab -e`, thêm hai dòng (giờ máy chủ Oracle là UTC; đổi tên miền):

```
0 13 * * * curl -fsS -H "Authorization: Bearer CHUOI_CRON_SECRET" "https://ten-mien.vn/api/cron/nhac-lich?khi=mai" > /dev/null
0 23 * * * curl -fsS -H "Authorization: Bearer CHUOI_CRON_SECRET" "https://ten-mien.vn/api/cron/nhac-lich?khi=nay" > /dev/null
```

Trên Vercel chỉ cần đặt biến môi trường `CRON_SECRET`: `vercel.json` đã khai báo sẵn hai lịch này.

## 7. Bật Cloudflare (nhanh hơn, chống tấn công)

Khi web đã chạy HTTPS:

1. Cloudflare → **SSL/TLS** → Overview → chọn **Full (strict)**.
2. **DNS**: bấm vào hai bản ghi A, chuyển sang **Proxied** (mây cam).
3. SSL/TLS → Edge Certificates: **tắt** *Always Use HTTPS* (Caddy đã tự chuyển sang HTTPS; để bật sẽ cản việc gia hạn chứng chỉ).

## 7b. Bật thanh toán (nâng gói Premium / VIP)

Làm hoàn toàn trên trang web, không cần sửa gì trên máy chủ:

1. Đăng nhập trang quản trị → **⚙️ Cài đặt**. Chọn ngân hàng, nhập số tài khoản và tên chủ tài khoản (gõ có dấu cũng được), thêm số Zalo hỗ trợ nếu muốn, bấm **Lưu cài đặt**. Từ lúc đó khách đã quét mã QR thanh toán được.
2. Khi khách chuyển khoản, vào **💳 Đơn hàng**, đối chiếu mã đơn (VD `WDL7K3QPM`) với nội dung trên sao kê rồi bấm **✓ Đã nhận tiền**.
3. Muốn **tự động** (tiền về là thiệp lên gói ngay):
   - Đăng ký [sepay.vn](https://sepay.vn) (có gói miễn phí), liên kết tài khoản ngân hàng nhận tiền ở trên.
   - Ở trang **Cài đặt**, bấm **Tạo khóa** rồi **Lưu cài đặt**.
   - Trên SePay tạo webhook cho sự kiện có tiền vào: dán **URL webhook** và **Khóa API** chép từ trang Cài đặt, chứng thực kiểu **API Key**.
   - Trang **Đơn hàng** báo "Tự động đối soát: đang bật" là xong. Thử chuyển một đơn nhỏ để kiểm tra.

Khách chuyển thiếu thì hệ thống cộng dồn và chờ phần còn lại. Khách ghi sai nội dung thì đơn vẫn ở trạng thái chờ: đối chiếu sao kê rồi bấm xác nhận tay.
(Các biến `PAYMENT_*`, `SEPAY_API_KEY`, `SUPPORT_ZALO` trong `deploy/prod.env` vẫn dùng được làm dự phòng, nhưng không cần.)

## 7c. Tên miền riêng cho Studio (album.tenstudio.vn)

Thợ chụp, họa sĩ gắn tên miền của họ để khách mở thẳng trang Studio, album nằm ở `album.tenstudio.vn/ten-album`.

1. Cloudflare → **DNS** → thêm bản ghi A `khach` → IP máy chủ, để **DNS only** (mây xám). Tên miền của studio không đi qua Cloudflare của bạn, nên phải tới thẳng máy chủ.
2. Mở cổng 80 và 443 cho mọi IP (đã làm ở bước 4 thì bỏ qua). `deploy/Caddyfile` đã có sẵn khối `https://` với `on_demand_tls`: Caddy chỉ xin chứng chỉ cho tên miền mà `/api/ten-mien/caddy` trả lời 200 (tên miền đã xác minh), nên người lạ trỏ tên miền vào máy chủ cũng không xin được chứng chỉ.
3. Trang quản trị → **⚙️ Cài đặt** → **Tên miền riêng cho Studio**: nhập `khach.tenweb.vn` (và IP máy chủ cho các studio dùng tên miền gốc, bản ghi A), bấm **Lưu**.
4. Studio vào **Tên miền riêng** trong menu, nhập tên miền, thêm bản ghi CNAME + TXT như trang hướng dẫn rồi bấm **Kiểm tra & kích hoạt**.

Chạy trên Vercel thì không có `on_demand_tls`: phải thêm từng tên miền của studio vào dự án Vercel bằng tay.

## 8. Cập nhật phiên bản mới

Mỗi khi code mới đã vào nhánh `main` trên GitHub:

```bash
ssh -i duong-dan/ssh-key.key ubuntu@PUBLIC_IP
cd amoframe && ./deploy/deploy.sh
```

Web cũ vẫn chạy trong lúc build, chỉ gián đoạn vài giây khi chuyển sang bản mới.

## Lệnh hay dùng

```bash
C="docker compose --env-file deploy/prod.env -f docker-compose.prod.yml"
$C ps                    # trạng thái
$C logs -f app           # xem log app (Ctrl+C để thoát)
$C restart app           # khởi động lại app
df -h /                  # dung lượng ổ đĩa
```

**Khôi phục từ bản sao lưu** (cẩn thận: ghi đè dữ liệu hiện tại):

```bash
gunzip -c data/backups/db-YYYYMMDD-HHMM.sql.gz | $C exec -T db psql -U thiepcuoi -d thiepcuoi
sudo tar xzf data/backups/storage-YYYYMMDD-HHMM.tgz -C data
```

## Khi đông khách

Cả hệ thống đóng gói bằng Docker nên chuyển sang VPS trả phí (hoặc máy Oracle lớn hơn) chỉ cần: cài máy mới theo bước 4, chép thư mục `data/` sang, chạy `./deploy/deploy.sh`, đổi IP trong Cloudflare.
