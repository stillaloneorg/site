#!/usr/bin/env bash
set -euo pipefail

if [[ ${1:-} != staging ]]; then
  echo "Reset requires the staging target." >&2
  exit 1
fi

execute=(npx wrangler d1 execute DB --env staging --remote)
tables=$("${execute[@]}" --json --command \
  "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND NOT EXISTS (SELECT 1 FROM sqlite_schema v WHERE v.type = 'table' AND v.sql LIKE 'CREATE VIRTUAL TABLE%' AND sqlite_schema.name GLOB v.name || '_*')")
drops=$(node -e '
  const fs = require("node:fs");
  const [{ results }] = JSON.parse(fs.readFileSync(0, "utf8"));
  for (const { name } of results) {
    console.log(`DROP TABLE "${name.replaceAll("\"", "\"\"")}";`);
  }
' <<< "$tables")
if [[ -n $drops ]]; then
  "${execute[@]}" --command "PRAGMA defer_foreign_keys = ON; $drops"
fi
npx wrangler d1 migrations apply DB --env staging --remote
