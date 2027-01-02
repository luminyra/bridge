#!/bin/sh
# Starts the image, given by its name, in front of a stand-in for the services
# and checks what it passes on, what it does not, and which settings it refuses.
# The image of deck-mcp, the second, starts behind it.
#
#	docker build -t deck . && docker build --target mcp -t deck-mcp .
#	sh test/image.sh deck deck-mcp
set -eu
image=$1
mcp_image=$2
net=deck-test-$$
trap 'docker rm -f "$net-echo" "$net-secure" "$net-web" "$net-mcp" >/dev/null 2>&1; docker network rm "$net" >/dev/null 2>&1' EXIT
docker network create "$net" >/dev/null
docker run -d --name "$net-echo" --network "$net" --network-alias echo node:24-alpine node -e '
  require("node:http").createServer((q, r) => q.resume().on("end", () => r.end(`${q.method} ${q.url} host=${q.headers.host} auth=${q.headers.authorization} origin=${q.headers.origin} cookie=${q.headers.cookie}`))).listen(8081)' >/dev/null
sleep 1
docker run -d --name "$net-web" --network "$net" -p 127.0.0.1::80 -e WARD_ISSUER=https://auth.example.com -e DECK_APP=app \
    -e PARLEY_SERVER=http://echo:8081 -e BEACON_SERVER=http://echo:8081 -e FLEET_SERVER=http://echo:8081 -e BERTH_SERVER=http://echo:8081 -e BERTH_APP=plugins \
    -e ATOLL_SERVER=http://echo:8081 -e ISLE_SERVER=http://echo:8081 -e PIER_SERVER=http://echo:8081 -e PIER_APP=pier-operators \
    -e CREW_SERVER=http://echo:8081 -e TIDE_SERVER=http://echo:8081 -e TUG_SERVER=http://echo:8081 \
    -e TILL_SERVER=http://echo:8081/ -e WEIR_SERVER=http://echo:8081/base -e COFFER_SERVER=http://echo:8081 -e COFFER_APP=machines \
    -e "DECK_INTERNAL_APP_IDS=staff-ops review.tools" -e WEIR_PUBLIC_URL=https://models.example.com/relay \
    -e MCP_SERVER=http://echo:8081 -e MCP_PUBLIC_URL=https://deck.example.com/mcp \
    -e "CRATE_FILES=https://files.example.com https://img.example.com/" -e LARK_FILES=http://chat.example.com:9000 "$image" >/dev/null
web=http://$(docker port "$net-web" 80)
curl -fsS --retry 20 --retry-connrefused --retry-all-errors --retry-delay 1 -o /dev/null "$web/config.json"

failed=0
same() {
    [ "$2" = "$3" ] || { printf '%s\n  got  %s\n  want %s\n' "$1" "$2" "$3" >&2; failed=1; }
}
operations=
for name in atoll isle crew tide tug; do
    operations="$operations,\"$name\":{\"server\":\"/api/$name/\"}"
done
same "config.json" "$(curl -fsS "$web/config.json")" \
    '{"issuer":"https://auth.example.com","client_id":"app","look_domain":"","internal_app_ids":["staff-ops","review.tools"],"services":{"till":{"server":"/api/till/"},"beacon":{"server":"/api/beacon/"},"parley":{"server":"/api/parley/"},"weir":{"server":"/api/weir/","public_url":"https://models.example.com/relay"},"coffer":{"server":"/api/coffer/","client_id":"machines"},"fleet":{"server":"/api/fleet/"},"berth":{"server":"/api/berth/","client_id":"plugins"}'"$operations"',"pier":{"server":"/api/pier/","client_id":"pier-operators"}}}'
# Every call of the console, and what stays closed around it.
while read -r verdict method url; do
    case "$verdict" in
    pass) same "$method $url" "$(curl -s --path-as-is -X "$method" "$web$url")" "$method /${url#/api/*/} host=echo:8081 auth=undefined origin=undefined cookie=undefined" ;;
    refuse) same "$method $url" "$(curl -s --path-as-is -X "$method" -o /dev/null -w '%{http_code}' "$web$url")" 404 ;;
    esac
done < "$(dirname "$0")/proxy-requests.txt"
# deck-mcp refuses pages of other sites itself, so it sees the Origin.
while read -r verdict method url; do
    case "$verdict" in
    pass) same "$method $url" "$(curl -s --path-as-is -X "$method" -H 'Authorization: Bearer x' -H 'Origin: https://b' -H 'Cookie: a=b' "$web$url")" "$method $url host=echo:8081 auth=Bearer x origin=https://b cookie=undefined" ;;
    refuse) case "$(curl -s --path-as-is -X "$method" "$web$url")" in *host=echo*) same "$method $url" passed refused ;; esac ;;
    esac
done < "$(dirname "$0")/mcp-requests.txt"
# It takes a plugin with its files, as berth does, and no more.
same "a large call" "$(head -c 6500000 /dev/zero | tr '\0' A | curl -s -o /dev/null -w '%{http_code}' --data-binary @- "$web/mcp")" 200
same "too large a call" "$(head -c 7500000 /dev/zero | tr '\0' A | curl -s -o /dev/null -w '%{http_code}' --data-binary @- "$web/mcp")" 413
for path in operator 'enrollments?app_id=store-1' 'overview?app_id=store-1' 'sessions?app_id=store-1' 'sessions?app_id=store-1&kind=video&status=open&q=design+%26+%E4%BC%9A&before=01944000-0000-7000-8000-000000000001' 'sessions/01944000-0000-7000-8000-000000000001/presence?app_id=store-1' 'sessions/ab-cd/people?app_id=store-1&offset=20' 'users/ab-cd/sessions?app_id=store-1'; do
    same "Parley $path" "$(curl -fsS "$web/api/parley/v1/admin/$path" -H 'Authorization: Bearer operator')" "GET /v1/admin/$path host=echo:8081 auth=Bearer operator origin=undefined cookie=undefined"
done
for method in POST DELETE; do
    path='v1/admin/sessions/ab-cd/user-links?app_id=store-1'
    same "Parley $method user link" "$(curl -fsS -X "$method" "$web/api/parley/$path")" "$method /$path host=echo:8081 auth=undefined origin=undefined cookie=undefined"
done
for op in 'GET v1/admin/sessions/ab-cd/user-links?app_id=x' 'PUT v1/admin/sessions/ab-cd/user-links?app_id=x' 'POST v1/admin/sessions/ab-cd/user-links?app_id=x&app_id=y' 'GET v1/admin/sessions/ab-cd/people?app_id=x&other=y' 'POST v1/admin/users/ab-cd/sessions?app_id=x' 'POST v1/admin/sessions?app_id=store-1' 'GET v1/admin/sessions?app_id=x&app_id=y' 'GET v1/admin/sessions?app_id=x&token=yes' 'GET v1/admin/sessions/bad/presence' 'POST v1/admin/operator' 'GET v1/admin/overview' 'GET v1/admin/overview?app_id=x&app_id=y' 'GET v1/backend/meetings' 'GET v1/guest/ticket'; do
    same "Parley $op" "$(curl -s -X "${op%% *}" -o /dev/null -w '%{http_code}' "$web/api/parley/${op#* }")" 404
done
same "Parley enrollment" "$(curl -s -X POST -o /dev/null -w '%{http_code}' "$web/api/parley/v1/admin/enrollments")" 200
same "Pier operator status" "$(curl -fsS "$web/api/pier/v1/admin/status" -H 'Authorization: Bearer operator' -H 'Cookie: session=local' -H 'Origin: https://deck.example.com')" 'GET /v1/admin/status host=echo:8081 auth=Bearer operator origin=undefined cookie=undefined'
for op in 'GET cluster' 'GET audit' 'GET devices?node=us%2Bwest&offset=100' 'POST drain' 'POST publish' 'POST rollback' 'POST kick'; do
    same "Pier $op" "$(curl -s --path-as-is -X "${op%% *}" -o /dev/null -w '%{http_code}' "$web/api/pier/v1/admin/${op#* }")" 200
done
for op in 'GET v1/admin/kick' 'POST v1/admin/audit' 'GET v1/admin/devices?node=x&offset=0&run=yes' 'POST v1/admin/status' 'PUT v1/admin/status' 'DELETE v1/admin/status' 'OPTIONS v1/admin/status' 'GET status' 'GET metrics' 'GET readyz' 'GET livez' 'GET v1/admin/commands' 'GET v1/admin/status/raw' 'GET v1/admin/status?app_id=shop'; do
    same "Pier $op" "$(curl -s --path-as-is -X "${op%% *}" -o /dev/null -w '%{http_code}' "$web/api/pier/${op#* }")" 404
done
same "Pier HEAD" "$(curl -sI -o /dev/null -w '%{http_code}' "$web/api/pier/v1/admin/status")" 404
same "Beacon operator" "$(curl -fsS "$web/api/beacon/v1/admin/operator" -H "Authorization: Bearer example")" "GET /v1/admin/operator host=echo:8081 auth=Bearer example origin=undefined cookie=undefined"
for path in v1/events r/code v1/admin/../events v1/administer; do
    same "$path" "$(curl -s --path-as-is -o /dev/null -w '%{http_code}' "$web/api/beacon/$path")" 404
done
for name in crew tide tug; do
    same "$name snapshot" "$(curl -fsS "$web/api/$name/api/$name")" "GET /api/$name host=echo:8081 auth=undefined origin=undefined cookie=undefined"
    same "$name is read-only" "$(curl -s -X POST -o /dev/null -w '%{http_code}' "$web/api/$name/api/$name")" 404
done
for op in "GET atoll/v1/templates" "GET atoll/v1/leases" "POST atoll/v1/leases" "POST atoll/v1/leases/ab-cd/extend" \
    "DELETE atoll/v1/leases/ab-cd" "GET isle/v1/leases" "GET isle/v1/leases/ab-cd/stats"; do
    same "$op" "$(curl -s -X "${op%% *}" -o /dev/null -w '%{http_code}' "$web/api/${op#* }")" 200
done
for name in atoll isle; do
    same "$name active leases" "$(curl -fsS "$web/api/$name/v1/leases?active=true")" "GET /v1/leases?active=true host=echo:8081 auth=undefined origin=undefined cookie=undefined"
    same "$name active leases are read-only" "$(curl -s -X POST -o /dev/null -w '%{http_code}' "$web/api/$name/v1/leases?active=true")" 404
    same "$name other lease filters" "$(curl -s -o /dev/null -w '%{http_code}' "$web/api/$name/v1/leases?active=true&other=1")" 404
done
for path in atoll/v1/leases/ab/commands atoll/v1/leases/ab/files isle/v1/leases/ab/previews crew/crew/ tide/api/tide/extra tug/api/tug/extra; do
    same "$path" "$(curl -s -o /dev/null -w '%{http_code}' "$web/api/$path")" 404
done
same "Isle is read-only" "$(curl -s -X POST -o /dev/null -w '%{http_code}' "$web/api/isle/v1/leases")" 404
for op in "GET plugins?kind=search" "GET console/me" "GET console/enrollments?app_id=store-1" "POST console/enrollments" "PATCH installs/i1" "POST approvals/a1:decide" "PUT installs/i1/credentials/token" "POST console/plugins/pkg/versions/1.0.0%2Bmeta:review"; do
    same "$op" "$(curl -s -X "${op%% *}" -o /dev/null -w '%{http_code}' "$web/api/berth/v1/${op#* }")" 200
done
for op in "GET v1/admin/plugins" "GET mcp" "POST v1/bridge/tools/x:call" "DELETE v1/plugins" "GET v1/plugins/x%2Fy" "GET v1/console/../admin/sources" "GET v1/console/plugins:import"; do
    same "$op" "$(curl -s --path-as-is -X "${op%% *}" -o /dev/null -w '%{http_code}' "$web/api/berth/${op#* }")" 404
done
# Only the package imports accept a larger body, each of its own size.
package_status() {
    docker exec "$net-echo" node -e 'process.stdout.write(JSON.stringify({tarball: Buffer.alloc(Number(process.argv[1]) * 1024 ** 2).toString("base64")}))' "$1" |
        curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' --data-binary @- "$web/api/berth/v1/console/$2"
}
same "Berth import at the default limit" "$(package_status 20 plugins:import)" 200
same "Berth import above the proxy limit" "$(package_status 21 plugins:import)" 413
same "Berth remote manifests keep the ordinary limit" "$(package_status 3 plugins:addRemote)" 413
same "Berth official package at the limit" "$(package_status 4 app/official)" 200
same "Berth official package above the proxy limit" "$(package_status 5 app/official)" 413
same "fleet API" "$(curl -fsS -H 'Authorization: Bearer x' "$web/api/fleet/api/info")" \
        'GET /api/info host=echo:8081 auth=Bearer x origin=undefined cookie=undefined'
same "crew is private" "$(curl -s -o /dev/null -w '%{http_code}' "$web/api/fleet/crew/")" 404
same "a request" "$(curl -fsS -X POST -H 'Authorization: Bearer x' -H 'Origin: https://b' -H 'Cookie: a=b' "$web/api/till/v1/payments/a%2Fb?q=1%20..")" \
    'POST /v1/payments/a%2Fb?q=1%20.. host=echo:8081 auth=Bearer x origin=undefined cookie=undefined'
same "a server with a path" "$(curl -fsS "$web/api/weir/weir/v1/models/openai%2Fgpt")" 'GET /base/weir/v1/models/openai%2Fgpt host=echo:8081 auth=undefined origin=undefined cookie=undefined'
for path in api/till/metrics api/till/v1/../metrics api/till/v1/%2e%2e/metrics api/till/v1/.%2E%2fmetrics api/x/../till/v1/me api/coffer/mcp api/bell/v1/admin/apps; do
    same "$path" "$(curl -s --path-as-is -o /dev/null -w '%{http_code}' "$web/$path")" 404
done
curl -sI "$web/" | grep -q "connect-src 'self' https://auth.example.com;" || { echo "the policy does not admit ward" >&2; failed=1; }
curl -sI "$web/" | grep -q "img-src 'self' data: https://images.luminyra.dev https://auth.example.com https://files.example.com https://img.example.com http://chat.example.com:9000;" || { echo "the policy does not admit the files" >&2; failed=1; }
# Test the entrypoint with nginx -t so a running web server cannot mask an
# invalid setting. The base configuration must start without any override.
check() {
    docker run --rm -e WARD_ISSUER=https://a.example -e DECK_APP=app -e WARD_SERVER=http://127.0.0.1:1 "$@" "$image" nginx -t
}
check >/dev/null
for setting in 'DECK_INTERNAL_APP_IDS=valid "bad"' 'DECK_INTERNAL_APP_IDS=*' "CRATE_FILES=https://a.example; script-src *" LARK_FILES=https://a.example/x 'LARK_FILES=*' TILL_SERVER=till:8081 'TILL_SERVER=http://a;b' 'DECK_APP=a"b' WEIR_PUBLIC_URL=http://models.example 'WEIR_PUBLIC_URL=https://secret@models.example' WARD_SERVER= \
    MCP_SERVER=deck-mcp:8090 MCP_SERVER=http://deck-mcp:8090/mcp 'MCP_SERVER=http://a;b'; do
    if check -e "$setting" >/dev/null 2>&1; then
        echo "$setting was taken" >&2
        failed=1
    fi
done
shown() {
    docker run --rm -e WARD_ISSUER=https://a.example -e DECK_APP=app -e "TILL_SERVER=$1" "$image" nginx -T 2>/dev/null
}
# An IPv6 upstream without a port gets that of its scheme, like any other.
for at in 'https://[fd00::10] [fd00::10]:443' 'https://[fd00::10]:8443 [fd00::10]:8443' 'http://[fd00::10]/base [fd00::10]:80' 'https://10.0.0.1 10.0.0.1:443' 'https://10.0.0.1:8443 10.0.0.1:8443'; do
    same "upstream of ${at% *}" "$(shown "${at% *}" | sed -n 's/^upstream deck_till { server \([^;]*\);.*/\1/p')" "${at#* }"
done
same "the certificate name of an IPv6 upstream" "$(shown 'https://[fd00::10]' | grep -c 'proxy_ssl_name \[fd00::10\];')" 1
# Over https an upstream must show a certificate for its name from an authority
# that Deck trusts, or it gets no request, the operator's token least of all.
config_dir=$(mktemp -d)
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 2 -subj /CN=secure.internal \
    -addext subjectAltName=DNS:secure.internal -keyout "$config_dir/key.pem" -out "$config_dir/ca.pem" 2>/dev/null
chmod 755 "$config_dir"; chmod 644 "$config_dir/key.pem" "$config_dir/ca.pem"
docker run -d --name "$net-secure" --network "$net" --network-alias secure.internal --network-alias other.internal -v "$config_dir:/tls:ro" node:24-alpine node -e '
  const fs = require("node:fs");
  require("node:https").createServer({ key: fs.readFileSync("/tls/key.pem"), cert: fs.readFileSync("/tls/ca.pem") }, (q, r) => { console.log("asked"); r.end(`${q.url} auth=${q.headers.authorization}`); }).listen(8443)' >/dev/null
sleep 1
secure() {
    docker rm -f "$net-web" >/dev/null
    docker run -d --name "$net-web" --network "$net" -p 127.0.0.1::80 -v "$config_dir:/tls:ro" -e WARD_ISSUER=https://auth.example.com -e DECK_APP=app "$@" "$image" >/dev/null
    web=http://$(docker port "$net-web" 80)
    curl -fsS --retry 20 --retry-connrefused --retry-all-errors --retry-delay 1 -o /dev/null "$web/config.json"
    curl -s -w ' %{http_code}' -H 'Authorization: Bearer x' "$web/api/till/v1/me" | tail -n 1
}
refused() { case "$2" in *' 502') ;; *) same "$1" "$2" 502 ;; esac; }
refused "a certificate of an unknown authority" "$(secure -e TILL_SERVER=https://secure.internal:8443)"
refused "a certificate for another name" "$(secure -e TILL_SERVER=https://other.internal:8443 -e UPSTREAM_CA_FILE=/tls/ca.pem)"
same "requests sent to unproven upstreams" "$(docker logs "$net-secure" 2>&1)" ""
same "a private authority" "$(secure -e TILL_SERVER=https://secure.internal:8443 -e UPSTREAM_CA_FILE=/tls/ca.pem)" "/v1/me auth=Bearer x 200"
same "a certificate for the name set" "$(secure -e TILL_SERVER=https://other.internal:8443 -e TILL_TLS_NAME=secure.internal -e UPSTREAM_CA_FILE=/tls/ca.pem)" "/v1/me auth=Bearer x 200"
for setting in UPSTREAM_CA_FILE=/missing.pem UPSTREAM_CA_FILE=/etc/hosts 'TILL_TLS_NAME=a;b'; do
    if check -e TILL_SERVER=https://10.0.0.1 -e "$setting" >/dev/null 2>&1; then
        echo "$setting was taken" >&2
        failed=1
    fi
done
rm "$config_dir/key.pem" "$config_dir/ca.pem"; rmdir "$config_dir"
# The mounted operator file selects both the visible services and the upstreams.
config_dir=$(mktemp -d)
file="$config_dir/deck.json"
cat > "$file" <<'JSON'
{"issuer":"https://auth.example.com","client_id":"from-file","internal_app_ids":["ops.file"],"services":{"till":{"upstream":"http://echo:8081/base"},"weir":{"upstream":"http://echo:8081","client_id":"models","public_url":"https://models.example.com"}}}
JSON
docker rm -f "$net-web" >/dev/null
docker run -d --name "$net-web" --network "$net" -p 127.0.0.1::80 -v "$file:/etc/deck/deck.json:ro" \
    -e DECK_INTERNAL_APP_IDS=ignored -e PIER_SERVER=http://unused.invalid -e BELL_SERVER=http://unused.invalid -e TILL_SERVER=http://unused.invalid "$image" >/dev/null
web=http://$(docker port "$net-web" 80)
curl -fsS --retry 20 --retry-connrefused --retry-all-errors --retry-delay 1 -o /dev/null "$web/config.json"
same "public file config" "$(curl -fsS "$web/config.json")" '{"issuer":"https://auth.example.com","client_id":"from-file","look_domain":"","internal_app_ids":["ops.file"],"services":{"till":{"server":"/api/till/"},"weir":{"server":"/api/weir/","client_id":"models","public_url":"https://models.example.com"}}}'
same "file upstream" "$(curl -fsS "$web/api/till/v1/me")" 'GET /base/v1/me host=echo:8081 auth=undefined origin=undefined cookie=undefined'
same "omitted service" "$(curl -s -o /dev/null -w '%{http_code}' "$web/api/bell/v1/admin/apps")" 404
same "omitted Pier" "$(curl -s -o /dev/null -w '%{http_code}' "$web/api/pier/v1/admin/status")" 404
same "no MCP endpoint without one in the file" "$(curl -s "$web/mcp" | grep -c host=)" 0
# deck-mcp takes the same file. Nothing here answers for ward, so a request
# gets as far as the sign-in.
sed -i.bak 's#"services"#"mcp":{"upstream":"http://mcp:8090","public_url":"https://deck.example.com/mcp"},"services"#' "$file"; rm "$file.bak"
docker run -d --name "$net-mcp" --network "$net" --network-alias mcp -v "$file:/etc/deck/deck.json:ro" "$mcp_image" >/dev/null
docker rm -f "$net-web" >/dev/null
docker run -d --name "$net-web" --network "$net" -p 127.0.0.1::80 -v "$file:/etc/deck/deck.json:ro" "$image" >/dev/null
web=http://$(docker port "$net-web" 80)
curl -fsS --retry 20 --retry-connrefused --retry-all-errors --retry-delay 1 -o /dev/null "$web/.well-known/oauth-protected-resource"
same "the public config without deck-mcp" "$(curl -fsS "$web/config.json" | grep -c mcp)" 0
for path in /mcp /mcp/weir; do
    same "the sign-in of $path" "$(curl -s -X POST -D - -o /dev/null "$web$path" | tr -d '\r' | sed -n -e '1s/.* \([0-9]*\) .*/\1/p' -e 's/.*resource_metadata=//p')" "401
\"https://deck.example.com/.well-known/oauth-protected-resource$path\""
done
same "the metadata" "$(curl -fsS "$web/.well-known/oauth-protected-resource/mcp/weir")" '{"resource":"https://deck.example.com/mcp/weir","authorization_servers":["https://auth.example.com"],"bearer_methods_supported":["header"],"resource_name":"Deck: weir"}'
same "a service without a sign-in of its own" "$(curl -s -X POST -o /dev/null -w '%{http_code}' "$web/mcp/till")" 404
if docker run --rm -e WARD_ISSUER=https://a.example -e DECK_APP=app -e TILL_SERVER=http://till "$mcp_image" >/dev/null 2>&1; then echo "deck-mcp started without its public URL" >&2; failed=1; fi
printf '%s' '{"services":{"typo":{}}}' > "$file"
if check -v "$file:/etc/deck/deck.json:ro" >/dev/null 2>&1; then echo 'Invalid file accepted' >&2; failed=1; fi
rm "$file"; rmdir "$config_dir"
exit $failed
