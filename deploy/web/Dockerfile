# The hosted site's front door (ADR 0033): Caddy with the built frontend. Build from the
# repo root:
#   docker build -f deploy/web/Dockerfile --build-arg SITE_URL=https://example.org -t geo-quiz-web .
FROM node:24-alpine AS build
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend .
ARG SITE_URL
RUN test -n "$SITE_URL" && VITE_SITE_URL="$SITE_URL" npm run build
COPY deploy/web/csp.mjs deploy/web/compress.mjs /src/
RUN node /src/csp.mjs dist/index.html > /src/csp.caddy
RUN node /src/compress.mjs dist

FROM caddy:2-alpine
COPY deploy/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/csp.caddy /etc/caddy/csp.caddy
COPY --from=build /src/frontend/dist /srv
