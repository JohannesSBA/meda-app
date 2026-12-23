# The image Meda runs from everywhere: `npm run docker:up`, CI and production (docs/local-setup.md, step 13).
# Building needs no settings and no secrets; the app reads its settings when it starts.

FROM node:22-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Not `npm run build`, which also emails the owner about the build.
RUN BUILD_STANDALONE=1 npx next build
# Git keeps no empty folders, and the copy below needs this one even when Meda has no files in it.
RUN mkdir -p public

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production APP_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# For the migrations. The server's own files hold only the parts of drizzle-orm it uses.
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/scripts/migrate.mjs ./scripts/migrate.mjs
COPY --from=build /app/node_modules/drizzle-orm ./node_modules/drizzle-orm
# Next.js keeps its image and page cache here.
RUN mkdir -p .next/cache && chown -R node:node .next
USER node
# The commit this was built from, for the "app started" email: docker build --build-arg APP_COMMIT=$(git rev-parse HEAD).
ARG APP_COMMIT
ENV APP_COMMIT=$APP_COMMIT
EXPOSE 3000
# exec: the server gets the stop signal itself and can finish what it is doing.
CMD ["sh", "-c", "node scripts/migrate.mjs && exec node server.js"]
