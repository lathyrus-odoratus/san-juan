# ---- Build Stage ----
FROM node:22-alpine AS builder
LABEL project=san-juan
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npm run build

# ---- Production Stage ----
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

# 只複製 Nuxt 建置輸出
COPY --from=builder /app/.output ./.output

EXPOSE 3000

# Dokploy only keeps a new version once this passes; otherwise it rolls back.
# The service runs stop-first (rooms and sockets live in memory), so a deploy always drops connections.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/api/health" || exit 1

CMD ["node", ".output/server/index.mjs"]
