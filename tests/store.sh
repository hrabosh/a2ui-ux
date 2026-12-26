#!/bin/sh
set -eu
log=$(mktemp)
php -S 127.0.0.1:19813 -t public examples/store/index.php >"$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -f "$log"' EXIT
sleep 1
kill -0 "$pid"
curl -fsS --retry 4 --retry-connrefused http://127.0.0.1:19813/ | grep -q 'data-kind="DataGrid"' || { cat "$log"; exit 1; }
curl -fsS http://127.0.0.1:19813/explorer.js | grep 'export function mountData' >/dev/null
curl -fsS http://127.0.0.1:19813/data/orders | php -r '
$orders = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
exit(count($orders["rows"]) === 72 ? 0 : 1);
'
echo "Store example passed."
