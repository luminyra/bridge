#!/bin/sh
# Use the production event types, currency rules and provider settings. Unlike
# the single-repository unit tests, missing sources and skipped checks fail.
set -eu
export GOWORK=off
export BELL_CONSOLE_FORMS="$PWD/modules/bell/src/lib/channel-settings.json"
till="../till/internal/application/payments/appstore/money.go"
bell="../bell/internal/adapter/providers/providers_test.go"
for source in "../mast/event/event.go" "$till" "$bell"; do
    [ -r "$source" ] || { echo "Missing contract source: $source" >&2; exit 1; }
done

node --test "modules/mast/src/lib/webhook.test.ts" "test/till.contract.ts"
if ! output=$(go -C "../bell" test -count=1 -v -run '^TestConsoleForms$' "./internal/adapter/providers" 2>&1); then
    printf '%s\n' "$output" >&2
    exit 1
fi
printf '%s\n' "$output"
printf '%s\n' "$output" | grep -q "^--- PASS: TestConsoleForms " || { echo "TestConsoleForms did not run" >&2; exit 1; }
