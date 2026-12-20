#!/bin/bash
set -e
cd "$(dirname "$(readlink -f "$0")")"

if [ ! -d ".venv" ]; then
    echo "Creating Python venv (.venv)..."
    python -m venv .venv
fi

REQ_HASH=$(sha256sum requirements.txt | awk '{print $1}')
OLD_HASH=$(cat .venv/.deps_hash 2>/dev/null || true)
if [ "$REQ_HASH" != "$OLD_HASH" ]; then
    echo "Installing/updating Python dependencies..."
    .venv/bin/pip install --upgrade pip >/dev/null
    .venv/bin/pip install -r requirements.txt
    printf '%s' "$REQ_HASH" > .venv/.deps_hash
fi

echo "========================================="
echo " DotPilot запущен!"
echo " Интерфейс: http://127.0.0.1:8000"
echo " API Docs:  http://127.0.0.1:8000/docs"
echo " Для остановки нажми Ctrl+C"
echo "========================================="
exec .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
