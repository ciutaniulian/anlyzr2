#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/aws-compose.sh"
EMAIL="${1:?Usage: create-test-user.sh email [name] [credits]}"
NAME="${2:-Test Founder}"
CREDITS="${3:-20}"
[[ "$CREDITS" =~ ^[0-9]{1,4}$ ]] || { echo 'Credits must be an integer 0..9999' >&2; exit 2; }
read -r -s -p 'New password (at least 12 characters): ' PASSWORD
printf '\n'
[ "${#PASSWORD}" -ge 12 ] || { echo 'Password too short' >&2; exit 2; }
BCRYPT_HASH=$(printf '%s' "$PASSWORD" | "${BCRYPT_PYTHON:-/opt/anlyzr-tools/bin/python}" -c \
  'import bcrypt,sys; print(bcrypt.hashpw(sys.stdin.buffer.read(), bcrypt.gensalt(12)).decode())')
unset PASSWORD
USER_ID=$(python3 -c 'import uuid; print(uuid.uuid4())')
SUB_ID=$(python3 -c 'import uuid; print(uuid.uuid4())')
CONTAINER_NAME=$(postgres_id)
docker exec -i "$CONTAINER_NAME" psql -U "${POSTGRES_USER:-anlyzr}" -d "${POSTGRES_DB:-anlyzr}" \
  -v ON_ERROR_STOP=1 -v email="$EMAIL" -v display_name="$NAME" -v password_hash="$BCRYPT_HASH" \
  -v uid="$USER_ID" -v sid="$SUB_ID" -v credits="$CREDITS" <<'SQL'
BEGIN;
INSERT INTO users (id, name, email, password, role, created_at)
VALUES (:'uid', :'display_name', LOWER(:'email'), :'password_hash', 'founder', CURRENT_TIMESTAMP)
ON CONFLICT (email) DO UPDATE SET password = EXCLUDED.password, name = EXCLUDED.name;
INSERT INTO subscriptions (id, user_id, tier, credits_remaining, credits_total)
SELECT :'sid', id, 'pro', :'credits'::integer, :'credits'::integer FROM users WHERE email = LOWER(:'email')
ON CONFLICT (user_id) DO UPDATE SET credits_remaining = EXCLUDED.credits_remaining, credits_total = EXCLUDED.credits_total;
COMMIT;
SQL
echo '[user-provision] Account and test quota saved.'
