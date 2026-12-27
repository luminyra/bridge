#!/bin/sh
# Use the production event types, currency rules and provider settings. Unlike
# the single-repository unit tests, missing sources and skipped checks fail.
set -eu
export GOWORK=off
export BELL_CONSOLE_FORMS="$PWD/modules/bell/src/lib/channel-settings.json"
till="../till/cmd/stripe-fake/pages_test.go"
bell="../bell/internal/adapter/providers/providers_test.go"
for source in "../mast/event/event.go" "$till" "$bell"; do
    [ -r "$source" ] || { echo "Missing contract source: $source" >&2; exit 1; }
done

# The pre-migration releases read their own copies. Verify that these are
# the same files CI provided before accepting the result of either test.
if grep -q 'web/src/lib/money.ts' "$till"; then
    cmp "modules/till/src/lib/money.ts" "../till/web/src/lib/money.ts"
fi
if grep -q 'web/src/lib/channel-settings.json' "$bell"; then
    cmp "$BELL_CONSOLE_FORMS" "../bell/web/src/lib/channel-settings.json"
fi

contract() {
    if ! output=$(go -C "$1" test -count=1 -v -run "^$3\$" "$2" 2>&1); then
        printf '%s\n' "$output" >&2
        exit 1
    fi
    printf '%s\n' "$output"
    printf '%s\n' "$output" | grep -q "^--- PASS: $3 " || { echo "$3 did not run" >&2; exit 1; }
}

node --test "modules/mast/src/lib/webhook.test.ts"
contract "../till" "./cmd/stripe-fake" TestDecimalsAreTheConsoles
contract "../bell" "./internal/adapter/providers" TestConsoleForms
