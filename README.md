# DotPilot

![Tests](https://github.com/huni65/dotpilot/actions/workflows/tests.yml/badge.svg)

Локальная веб-панель (FastAPI + чистый HTML/CSS/JS + SQLite) для управления **dotfiles** на Arch Linux, конвертации документов и чатов ИИ, PDF-инструментов и перекраски обоев в палитру **Zero 246** (`#000000` + `#299ff4` / `#0079c3`, **RU / EN**).

![Zero 246 Palette](assets/palette.svg)

## Возможности

### 1. Главная (`Overview`)
- Статус репозитория `dotfiles`, ветка, последний коммит и число изменённых файлов.
- Асинхронный индикатор новых коммитов на GitHub (`↓ Pull (N)` / `↑N`).
- Проверка симлинков `stow`, локальных утилит и фоновых служб (`zapret2`, `DoT DNS`).
- Кнопки в один клик: **↓ Подтянуть** (`git pull --ff-only`), **Применить тему** (`apply-zero-246.sh` + перезапуск панели Plasma), **Проверить скрипты** (`bash -n`).

### 2. Сохранить в Git (`Save to Git`)
- Пошаговый цикл `отметить файлы → написать сообщение → отправить`.
- Просмотр построчного `diff`, фильтры `Все` / `Только конфиги` / `Снять`.
- Автоматическая проверка выбранных файлов на токены, пароли, ключи, VPN-ссылки и `hwid`.

### 3. Конвертер (`Converter`)
- **Чат ИИ → Чистый текст:** автоопределение Google AI Studio, ChatGPT, Claude, DeepSeek / Ollama JSON и `.txt`/`.md`, удаление размышлений, оценка экономии токенов, нарезка на части.
- **Markdown → ГОСТ DOCX / PDF:** A4, поля `30/15/20/20 мм`, Times New Roman 14 pt, умные таблицы, `Courier New` для кода, загрузка папок и `.zip`, умный поиск картинок.
- **DOCX → PDF:** пакетная конвертация `.docx`, `.doc`, `.docm`, `.odt`, `.rtf`, `.pptx`, `.xlsx`, папок и `.zip` через LibreOffice с сохранением вёрстки 1-в-1.
- **PDF & Метаданные:**
  - `PDF → DOCX` (`pdf2docx` + запасной fallback через LibreOffice; для сканов нужен OCR);
  - склейка нескольких PDF в заданном порядке (`↑` / `↓`);
  - сжатие PDF (бережное / 120 DPI / 85 DPI с показом % экономии);
  - вырезка нужных страниц (`1-3, 5, 7-9`);
  - очистка метаданных из PDF и EXIF/GPS из картинок (`PNG`, `JPG`, `WebP`, `BMP`).
- **Обои → Zero 246:** локальная перекраска обоев в пространстве **OKLab** строго по `palette.json` (`Smooth`, `OLED Blue Duotone`, `Soft Tint`), живое превью «до / после» и экспорт в PNG.

### 4. Программы (`Packages`)
- Сверка `pacman -Qqe`, `pacman -Qqm` и `flatpak` со списками `dotfiles`.
- Добавление новых пакетов в `common` / `extra` / `flatpak` и **удаление лишних** (`×`) в один клик.

### 5. Памятка & Лог (`Notes & Log`)
- Справочник конфигов (SQLite `dotpilot.db`) и история всех операций с кнопкой очистки лога.

## Безопасность

- Сервер слушает строго `127.0.0.1:8000`.
- **Токен сессии (`DOTPILOT_TOKEN`):** генерируется в `start.sh` при каждом запуске (переживает `uvicorn --reload`), ссылка `/?token=...` обменивается на куку `dotpilot_session` (`HttpOnly`, `SameSite=Strict`).
- **Защита от CSRF:** двойная проверка `dotpilot_csrf` + заголовок `X-Dotpilot-Token` (HMAC от токена сессии) и проверка заголовка `Origin` (включая блокировку `Origin: null` и чужих локальных портов).
- **Защита от DNS Rebinding:** строгий allowlist заголовка `Host` (`127.0.0.1`, `localhost`, `::1`).
- **Файлы и запуск:** защита от path traversal (`resolve_repo_file`), `Content-Security-Policy: sandbox` для превью SVG, запуск внешних программ строго без `shell=True`.

## Зависимости

- Python 3 (виртуальное окружение `.venv` и пакеты `fastapi`, `uvicorn`, `python-multipart`, `python-docx`, `pillow`, `numpy`, `pdf2docx` автоматически ставятся и обновляются через `start.sh`).
- Системные пакеты для ГОСТ DOCX/PDF и Office → PDF:
```bash
sudo pacman -S --needed pandoc libreoffice-fresh
```

## Запуск и обновление

```bash
cd ~/Projects/dotpilot
./start.sh
```

При запуске браузер откроется автоматически на ссылке с одноразовым токеном (`./start.sh --no-open` отключает автооткрытие; API Docs: `http://127.0.0.1:8000/docs`).

Обновление самого **DotPilot** (кнопка `↓ Подтянуть` внутри панели обновляет репозиторий `dotfiles`):
```bash
git -C ~/Projects/dotpilot pull
```

## Архитектура и тесты

```text
dotpilot/
├── backend/
│   ├── main.py              # Точка входа FastAPI (~26 строк)
│   ├── core.py              # Пути, SQLite, run_cmd, сканер секретов
│   ├── converters.py        # Логика конвертеров и перекраски обоев
│   └── routers/
│       ├── system.py        # overview, repo settings, syntax check, theme apply
│       ├── git.py           # status, diff, raw, secrets, push, pull, remote-status
│       ├── converters.py    # chat, md, office, pdf, wallpaper endpoints
│       ├── packages.py      # list, add, remove
│       ├── tracking.py      # tracked configs & history
│       └── files.py         # explorer & FileManager1 open
├── frontend/
│   ├── index.html
│   ├── styles.css
│   └── js/                  # Нативные ES-модули (без npm/сборщиков)
├── tests/
│   ├── test_converters.py   # Чаты, диапазоны страниц, PDF, метаданные, обои
│   ├── test_palette.py      # Контраст WCAG 2.1 для Zero 246
│   └── test_api.py          # TestClient: 28 роутов, защита от ../, секреты, CRUD
├── requirements.txt
├── requirements-dev.txt     # pytest, httpx
└── start.sh
```

Запуск автотестов (используют временные папки и не трогают рабочую базу):

```bash
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/ruff check backend tests
.venv/bin/pytest -v
```
