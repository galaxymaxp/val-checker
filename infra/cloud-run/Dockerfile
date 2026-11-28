# VAL Checker web app for Cloud Run (service `val-checker`, asia-southeast1).
# Build from the repository root:
#   docker buildx build --platform linux/amd64 -f infra/cloud-run/Dockerfile \
#     --build-arg NEXT_PUBLIC_SUPABASE_URL --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY .
# Only the root package `valorant-store-checker` is installed and built; the
# `desktop/` and `cloud-browser/` workspace packages are never part of this image.

FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
# Every workspace manifest is copied so the frozen lockfile validates, but the
# filter installs only the root app's dependencies.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY desktop/package.json desktop/package.json
COPY cloud-browser/package.json cloud-browser/package.json
RUN pnpm install --frozen-lockfile --filter valorant-store-checker

FROM dependencies AS build
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL}
ENV NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY}
COPY . .
# The public Supabase values are inlined into the client bundle, so refuse to
# build without a bare https origin and a browser-safe key.
RUN node -e 'const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL); if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) process.exit(1); const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""; if (!key.startsWith("sb_publishable_") && !key.startsWith("eyJ")) process.exit(1);' \
    && pnpm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=8080
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 8080
CMD ["node", "server.js"]
