#!/usr/bin/env bash
# Run inside an isolated postgres:16-alpine test container; never on the application DB.
set -euo pipefail
[ "${ANLYZR_ISOLATED_SCRIPT_TEST:-}" = 1 ] || { echo 'Requires ANLYZR_ISOLATED_SCRIPT_TEST=1 in a disposable PostgreSQL container.' >&2; exit 2; }
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
export APP_DIR
APP_DIR=$(mktemp -d)
trap 'rm -rf -- "$APP_DIR"' EXIT
export BACKUP_S3_BUCKET=mock-private-backups
export MOCK_REMOTE="$APP_DIR/remote"
mkdir -p "$MOCK_REMOTE"
touch "$APP_DIR/.env"
printf 'BACKUP_S3_BUCKET=mock-private-backups\n' > "$APP_DIR/deployment.env"
export MOCK_LOG="$APP_DIR/operations.log"
export BCRYPT_PYTHON=python3
export POSTGRES_USER=test POSTGRES_DB=test
psql -v ON_ERROR_STOP=1 -U test -d test -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;' >/dev/null
docker() {
  if [ "$1" = compose ]; then
    if [[ " $* " == *" ps -q postgres "* ]]; then echo self
    elif [[ " $* " == *" stop "* ]]; then echo stop >> "$MOCK_LOG"
    else return 0; fi
  elif [ "$1" = exec ]; then
    shift
    [ "$1" != -i ] || shift
    [ "$1" = self ] || return 90
    shift
    "$@"
  elif [ "$1" = cp ]; then
    cp "$2" "${3#self:}"
  else return 91; fi
}
aws() {
  if [ "$1 $2" = 'ssm get-parameters-by-path' ]; then
    printf '%s' '{"Parameters":[{"Name":"/anlyzr/test/POSTGRES_PASSWORD","Value":"dummy$#password"},{"Name":"/anlyzr/test/JWT_SECRET","Value":"dummy-jwt-secret"}]}'
  elif [ "$1 $2" = 's3 cp' ]; then
    [ "${MOCK_UPLOAD_FAIL:-0}" = 0 ] || return 42
    local key path
    if [[ "$3" == s3://* ]]; then key="${3#s3://mock-private-backups/}"; path="$4"; cp "$MOCK_REMOTE/$key" "$path"
    else
      key="${4#s3://mock-private-backups/}"
      mkdir -p "$(dirname "$MOCK_REMOTE/$key")"
      cp "$3" "$MOCK_REMOTE/$key"
      sha256sum "$3" | cut -d ' ' -f 1 > "$MOCK_REMOTE/$key.sha"
    fi
  elif [ "$1 $2" = 's3api head-object' ]; then
    local prev='' key='' arg
    for arg in "$@"; do [ "$prev" != --key ] || key="$arg"; prev="$arg"; done
    cat "$MOCK_REMOTE/$key.sha"
  elif [ "$1 $2" = 'cloudwatch put-metric-data' ]; then
    local prev='' val='' arg
    for arg in "$@"; do [ "$prev" != --value ] || val="$arg"; prev="$arg"; done
    printf '%s\n' "$val" >> "$APP_DIR/metrics.log"
  elif [ "$1 $2" = 'sns publish' ]; then
    printf 'sns-alert\n' >> "$APP_DIR/alerts.log"
  else return 92; fi
}
export -f docker aws
ENV_FILE="$APP_DIR/.env" bash "$ROOT/scripts/aws-fetch-secrets.sh"
grep -Fq "POSTGRES_PASSWORD='dummy\$#password'" "$APP_DIR/.env"
[ "$(stat -c %a "$APP_DIR/.env")" = 600 ]
echo 'PASS secret fetch: valid literal dotenv + mode 0600'
psql -v ON_ERROR_STOP=1 -U test -d test -f "$ROOT/backend/src/main/resources/db/migration/V1__initial_schema.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -U test -d test -f "$ROOT/backend/src/main/resources/db/migration/V47__private_ai_budget.sql" >/dev/null
psql -v ON_ERROR_STOP=1 -U test -d test <<'SQL' >/dev/null
CREATE TABLE flyway_schema_history (installed_rank INTEGER, success BOOLEAN);
INSERT INTO flyway_schema_history VALUES (1, TRUE);
SQL
printf 'Test-password-12345\n' | bash "$ROOT/scripts/create-test-user.sh" "friend@example.test" "O'Brien" 20 >/dev/null
printf 'New-password-12345\n' | bash "$ROOT/scripts/create-test-user.sh" "friend@example.test" "O'Brien again" 30 >/dev/null
[ "$(psql -At -U test -d test -c 'SELECT count(*) FROM users')" = 1 ]
[ "$(psql -At -U test -d test -c 'SELECT credits_remaining FROM subscriptions')" = 30 ]
echo 'PASS user first run + repeat: apostrophe safe, stable user id, correct quota'
psql -v ON_ERROR_STOP=1 -U test -d test <<'SQL' >/dev/null
INSERT INTO projects (id, user_id, name, original_idea, target_customer)
SELECT 'seed-project', id, 'Seed project', 'Preserve this original idea', 'Test founders' FROM users;
SQL
bash "$ROOT/scripts/backup-postgres-s3.sh"
[ "$(tail -n 1 "$APP_DIR/metrics.log")" = 1 ]
KEY=$(basename "$(find "$MOCK_REMOTE/backups" -name '*.dump' | head -n 1)")
bash "$ROOT/scripts/restore-postgres-s3.sh" "backups/$KEY" verify
[ "$(psql -At -U test -d test -c "SELECT count(*) FROM pg_database WHERE datname LIKE 'anlyzr_verify_%'")" = 0 ]
# Inspect a second restoration independently, asserting seeded business content.
psql -U test -d postgres -c 'CREATE DATABASE isolated_content_check;' >/dev/null
pg_restore --exit-on-error -U test -d isolated_content_check "$MOCK_REMOTE/backups/$KEY"
[ "$(psql -At -U test -d isolated_content_check -c "SELECT name FROM users")" = "O'Brien again" ]
[ "$(psql -At -U test -d isolated_content_check -c 'SELECT original_idea FROM projects')" = 'Preserve this original idea' ]
[ "$(psql -At -U test -d isolated_content_check -c 'SELECT credits_remaining FROM subscriptions')" = 30 ]
dropdb -U test isolated_content_check
echo 'PASS real PostgreSQL dump, checksum, isolated restore and cleanup'
cp "$MOCK_REMOTE/backups/$KEY" "$APP_DIR/good.dump"
printf 'not a PostgreSQL archive' > "$MOCK_REMOTE/backups/$KEY"
sha256sum "$MOCK_REMOTE/backups/$KEY" | cut -d ' ' -f 1 > "$MOCK_REMOTE/backups/$KEY.sha"
if bash "$ROOT/scripts/restore-postgres-s3.sh" "backups/$KEY" verify >/dev/null 2>&1; then echo 'Corrupt archive incorrectly accepted' >&2; exit 1; fi
[ "$(psql -At -U test -d test -c "SELECT count(*) FROM pg_database WHERE datname LIKE 'anlyzr_verify_%'")" = 0 ]
echo 'PASS corrupted dump rejected and verification DB cleaned'
export MOCK_UPLOAD_FAIL=1
if bash "$ROOT/scripts/teardown-aws-test.sh" backup >/dev/null 2>&1; then echo 'Failed backup incorrectly accepted' >&2; exit 1; fi
[ ! -e "$MOCK_LOG" ]
[ "$(psql -At -U test -d test -c 'SELECT count(*) FROM users')" = 1 ]
echo 'PASS failed backup does not stop containers or delete data'
unset MOCK_UPLOAD_FAIL
bash "$ROOT/scripts/teardown-aws-test.sh" stop-only
[ "$(cat "$MOCK_LOG")" = stop ]
echo 'PASS explicit stop-only preserves data'
bash "$ROOT/scripts/aws-pause-ai.sh" pause >/dev/null
[ "$(psql -At -U test -d test -c 'SELECT paused FROM ai_call_budget WHERE id=1')" = t ]
bash "$ROOT/scripts/aws-pause-ai.sh" resume >/dev/null
[ "$(psql -At -U test -d test -c 'SELECT paused FROM ai_call_budget WHERE id=1')" = f ]
echo 'PASS durable pause + resume'
