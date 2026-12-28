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

export DOTPILOT_TOKEN="$(.venv/bin/python -c 'import secrets; print(secrets.token_urlsafe(32))')"

echo "========================================="
echo " DotPilot is running"
echo " UI:       http://127.0.0.1:8000/?token=$DOTPILOT_TOKEN"
echo " API Docs: http://127.0.0.1:8000/docs (open UI link first)"
echo " Press Ctrl+C to stop"
echo "========================================="
exec .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
