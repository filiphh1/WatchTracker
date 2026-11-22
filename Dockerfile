# WatchTracker — production image (multi-stage).
#   Build:  docker build -t watchtracker .
#   Run:    see docs/INSTALL.md (Raspberry Pi / Home Assistant OS) — data in /data, certificates in /certs.
#
# Debian "slim" rather than Alpine: the native modules (better-sqlite3, bcrypt, sharp) ship ready-made
# binaries for Debian on both x86-64 and ARM64 (Raspberry Pi), so nothing has to be compiled on the Pi.

# ---------- 1. build: install everything, compile shared + server + client ----------
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
# --ignore-scripts: no third-party install scripts run during the build. The native modules ship
# ready-made binaries for linux-x64 and linux-arm64 and load them at runtime.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.base.json ./
COPY shared shared
COPY server server
COPY client client
RUN npm run build

# ---------- 2. production dependencies only (no TypeScript, Vite, test tools, React sources) ----------
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev --ignore-scripts --workspace=server --workspace=shared --include-workspace-root \
    --no-audit --no-fund

# ---------- 3. runtime ----------
FROM node:24-bookworm-slim
ENV NODE_ENV=production \
    PORT=3444 \
    DATA_DIR=/data \
    CERT_DIR=/certs
WORKDIR /app
COPY --from=deps /app/node_modules node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/shared/package.json shared/
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/server/package.json server/
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist

# Data folder owned by the unprivileged "node" user (uid 1000); the app never runs as root.
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3444

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD ["node", "server/dist/healthcheck.js"]

CMD ["node", "server/dist/index.js"]
