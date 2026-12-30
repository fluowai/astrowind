# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package*.json ./
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build
RUN npx esbuild src/lib/server/db/index.ts --bundle --platform=node --format=esm --target=node22 --external:pg --external:node:* --alias:~=./src --outfile=dist-scripts/db.mjs

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4321

# Cria usuário sem privilégios e diretório para SQLite opcional
RUN addgroup -S lancapage && adduser -S lancapage -G lancapage && mkdir -p /app/data && chown -R lancapage:lancapage /app/data

COPY --from=build --chown=lancapage:lancapage /app/dist ./dist
COPY --from=build --chown=lancapage:lancapage /app/dist-scripts ./dist-scripts
COPY --from=build --chown=lancapage:lancapage /app/node_modules ./node_modules
COPY --from=build --chown=lancapage:lancapage /app/package.json ./package.json
COPY --from=build --chown=lancapage:lancapage /app/scripts ./scripts

USER lancapage
EXPOSE 4321

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4321) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "./dist/server/entry.mjs"]
