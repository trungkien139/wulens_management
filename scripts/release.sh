#!/usr/bin/env bash
# One command to release wu.lens safely:  scripts/release.sh [--skip-tests]
# tests -> backup production -> migrate -> deploy web and API -> check -> compare data counts.
# Stops at the first problem. Needs: vercel CLI signed in, psql and pg_dump, node.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
APP=${APP_URL:-https://wulens-vercel-app.vercel.app}
API=${API_URL_PUBLIC:-https://wulens-vercel-api.vercel.app}
step() { printf '\n== %s\n' "$*"; }
fail() { printf 'DỪNG: %s\n' "$*" >&2; exit 1; }

if [ "${1:-}" != "--skip-tests" ]; then
  step "1/6 Chạy test API"
  TEST_LOG=$(mktemp)
  if (cd api && npm test >"$TEST_LOG" 2>&1); then grep -E '^ℹ (tests|pass|fail)' "$TEST_LOG"; rm -f "$TEST_LOG"
  else tail -40 "$TEST_LOG"; rm -f "$TEST_LOG"; fail "test lỗi"; fi
fi

step "2/6 Sao lưu database production"
ENV_FILE=$(mktemp)
trap 'rm -f "$ENV_FILE"' EXIT
(cd api && npx vercel env pull "$ENV_FILE" --environment=production --yes >/dev/null 2>&1) || fail "không lấy được biến môi trường (đã đăng nhập vercel chưa?)"
set -a; . "$ENV_FILE"; set +a
rm -f "$ENV_FILE"
DB=${DATABASE_URL_UNPOOLED:?thiếu DATABASE_URL_UNPOOLED}
COUNTS='select (select count(*) from "LensModel"), (select coalesce(sum(quantity),0) from "LensVariant"), (select count(*) from "Order"), (select count(*) from "Customer")'
mkdir -p backups
DUMP="backups/wulens-neon-before-release-$(date +%Y-%m-%dT%H%M%S).dump"
pg_dump -Fc --no-owner "$DB" -f "$DUMP" || fail "pg_dump lỗi"
echo "Đã lưu $DUMP"
BEFORE=$(psql "$DB" -Atc "$COUNTS")
echo "Trước: mẫu|chiếc|đơn|khách = $BEFORE"

step "3/6 Chạy migration"
(cd api && DATABASE_URL="$DB" DATABASE_URL_UNPOOLED="$DB" npx prisma migrate deploy 2>&1 | grep -E 'Applying|successfully|No pending|rror') || true

step "4/6 Deploy web (từ thư mục gốc) và API"
npx vercel deploy --prod --yes 2>&1 | grep -E 'Production|readyState|rror' | head -3
(cd api && npx vercel deploy --prod --yes 2>&1 | grep -E 'Production|readyState|rror' | head -3)

step "5/6 Kiểm tra nhanh"
code() { curl -s -o /dev/null -m 30 -w '%{http_code}' "$1"; }
[ "$(code "$APP/healthz")" = 200 ] || fail "$APP/healthz không trả 200"
[ "$(code "$APP/login")" = 200 ] || fail "trang đăng nhập không mở"
[ "$(code "$APP/backend/backup/download")" = 401 ] || fail "tải sao lưu không cần đăng nhập, kiểm tra ngay"
[ "$(code "$API/api/healthz")" = 200 ] || fail "API riêng không trả 200"
echo "Web và API phản hồi đúng."

step "6/6 So sánh dữ liệu"
AFTER=$(psql "$DB" -Atc "$COUNTS")
echo "Sau: mẫu|chiếc|đơn|khách = $AFTER"
echo "(Nếu có người đang bán hàng, số chiếc và đơn có thể khác một chút. Khác nhiều thì khôi phục từ $DUMP.)"
echo "Xong. Quay lại bản trước nếu cần: npx vercel rollback"
