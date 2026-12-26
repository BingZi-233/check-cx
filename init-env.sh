#!/usr/bin/env bash
# Debian 的 sh 是 dash。用 `sh init-env.sh` 启动时先切到 bash。
if [ -z "${BASH_VERSION:-}" ]; then
  if command -v bash >/dev/null 2>&1; then
    exec bash "$0" "$@"
  fi
  echo "请用 bash 运行: bash $0" >&2
  exit 1
fi
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="${ROOT}/.env"
FORCE=0
PROD_AUTH_URL="https://check.linux.do"
PROD_PORT="3001"

usage() {
  cat <<'EOF'
用法:
  bash init-env.sh
  bash init-env.sh --force
  sh init-env.sh

说明:
  生成 Check CX 生产环境 .env。
  面板对外地址默认 https://check.linux.do
  DATABASE_URL 主机名是 postgres，供 Docker Compose 使用。
  --force  覆盖已有文件
  --out    指定输出路径

可先导出这些变量，脚本就不会再询问:
  BETTER_AUTH_URL GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET INITIAL_ADMIN_EMAIL
  POSTGRES_PASSWORD BETTER_AUTH_SECRET CHECK_CX_PORT

GitHub OAuth 会依次从已有的 .env.local 和 .env 读取。
管理员邮箱和已生成的数据库密码、会话密钥会从已有的 .env 读取。
不会把本机的 localhost 地址或端口写进生产配置。
EOF
}

read_env_value() {
  local file="$1"
  local key="$2"
  [[ -f "$file" ]] || return 0
  local line
  line="$(grep -E "^${key}=" "$file" | tail -n 1 || true)"
  [[ -n "$line" ]] || return 0
  local value="${line#*=}"
  value="${value%$'\r'}"
  value="${value#\"}"
  value="${value%\"}"
  value="${value#\'}"
  value="${value%\'}"
  printf '%s' "$value"
}

set_if_empty() {
  local key="$1"
  local value="$2"
  local current="${!key-}"
  if [[ -n "$current" || -z "$value" ]]; then
    return
  fi
  printf -v "$key" '%s' "$value"
  export "$key"
}

inherit_from() {
  local key="$1"
  local file="$2"
  set_if_empty "$key" "$(read_env_value "$file" "$key")"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --force)
      FORCE=1
      shift
      ;;
    --out)
      OUT="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知参数: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

rand_hex() {
  local bytes="$1"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$bytes"
  else
    dd if=/dev/urandom bs="$bytes" count=1 2>/dev/null | od -An -tx1 | tr -d ' \n'
  fi
}

prompt() {
  local name="$1"
  local label="$2"
  local default="${3-}"
  local secret="${4-0}"
  local required="${5-1}"
  local current="${!name-}"
  local value=""

  if [[ -n "$current" ]]; then
    printf '%s' "$current"
    return
  fi

  if [[ ! -t 0 ]]; then
    if [[ -n "$default" || "$required" != "1" ]]; then
      printf '%s' "$default"
      return
    fi
    echo "缺少 ${name}。非交互运行时请先导出该变量。" >&2
    exit 1
  fi

  if [[ "$secret" == "1" ]]; then
    if [[ -n "$default" ]]; then
      read -r -s -p "${label} [直接回车自动生成]: " value
    else
      read -r -s -p "${label}: " value
    fi
    echo >&2
  else
    if [[ -n "$default" ]]; then
      read -r -p "${label} [${default}]: " value
    else
      read -r -p "${label}: " value
    fi
  fi

  if [[ -z "$value" ]]; then
    value="$default"
  fi
  printf '%s' "$value"
}

require_prod_url() {
  local url="$1"
  if [[ ! "$url" =~ ^https://[^[:space:]]+$ ]]; then
    echo "生产环境 BETTER_AUTH_URL 必须是 https:// 开头的地址" >&2
    exit 1
  fi
  if [[ "$url" =~ localhost|127\.0\.0\.1 ]]; then
    echo "生产环境 BETTER_AUTH_URL 不能使用本机地址" >&2
    exit 1
  fi
}

require_email() {
  local email="$1"
  if [[ -z "$email" ]]; then
    echo "INITIAL_ADMIN_EMAIL 不能为空" >&2
    exit 1
  fi
  if [[ ! "$email" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
    echo "INITIAL_ADMIN_EMAIL 不是有效邮箱" >&2
    exit 1
  fi
}

if [[ -e "$OUT" && "$FORCE" -ne 1 ]]; then
  echo "${OUT} 已存在。如需覆盖，请加 --force。" >&2
  exit 1
fi

inherit_from GITHUB_CLIENT_ID "${ROOT}/.env.local"
inherit_from GITHUB_CLIENT_SECRET "${ROOT}/.env.local"
inherit_from GITHUB_CLIENT_ID "${ROOT}/.env"
inherit_from GITHUB_CLIENT_SECRET "${ROOT}/.env"
inherit_from INITIAL_ADMIN_EMAIL "${ROOT}/.env"
inherit_from POSTGRES_PASSWORD "${ROOT}/.env"
inherit_from BETTER_AUTH_SECRET "${ROOT}/.env"
inherit_from POSTGRES_USER "${ROOT}/.env"
inherit_from POSTGRES_DB "${ROOT}/.env"

POSTGRES_USER="${POSTGRES_USER:-checkcx}"
POSTGRES_DB="${POSTGRES_DB:-checkcx}"
CHECK_CX_PORT="$(prompt CHECK_CX_PORT "面板端口" "$PROD_PORT")"
BETTER_AUTH_URL="$(prompt BETTER_AUTH_URL "面板对外地址" "$PROD_AUTH_URL")"
BETTER_AUTH_URL="${BETTER_AUTH_URL%/}"
require_prod_url "$BETTER_AUTH_URL"

GITHUB_CLIENT_ID="$(prompt GITHUB_CLIENT_ID "GitHub OAuth Client ID" "" 0 1)"
GITHUB_CLIENT_SECRET="$(prompt GITHUB_CLIENT_SECRET "GitHub OAuth Client Secret" "" 1 1)"
INITIAL_ADMIN_EMAIL="$(prompt INITIAL_ADMIN_EMAIL "首个管理员邮箱，须与 GitHub 账号邮箱一致" "lhby233@outlook.com")"
INITIAL_ADMIN_EMAIL="$(printf '%s' "$INITIAL_ADMIN_EMAIL" | tr '[:upper:]' '[:lower:]')"
require_email "$INITIAL_ADMIN_EMAIL"

if [[ -z "${GITHUB_CLIENT_ID}" || -z "${GITHUB_CLIENT_SECRET}" ]]; then
  echo "生产环境必须填写 GitHub OAuth，否则管理后台无法登录。" >&2
  exit 1
fi

POSTGRES_PASSWORD="$(prompt POSTGRES_PASSWORD "Postgres 密码" "$(rand_hex 24)" 1 1)"
BETTER_AUTH_SECRET="$(prompt BETTER_AUTH_SECRET "BETTER_AUTH_SECRET" "$(rand_hex 32)" 1 1)"

if [[ ${#BETTER_AUTH_SECRET} -lt 32 ]]; then
  echo "BETTER_AUTH_SECRET 至少 32 个字符" >&2
  exit 1
fi
if [[ "$BETTER_AUTH_SECRET" == "replace-with-at-least-32-characters" || "$BETTER_AUTH_SECRET" == "dev-only-change-me-please-32b" ]]; then
  echo "BETTER_AUTH_SECRET 不能使用示例值" >&2
  exit 1
fi
if [[ -z "$POSTGRES_PASSWORD" || "$POSTGRES_PASSWORD" == "change-me" ]]; then
  echo "POSTGRES_PASSWORD 不能为空，也不能使用 change-me" >&2
  exit 1
fi

umask 077
tmp="$(mktemp "${OUT}.XXXXXX")"
cat > "$tmp" <<EOF
# Postgres
POSTGRES_USER=${POSTGRES_USER}
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
POSTGRES_DB=${POSTGRES_DB}
DATABASE_URL=postgres://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}

# Web
CHECK_CX_VERSION=${CHECK_CX_VERSION:-2.0.1}
CHECK_CX_PORT=${CHECK_CX_PORT}
BETTER_AUTH_URL=${BETTER_AUTH_URL}
BETTER_AUTH_SECRET=${BETTER_AUTH_SECRET}

# GitHub OAuth for /admin. Callback: ${BETTER_AUTH_URL}/api/auth/callback/github
GITHUB_CLIENT_ID=${GITHUB_CLIENT_ID}
GITHUB_CLIENT_SECRET=${GITHUB_CLIENT_SECRET}

# First admin. Must match the GitHub account email. Seeded on schema setup when missing.
INITIAL_ADMIN_EMAIL=${INITIAL_ADMIN_EMAIL}

# First-run defaults. After the settings row exists, change them in /admin/settings.
CHECK_POLL_INTERVAL_SECONDS=${CHECK_POLL_INTERVAL_SECONDS:-270}
CHECK_CONCURRENCY=${CHECK_CONCURRENCY:-30}
HISTORY_RETENTION_DAYS=${HISTORY_RETENTION_DAYS:-30}
OFFICIAL_STATUS_CHECK_INTERVAL_SECONDS=${OFFICIAL_STATUS_CHECK_INTERVAL_SECONDS:-300}
EOF
mv "$tmp" "$OUT"
chmod 600 "$OUT"

echo "已写入 ${OUT}"
echo "面板: ${BETTER_AUTH_URL}"
echo "GitHub OAuth 回调: ${BETTER_AUTH_URL}/api/auth/callback/github"
echo "下一步: docker compose pull && docker compose up -d"
