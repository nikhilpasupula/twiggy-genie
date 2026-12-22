# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
WORKDIR /app

# Install native build tools needed for better-sqlite3
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ curl \
  && rm -rf /var/lib/apt/lists/*

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/evals/package.json ./packages/evals/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

RUN npm install --no-audit --no-fund

# Copy source and dataset needed to compile & seed the API + /mcp server
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
COPY dataset ./dataset

RUN npm run build --workspace=@twiggy/shared \
  && npm run build --workspace=@twiggy/api

ENV NODE_ENV=production
ENV PORT=3001
ENV HOST=0.0.0.0
ENV DATABASE_URL=/data/twiggy.sqlite
ENV DATASET_DIR=/app/dataset

RUN mkdir -p /data

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3001/api/health || exit 1

CMD ["node", "apps/api/dist/index.js"]
