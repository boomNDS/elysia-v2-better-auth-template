FROM oven/bun:1.5.0
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY src ./src
COPY scripts/migrate.ts scripts/admin-promote.ts ./scripts/
COPY drizzle ./drizzle
ENV NODE_ENV=production
USER bun
ENTRYPOINT ["bun"]
CMD ["src/index.ts"]
