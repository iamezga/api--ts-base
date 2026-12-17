# syntax=docker/dockerfile:1

FROM node:22-alpine AS dependencies
RUN apk add --no-cache python3 make g++
WORKDIR /app
# HUSKY=0 skips the `prepare` git-hook install; the build context has no .git.
ENV HUSKY=0
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY tsconfig.json tsconfig.build.json ./
COPY prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
RUN npx prisma generate && npm run build

FROM dependencies AS migration
COPY prisma.config.ts ./
COPY prisma ./prisma
CMD ["npx", "prisma", "migrate", "deploy"]

FROM dependencies AS production
RUN npm prune --omit=dev

FROM node:22-alpine AS runtime
RUN apk add --no-cache dumb-init \
	&& addgroup -S app && adduser -S app -G app
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY --from=production --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/dist ./dist
COPY --from=build --chown=app:app /app/prisma ./prisma
USER app
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
