#!/usr/bin/env bash
set -euo pipefail
umask 077
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
SSM_PREFIX="${SSM_PREFIX:-/anlyzr/test}"
ENV_FILE="${ENV_FILE:-/opt/anlyzr/.env}"
AWS_REGION="${AWS_REGION:-eu-central-1}"
mkdir -p "$(dirname -- "$ENV_FILE")"
TMP_ENV=$(mktemp "${ENV_FILE}.XXXXXX")
trap 'rm -f -- "$TMP_ENV"' EXIT
# Pipe secrets instead of exposing them in process arguments or logs.
aws ssm get-parameters-by-path --path "$SSM_PREFIX" --with-decryption \
  --recursive --region "$AWS_REGION" --output json |
  python3 "$SCRIPT_DIR/aws-render-env.py" "$SSM_PREFIX" "$AWS_REGION" > "$TMP_ENV"
chmod 0600 "$TMP_ENV"
mv -f -- "$TMP_ENV" "$ENV_FILE"
echo "[secrets] Updated protected environment file. Values withheld."
