# DotPilot

Локальная веб-панель (FastAPI + чистый HTML/CSS/JS + SQLite) для управления **dotfiles** на Arch Linux, конвертации документов и чатов ИИ, PDF-инструментов и перекраски обоев в палитру **Zero 246** (`#000000` + `#299ff4` / `#0079c3`, **RU / EN**).

![Zero 246 Palette](https://raw.githubusercontent.com/huni65/dotfiles/main/extras/zero-246/palette.svg)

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

Интерфейс: `http://127.0.0.1:8000` (API Docs: `http://127.0.0.1:8000/docs`).

Обновление самого **DotPilot** (кнопка `↓ Подтянуть` внутри панели обновляет репозиторий `dotfiles`):
```bash
git -C ~/Projects/dotpilot pull
```
