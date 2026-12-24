FROM node:24-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm run build:cli

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_URL=/data/app.db
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/migrations ./migrations
COPY --from=build /app/dist ./dist
COPY docker-entrypoint.sh ./docker-entrypoint.sh
# Non-root user; only /data is writable (run with --read-only and --tmpfs /tmp).
RUN mkdir -p /data && chown node:node /data && chmod +x docker-entrypoint.sh \
    && mkdir -p .next && ln -sfn /tmp/next-cache .next/cache
USER node
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
