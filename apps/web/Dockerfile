FROM oven/bun:1-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock* turbo.json ./
COPY packages/config/package.json ./packages/config/
COPY packages/common/package.json ./packages/common/
COPY packages/validations/package.json ./packages/validations/
COPY apps/web/package.json ./apps/web/
RUN bun install

FROM deps AS dev
COPY packages ./packages
COPY apps/web ./apps/web
RUN bun --filter "@shareplate/common" build && \
    bun --filter "@shareplate/validations" build
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["bun", "run", "dev"]

FROM deps AS builder
# NEXT_PUBLIC_* values are inlined into the browser bundle at build time
# Same origin by default: Traefik routes /api to the API container
ARG NEXT_PUBLIC_API_URL=/api/v1
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_SUPPORT_EMAIL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV NEXT_PUBLIC_SUPPORT_EMAIL=$NEXT_PUBLIC_SUPPORT_EMAIL
ENV NEXT_TELEMETRY_DISABLED=1
# Fail early with a clear message: an empty value would be inlined and break prerendering
RUN for name in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; do \
      eval "value=\${$name:-}"; \
      if [ -z "$value" ]; then \
        echo "ERROR: build arg $name is empty. With Docker Compose, pass the env file:" >&2; \
        echo "  docker compose --env-file apps/web/.env.production -f docker-compose.prod.yml up -d --build" >&2; \
        exit 1; \
      fi; \
    done
COPY packages ./packages
COPY apps/web ./apps/web
RUN bun --filter "@shareplate/common" build && \
    bun --filter "@shareplate/validations" build && \
    bun --filter "@shareplate/web" build

# Production image: only Next.js's standalone server, static assets and public files
FROM oven/bun:1-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
# Listen on all interfaces (Docker sets HOSTNAME to the container ID otherwise)
ENV HOSTNAME=0.0.0.0
COPY --from=builder --chown=bun:bun /app/apps/web/.next/standalone ./
COPY --from=builder --chown=bun:bun /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=bun:bun /app/apps/web/public ./apps/web/public
USER bun
EXPOSE 3000
CMD ["bun", "apps/web/server.js"]
