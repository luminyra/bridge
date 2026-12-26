#!/bin/sh
# Starts the image, given by its name, in front of a stand-in for the services
# and checks what it passes on, what it does not, and which settings it refuses.
#
#	docker build -t bridge . && sh test/image.sh bridge
set -eu
image=$1
net=bridge-test-$$
trap 'docker rm -f "$net-echo" "$net-web" >/dev/null 2>&1; docker network rm "$net" >/dev/null 2>&1' EXIT
docker network create "$net" >/dev/null
docker run -d --name "$net-echo" --network "$net" --network-alias echo node:24-alpine node -e '
  require("node:http").createServer((q, r) => r.end(`${q.method} ${q.url} host=${q.headers.host} auth=${q.headers.authorization} origin=${q.headers.origin} cookie=${q.headers.cookie}`)).listen(8081)' >/dev/null
sleep 1
docker run -d --name "$net-web" --network "$net" -p 127.0.0.1::80 -e WARD_ISSUER=https://auth.example.com -e BRIDGE_APP=app \
    -e TILL_SERVER=http://echo:8081/ -e WEIR_SERVER=http://echo:8081/base -e COFFER_SERVER=http://echo:8081 -e COFFER_APP=machines \
    -e "CRATE_FILES=https://files.example.com https://img.example.com/" -e LARK_FILES=http://chat.example.com:9000 "$image" >/dev/null
web=http://$(docker port "$net-web" 80)
curl -fsS --retry 20 --retry-connrefused --retry-all-errors --retry-delay 1 -o /dev/null "$web/config.json"

failed=0
same() {
    [ "$2" = "$3" ] || { printf '%s\n  got  %s\n  want %s\n' "$1" "$2" "$3" >&2; failed=1; }
}
same "config.json" "$(curl -fsS "$web/config.json")" \
    '{"issuer":"https://auth.example.com","client_id":"app","look_domain":"","services":{"till":{"server":"/api/till/"},"weir":{"server":"/api/weir/"},"coffer":{"server":"/api/coffer/","client_id":"machines"}}}'
same "a request" "$(curl -fsS -X POST -H 'Authorization: Bearer x' -H 'Origin: https://b' -H 'Cookie: a=b' "$web/api/till/v1/payments/a%2Fb?q=1%20..")" \
    'POST /v1/payments/a%2Fb?q=1%20.. host=echo:8081 auth=Bearer x origin=undefined cookie=undefined'
same "a server with a path" "$(curl -fsS "$web/api/weir/weir/v1/models/openai%2Fgpt")" 'GET /base/weir/v1/models/openai%2Fgpt host=echo:8081 auth=undefined origin=undefined cookie=undefined'
for path in api/till/metrics api/till/v1/../metrics api/till/v1/%2e%2e/metrics api/till/v1/.%2E%2fmetrics api/x/../till/v1/me api/coffer/mcp api/bell/v1/admin/apps; do
    same "$path" "$(curl -s --path-as-is -o /dev/null -w '%{http_code}' "$web/$path")" 404
done
curl -sI "$web/" | grep -q "connect-src 'self' https://auth.example.com;" || { echo "the policy does not admit ward" >&2; failed=1; }
curl -sI "$web/" | grep -q "img-src 'self' data: https://images.luminyra.dev https://auth.example.com https://files.example.com https://img.example.com http://chat.example.com:9000;" || { echo "the policy does not admit the files" >&2; failed=1; }
for setting in "CRATE_FILES=https://a.example; script-src *" LARK_FILES=https://a.example/x 'LARK_FILES=*' TILL_SERVER=till:8081 'TILL_SERVER=http://a;b' 'BRIDGE_APP=a"b' NONE=1; do
    if timeout 10 docker run --rm -e WARD_ISSUER=https://a.example -e BRIDGE_APP=app -e WARD_SERVER=http://127.0.0.1:1 -e "$setting" "$image" >/dev/null 2>&1; then
        echo "$setting was taken" >&2
        failed=1
    fi
done
exit $failed
