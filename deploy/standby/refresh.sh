#!/bin/sh
# Replaces the standby database with the newest off-site backup. Safe to run again and again:
# it empties only the standby database, never production.
set -eu
cd /app/api
echo "Làm trống database dự phòng…"
node -e '
const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();
db.$executeRawUnsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;").then(() => db.$disconnect());
'
npx prisma migrate deploy
# tsx is a dev dependency, installed in the image.
npx tsx scripts/restore.ts r2:latest
echo "Xong. Database dự phòng khớp bản sao lưu mới nhất."
