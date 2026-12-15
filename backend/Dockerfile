# Stage 1: Install production dependencies cleanly
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# Stage 2: Minimal non-root runtime image
FROM node:20-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=4000

# Harden runtime image: patch Alpine packages and remove unused npm/npx CLI from production image
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
    && addgroup -S freshmart && adduser -S freshmart -G freshmart

COPY --from=deps /app/node_modules ./node_modules
COPY package*.json ./
COPY src ./src

USER freshmart
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1

CMD ["node", "src/server.js"]
