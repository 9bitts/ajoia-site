FROM node:20-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM node:20-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build?schema=public"
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate && npm run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update -y && apt-get install -y openssl ca-certificates gosu && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /data/uploads && chown -R node:node /data

COPY --from=builder /app/package.json ./
COPY --from=builder /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/private/midiakit ./private/midiakit
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/scripts/link-columnist-photos.js ./scripts/link-columnist-photos.js
COPY --from=builder /app/next.config.ts ./
COPY --from=builder /app/src/lib/image-loader.ts ./src/lib/image-loader.ts
COPY --from=builder /app/src/assets/fonts ./src/assets/fonts
COPY scripts/docker-entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 3000
ENV HOSTNAME=0.0.0.0
ENV UPLOAD_DIR=/data/uploads
ENV ASSOCIATE_PRIVATE_DIR=/data/associados

ENTRYPOINT ["/entrypoint.sh"]
CMD ["sh", "-c", "npx prisma db push --skip-generate --accept-data-loss && node scripts/link-columnist-photos.js && npm run start -- -p ${PORT:-3000}"]
