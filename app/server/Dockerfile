# The khutbah backend as a container, for any host (Railway, Render, Fly.io, Koyeb, a VPS).
# Build from app/server, which holds everything the server needs:
#   docker build -t khutbah-server app/server
#   docker run -p 4000:4000 -e AUTH_SECRET=... -e ADMIN_TOKEN=... khutbah-server
# Settings come from the host's environment variables (see app/.env.example; DEPLOY.md).
# Without DATABASE_URL it falls back to PGlite in /app/data, which is lost on redeploy unless a
# volume is mounted there: use hosted Postgres (Neon) in production.
FROM node:24-slim

ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app

# Dependencies first, so code changes reuse this layer.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY . .
# data/: anonymous diagnostics (SQLite) and, without DATABASE_URL, PGlite. Written by the app user.
RUN mkdir -p data && chown -R node:node data

USER node
EXPOSE 4000

# The host's PORT is honoured (index.mjs listens on 0.0.0.0:$PORT). No curl in slim images: Node's fetch.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node", "index.mjs"]
