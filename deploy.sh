#!/usr/bin/env bash
set -euo pipefail

docker compose pull
docker compose up -d
echo "面板: ${BETTER_AUTH_URL:-http://localhost:${CHECK_CX_PORT:-3000}}"
echo "管理后台: ${BETTER_AUTH_URL:-http://localhost:${CHECK_CX_PORT:-3000}}/admin"
