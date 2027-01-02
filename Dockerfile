# Deck serves the console and proxies the management APIs in /etc/deck/deck.json.
FROM node:24-alpine AS source
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY console/package.json ./console/
RUN pnpm install --frozen-lockfile
COPY . .

FROM source AS mcp-build
RUN pnpm build:mcp

# deck-mcp, the MCP endpoint beside Deck: docker build --target mcp -t deck-mcp .
FROM node:24-alpine AS mcp
ENV NODE_ENV=production
COPY --from=mcp-build /src/mcp/dist/main.js /srv/deck-mcp/main.js
USER node
EXPOSE 8090
CMD ["node", "/srv/deck-mcp/main.js"]

FROM source AS build
RUN pnpm build && node --input-type=module -e 'import {names} from "./src/places.ts"; console.log(JSON.stringify(names))' > /tmp/deck-service-names.json

FROM nginx:1.29-alpine
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/proxy.conf /etc/nginx/deck-proxy.conf
COPY deploy/mcp-proxy.conf /etc/nginx/deck-mcp-proxy.conf
COPY deploy/*.routes /etc/nginx/
COPY deploy/operator-config.js deploy/read-config.js /etc/nginx/deck/
COPY --from=build /tmp/deck-service-names.json /etc/nginx/deck/names.json
COPY deploy/services.envsh /docker-entrypoint.d/10-deck-services.envsh
COPY --from=build /src/dist /usr/share/nginx/html
