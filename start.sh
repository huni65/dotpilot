#!/bin/bash
set -e
cd "$(dirname "$(readlink -f "$0")")"

if [ ! -d ".venv" ]; then
    echo "Creating Python venv (.venv)..."
    python -m venv .venv
    .venv/bin/pip install --upgrade pip >/dev/null
    .venv/bin/pip install -r requirements.txt
fi

echo "========================================="
echo " DotPilot запущен!"
echo " Интерфейс: http://127.0.0.1:8000"
echo " API Docs:  http://127.0.0.1:8000/docs"
echo " Для остановки нажми Ctrl+C"
echo "========================================="
exec .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
