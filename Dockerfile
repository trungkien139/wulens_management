# wu.lens standby: the web app with the API running inside it, the same way it runs on Vercel.
# Needs DATABASE_URL, WULENS_USER and WULENS_PASSWORD (use the same values as production so people stay signed in).
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY api/package.json api/package-lock.json api/
COPY web/package.json web/package-lock.json web/
RUN npm ci --prefix api && npm ci --prefix web
COPY api api
COPY web web
RUN npm run build --prefix api && npm run build --prefix web
ENV NODE_ENV=production API_EMBEDDED=1 PORT=3000 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app/web
EXPOSE 3000
# A fresh standby database gets its tables first, then the app starts.
CMD ["sh", "-c", "(cd ../api && npx prisma migrate deploy) && npx next start -p 3000"]
