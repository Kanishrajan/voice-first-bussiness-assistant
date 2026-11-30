# syntax=docker/dockerfile:1

# Stage 1: Install all dependencies and build Vite React frontend
FROM node:22-bookworm-slim AS builder
WORKDIR /app
ENV NODE_ENV=development

COPY package.json package-lock.json* bun.lock* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

COPY index.html tsconfig.json vite.config.ts server.ts ./
COPY src ./src
COPY public ./public

RUN npm run build

# Stage 2: Install production-only dependencies
FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev --no-audit --no-fund; else npm install --omit=dev --no-audit --no-fund; fi

# Stage 3: Minimal production runtime image
FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json server.ts ./
COPY --chown=node:node src/server ./src/server
COPY --chown=node:node src/db ./src/db
COPY --chown=node:node src/lib/supabase/server.ts ./src/lib/supabase/server.ts
COPY --chown=node:node src/types ./src/types
COPY --chown=node:node src/validators ./src/validators

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["./node_modules/.bin/tsx", "server.ts"]
