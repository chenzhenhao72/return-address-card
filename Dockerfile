FROM node:24.20.0-bookworm-slim AS base
WORKDIR /app
FROM base AS webbuild
COPY web/package*.json web/
RUN cd web && npm ci --no-audit --no-fund
COPY web web
RUN cd web && npm run build
FROM base AS runtime
ENV NODE_ENV=production PORT=3000 STATIC_DIR=/app/web/dist
COPY server/package*.json server/
RUN cd server && npm ci --omit=dev --no-audit --no-fund
COPY render/package*.json render/
RUN cd render && npm ci --omit=dev --include=optional --no-audit --no-fund
COPY server server
COPY render render
COPY --from=webbuild /app/web/dist web/dist
USER node
CMD ["node","server/index.mjs"]
