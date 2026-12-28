# deck as an nginx image, which serves the console and passes the services'
# APIs on. WARD_ISSUER is ward's issuer, DECK_APP the ID of deck's app
# there, and <SERVICE>_SERVER where a service's console API is; see README.md.
#
#	docker build -t deck .
#	docker run -p 8080:80 -e WARD_ISSUER=https://auth.example.com -e DECK_APP=... \
#	  -e WARD_SERVER=http://ward:8080 -e TILL_SERVER=http://till:8081 deck
FROM node:24-alpine AS build
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY console/package.json ./console/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM nginx:1.29-alpine
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/proxy.conf /etc/nginx/deck-proxy.conf
COPY deploy/berth.routes deploy/parley.routes /etc/nginx/
COPY deploy/services.envsh /docker-entrypoint.d/10-deck-services.envsh
COPY --from=build /src/dist /usr/share/nginx/html
