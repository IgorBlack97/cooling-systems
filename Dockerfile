# The CRM and its MySQL in one image: a Home Assistant app is a single container.
FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN BUILD_STANDALONE=1 pnpm build \
  && cp node_modules/.pnpm/@dbmate+linux-*/node_modules/@dbmate/linux-*/bin/dbmate /usr/local/bin/dbmate

# The same MySQL as in docker-compose.yml, without the tools the server does not need.
FROM mysql:8.4 AS mysql
RUN rm -rf /usr/bin/mysqlsh /usr/lib/mysqlsh /usr/lib64/mysqlsh /usr/libexec/mysqlsh /usr/share/mysqlsh \
  && echo 'app:x:10001:10001::/app:/sbin/nologin' >> /etc/passwd \
  && echo 'app:x:10001:' >> /etc/group

# Copied into an empty image to drop the volume declared by mysql: the data lives in /data.
FROM scratch
COPY --from=mysql / /
COPY --from=build /usr/local/bin/node /usr/local/bin/dbmate /usr/local/bin/
COPY --from=build /app/.next/standalone /app
COPY --from=build /app/.next/static /app/.next/static
COPY db/migrations /app/db/migrations
COPY docker/mysql.cnf /etc/mysql/conf.d/cooling-crm.cnf
COPY docker/run.mjs /run.mjs
ENV PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
CMD ["node", "/run.mjs"]
