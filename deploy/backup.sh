#!/usr/bin/env bash
# Sao lưu database + ảnh/nhạc vào data/backups, giữ 14 ngày gần nhất.
# Chạy tự động mỗi đêm (crontab -e):
#   0 3 * * * /home/ubuntu/amoframe/deploy/backup.sh >> /home/ubuntu/backup.log 2>&1
# Nên chép thêm thư mục data/backups ra ngoài máy chủ (Google Drive, máy cá nhân...) định kỳ.
set -euo pipefail
cd "$(dirname "$0")/.."

C="docker compose --env-file deploy/prod.env -f docker-compose.prod.yml"
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p data/backups

$C exec -T db pg_dump -U thiepcuoi -d thiepcuoi --no-owner | gzip > "data/backups/db-$STAMP.sql.gz"
tar czf "data/backups/storage-$STAMP.tgz" -C data storage

find data/backups -type f -mtime +14 -delete
echo "$(date '+%F %T') sao lưu xong: db-$STAMP.sql.gz, storage-$STAMP.tgz"
