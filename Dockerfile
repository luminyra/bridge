# Deck serves the console and proxies the management APIs in /etc/deck/deck.json.
FROM node:24-alpine AS build
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY scripts ./scripts
COPY console/package.json ./console/
RUN node scripts/prepare-platform-sdks.mjs
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && node --input-type=module -e 'import {names} from "./src/places.ts"; console.log(JSON.stringify(names))' > /tmp/deck-service-names.json

FROM nginx:1.29-alpine
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/proxy.conf /etc/nginx/deck-proxy.conf
COPY deploy/berth.routes deploy/parley.routes deploy/pier.routes /etc/nginx/
COPY deploy/operator-config.js deploy/read-config.js /etc/nginx/deck/
COPY --from=build /tmp/deck-service-names.json /etc/nginx/deck/names.json
COPY deploy/services.envsh /docker-entrypoint.d/10-deck-services.envsh
COPY --from=build /src/dist /usr/share/nginx/html
