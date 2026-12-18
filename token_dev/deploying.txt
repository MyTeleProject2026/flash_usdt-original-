#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
LIVE_DIR="${LIVE_DIR:-/var/www/token_dev_live}"
SERVICE_NAME="${SERVICE_NAME:-}"
RUN_MIGRATE="${RUN_MIGRATE:-false}"
TRON_NETWORK="${TRON_NETWORK:-shasta}"

prepare_workspace() {
  cd "$PROJECT_DIR"
  if [ -x "./post-unpack.sh" ]; then
    ./post-unpack.sh
  fi
  if [ -f "package.json" ]; then
    if [ -f "package-lock.json" ]; then
      npm ci --omit=dev || npm install
    else
      npm install --omit=dev || npm install
    fi
  fi
}

compile_contracts() {
  cd "$PROJECT_DIR"
  if [ -f "package.json" ] && grep -q '"compile"' package.json; then
    npm run compile
  fi
  if [ "$RUN_MIGRATE" = "true" ]; then
    case "$TRON_NETWORK" in
      development|shasta|mainnet)
        npm run "migrate:${TRON_NETWORK}"
        ;;
      *)
        echo "Unsupported TRON_NETWORK: $TRON_NETWORK" >&2
        exit 1
        ;;
    esac
  fi
}

sync_live_files() {
  command -v rsync >/dev/null 2>&1 || { echo "rsync is required for sync_live_files"; exit 1; }
  mkdir -p "$LIVE_DIR"

  if [ -d "$PROJECT_DIR/build" ]; then
    rsync -a \
      --exclude=".env" \
      --exclude="deployment.verified.json" \
      --exclude="src/js/metacoin-config.js" \
      "$PROJECT_DIR/build/" "$LIVE_DIR/build/"
  else
    rsync -a --delete \
      --exclude=".git" \
      --exclude="node_modules" \
      --exclude=".env" \
      --exclude="deployment.verified.json" \
      --exclude="src/js/metacoin-config.js" \
      "$PROJECT_DIR/" "$LIVE_DIR/"
  fi
}

reload_live_service() {
  [ -n "$SERVICE_NAME" ] || return 0

  if command -v pm2 >/dev/null 2>&1; then
    pm2 reload "$SERVICE_NAME" --update-env || pm2 start "$LIVE_DIR/server.js" --name "$SERVICE_NAME"
  elif command -v systemctl >/dev/null 2>&1; then
    if command -v sudo >/dev/null 2>&1; then
      sudo systemctl restart "$SERVICE_NAME"
    else
      systemctl restart "$SERVICE_NAME"
    fi
  fi
}

verify_deployment() {
  [ -d "$LIVE_DIR" ] || { echo "Live directory missing: $LIVE_DIR" >&2; exit 1; }
  echo "Live token_dev artifacts/files updated at: $LIVE_DIR"
}

deploy_all() {
  prepare_workspace
  compile_contracts
  sync_live_files
  reload_live_service
  verify_deployment
}

deploy_all
