#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/aws-compose.sh"
case "${1:-pause}" in pause) VALUE=true ;; resume) VALUE=false ;; *) echo 'Use pause|resume' >&2; exit 2 ;; esac
docker exec -i "$(postgres_id)" psql -U "${POSTGRES_USER:-anlyzr}" -d "${POSTGRES_DB:-anlyzr}" \
  -v ON_ERROR_STOP=1 -v paused="$VALUE" <<'SQL'
UPDATE ai_call_budget SET paused = :'paused'::boolean WHERE id = 1;
SELECT paused FROM ai_call_budget WHERE id = 1;
SQL
echo '[AI] Durable pause flag changed. Already submitted provider requests may finish and be billed.'
