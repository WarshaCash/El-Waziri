#!/usr/bin/env bash
# يشغّل اختبار تكامل الواجهة مع الخادم (يحتاج Node 20+ و npm). يعمل في مجلد مؤقت ولا يلمس المشروع.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; TMP="$(mktemp -d)"
mkdir -p "$TMP/js" && cp -r "$ROOT/js/." "$TMP/js/" && cp "$ROOT/tests/client.test.mjs" "$TMP/"
echo '{"type":"module","private":true}' > "$TMP/package.json" && echo '{"type":"module"}' > "$TMP/js/package.json"
(cd "$TMP" && npm i fake-indexeddb --silent >/dev/null 2>&1)
MOCKS="$ROOT/apps-script/tests/mocks.js" JS="$TMP/js" node "$TMP/client.test.mjs"
