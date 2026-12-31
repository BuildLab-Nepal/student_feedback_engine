FROM node:20-bookworm-slim

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Prisma Client must exist before Next.js type-checks API routes.
# Prisma's config requires DATABASE_URL while loading, even though these build
# commands do not connect to a database. Keep this placeholder build-only.
RUN DATABASE_URL="postgresql://ci:ci@127.0.0.1:5432/ci?schema=public" npx prisma generate \
    && DATABASE_URL="postgresql://ci:ci@127.0.0.1:5432/ci?schema=public" npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

COPY docker-entrypoint.sh ./docker-entrypoint.sh

CMD ["sh", "/app/docker-entrypoint.sh"]
