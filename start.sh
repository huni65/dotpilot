#!/bin/bash
set -e
cd "$(dirname "$(readlink -f "$0")")"

NO_OPEN=0
if [ "${1:-}" = "--no-open" ]; then
    NO_OPEN=1
fi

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
URL="http://127.0.0.1:8000/?token=$DOTPILOT_TOKEN"

echo "========================================="
echo " DotPilot is running"
echo " UI:       $URL"
echo " API Docs: http://127.0.0.1:8000/docs (open UI link first)"
echo " Use --no-open to skip opening browser"
echo " Press Ctrl+C to stop"
echo "========================================="

if [ "$NO_OPEN" -eq 0 ] && command -v xdg-open >/dev/null 2>&1 && { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; }; then
    (
        for _ in $(seq 1 20); do
            if .venv/bin/python -c 'import socket; s=socket.create_connection(("127.0.0.1", 8000), 0.2); s.close()' 2>/dev/null; then
                xdg-open "$URL" >/dev/null 2>&1 || true
                break
            fi
            sleep 0.25
        done
    ) &
fi

exec .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
