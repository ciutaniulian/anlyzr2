#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/aws-compose.sh"
[ "$(id -u)" -eq 0 ] || { echo 'Run with sudo on deployed EC2.' >&2; exit 1; }
command -v nsenter >/dev/null
command -v curl >/dev/null
# Only valid on deployed EC2; never prints a metadata token or credentials.
compose exec -T backend sh -ec '
  token=$(curl --noproxy "*" --fail --silent --show-error --max-time 3 -X PUT \
    -H "X-aws-ec2-metadata-token-ttl-seconds: 60" http://169.254.169.254/latest/api/token)
  test -n "$token"
  curl --noproxy "*" --fail --silent --show-error --max-time 3 \
    -H "X-aws-ec2-metadata-token: $token" \
    http://169.254.169.254/latest/meta-data/iam/security-credentials/ >/dev/null
'
# Probe each existing container network namespace using host curl (no image changes).
for service in frontend postgres; do
  cid=$(compose ps -q "$service")
  pid=$(docker inspect --format '{{.State.Pid}}' "$cid")
  [ "$pid" -gt 0 ]
  status=0
  nsenter -t "$pid" -n curl --noproxy '*' --fail --silent --max-time 3 -X PUT \
     -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' http://169.254.169.254/latest/api/token -o /dev/null || status=$?
  case "$status" in
    7|28) ;; # Refused or timed out, never HTTP 200/401 or a namespace execution error.
    *) echo "[metadata] ERROR: unexpected IMDS result for $service (exit $status)." >&2; exit 1 ;;
  esac
done
echo '[metadata] Backend role path reachable; frontend and PostgreSQL IMDS token requests denied.'
