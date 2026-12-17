#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
LIVE_DIR="${LIVE_DIR:-/var/www/token_dev_live}"   # Update to your live app/service path
SERVICE_NAME="${SERVICE_NAME:-}"                  # Optional: e.g., pm2 name or systemd service

prepare_workspace() {
  cd "$PROJECT_DIR"
  if [ -x "./post-unpack.sh" ]; then
    ./post-unpack.sh
  fi
  if [ -f "package.json" ]; then
    npm ci --omit=dev 2>/dev/null || npm install
  fi
}

build_project() {
  cd "$PROJECT_DIR"
  if [ -f "package.json" ] && grep -q '"build"' package.json; then
    npm run build
  fi
}

sync_live_files() {
  mkdir -p "$LIVE_DIR"
  # Copy built output if present; otherwise sync project files while keeping existing live data/config
  if [ -d "$PROJECT_DIR/build" ]; then
    rsync -a --delete \
      --exclude=".env" \
      --exclude="src/js/metacoin-config.js" \
      "$PROJECT_DIR/build/" "$LIVE_DIR/"
  else
    rsync -a --delete \
      --exclude=".git" \
      --exclude="node_modules" \
      --exclude=".env" \
      --exclude="src/js/metacoin-config.js" \
      "$PROJECT_DIR/" "$LIVE_DIR/"
  fi
}

reload_live_service() {
  # Automatically reload a running service if configured
  if [ -n "$SERVICE_NAME" ] && command -v pm2 >/dev/null 2>&1; then
    pm2 reload "$SERVICE_NAME" --update-env || pm2 start "$LIVE_DIR/server.js" --name "$SERVICE_NAME"
  elif [ -n "$SERVICE_NAME" ] && command -v systemctl >/dev/null 2>&1; then
    sudo systemctl restart "$SERVICE_NAME"
  fi
}

verify_deployment() {
  [ -d "$LIVE_DIR" ] || { echo "Live directory missing: $LIVE_DIR"; exit 1; }
  echo "Live application updated at: $LIVE_DIR"
}

deploy_all() {
  prepare_workspace
  build_project
  sync_live_files
  reload_live_service
  verify_deployment
}

deploy_all
