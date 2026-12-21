# DotPilot

Локальная веб-панель (FastAPI + чистый HTML/CSS/JS + SQLite) для удобного управления **dotfiles** на Arch Linux, конвертации чатов ИИ и сборки отчётов по ГОСТ. Выполнена в палитре **Total Black OKLCH** (`#000000` + `#299ff4` / `#0079c3`) с переключением **RU / EN**.

## Возможности

### 1. Главная (`Overview`)
- Статус репозитория `dotfiles`, текущая ветка, последний коммит и число несохранённых файлов.
- Проверка симлинков `stow` (`zsh`, `kitty`, `fastfetch`, `micro`, `wallpapers`, `kwallet`, `nano`, `helium`).
- Проверка локальных утилит (`helium-update`, `zapret-update`, `hpwnr`, `arch-total-black.svg`).
- Быстрые действия в один клик:
  - **↓ Подтянуть** — безопасный `git pull --ff-only` для репозитория `dotfiles`.
  - **Применить тему** — запускает `extras/total-black/apply-total-black.sh`, чистит кэш иконок и мягко перезапускает панель Plasma (только если активна `plasma-plasmashell.service`).
  - **Проверить скрипты** — прогоняет `bash -n` по `install.sh`, `zapret-update`, `helium-update` и `apply-total-black.sh`.

### 2. Сохранить в Git (`Save to Git`)
- Пошаговый цикл `отметить файлы → написать сообщение → отправить`.
- Просмотр построчного `diff`, фильтр по имени файла, кнопки `Все` / `Только конфиги` / `Снять`.
- Автоматическая проверка выбранных файлов на токены, пароли, приватные ключи, VPN-ссылки и `hwid` перед коммитом и пушем.

### 3. Конвертер (`Converter`)
- **Чат ИИ → Чистый текст** (локально, до 50 МБ):
  - Автоопределение **Google AI Studio**, **ChatGPT** (`conversations.json`), **Claude** (`conversations.json`), **Messages JSON** (DeepSeek / Ollama / API) и обычного `.txt` / `.md`.
  - Удаление блоков размышлений (`isThought`, `thinking`, `<think>`/`<thought>`), опциональное сохранение `system prompt`, оценка экономии размера и токенов, предпросмотр, нарезка на части (`100` / `250` / `400` / `800` КБ или одним файлом) и скачивание в `.txt` / `.zip`.
- **Markdown → ГОСТ DOCX / PDF** (до 100 МБ):
  - A4, поля `30/15/20/20 мм`, Times New Roman 14 pt (настраиваемо), интервал `1.5`, блоки кода `Courier New`, фиксированная ширина таблиц (`cantSplit`, `tblHeader`), автомасштаб картинок и нумерация страниц.
  - Загрузка отдельных `.md` и картинок, **целой папки** (кнопкой или drag-and-drop) либо `.zip`-архива; умный поиск картинок по имени файла.
  - Экспорт в **DOCX**, **PDF** (через LibreOffice в изолированном профиле) или **оба сразу** (`.zip`).

### 4. Программы (`Packages`)
- Сравнивает установленные пакеты (`pacman -Qqe`, `pacman -Qqm`, `flatpak`) со списками `common/packages-common.txt`, `common/packages-extra.txt` и `common/packages-flatpak.txt`.
- Добавление недостающих программ в один клик.

### 5. Памятка & Лог (`Notes & Log`)
- Справочник ключевых конфигов (системный путь ↔ путь в `dotfiles`, статус симлинка) в SQLite (`dotpilot.db`).
- История пушей, подтягиваний, применений темы, проверок синтаксиса, добавлений пакетов и конвертаций.

## Зависимости

- Python 3 (виртуальное окружение `.venv` и пакеты из `requirements.txt` создаются и обновляются автоматически через `start.sh`).
- Для сборки ГОСТ DOCX / PDF (опционально):
```bash
sudo pacman -S --needed pandoc libreoffice-fresh
```

## Запуск и обновление

```bash
cd ~/Projects/dotpilot
./start.sh
```

Интерфейс откроется по адресу `http://127.0.0.1:8000` (документация API: `http://127.0.0.1:8000/docs`).

Обновление самого **DotPilot** выполняется в терминале (кнопка `↓ Подтянуть` внутри панели обновляет репозиторий `dotfiles`):

```bash
git -C ~/Projects/dotpilot pull
```

## Структура проекта

```text
dotpilot/
├── backend/
│   ├── main.py          # FastAPI, Git, пакеты, SQLite, запуск темы и проверок
│   └── converters.py    # Чистка чатов ИИ и сборка ГОСТ DOCX / PDF
├── frontend/
│   ├── index.html       # Разметка интерфейса
│   ├── styles.css       # Тема Total Black OKLCH
│   └── app.js           # Логика вкладок, drag-and-drop, i18n (RU/EN)
├── requirements.txt     # Зависимости Python
└── start.sh             # Автонастройка .venv и запуск uvicorn
```
