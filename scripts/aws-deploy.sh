#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$SCRIPT_DIR/aws-compose.sh"
[ "$(id -u)" -eq 0 ] || { echo 'Run with sudo.' >&2; exit 1; }
# Must be applied before any container starts or resumes.
bash "$SCRIPT_DIR/aws-metadata-firewall.sh"
bash "$SCRIPT_DIR/aws-fetch-secrets.sh"
# Non-secret image references are read from the validated Compose configuration.
REGISTRY=$(compose config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["backend"]["image"].split("/")[0])')
[[ "$REGISTRY" =~ ^[0-9]{12}\.dkr\.ecr\.[a-z0-9-]+\.amazonaws\.com$ ]] ||
  { echo 'Use private ECR image references in deployment.env.' >&2; exit 1; }
aws ecr get-login-password --region "${AWS_REGION:-eu-central-1}" |
  docker login --username AWS --password-stdin "$REGISTRY"
compose pull
# Recreate, rather than restart: new environment values must take effect.
compose up -d --force-recreate --wait --wait-timeout 180
docker image prune -f >/dev/null 2>&1 || true
