const state = {
  lang: localStorage.getItem("dotpilot_lang") || "ru",
  guideOpen: localStorage.getItem("dotpilot_guide") !== "0",
  activeTab: "overview",
  gitFiles: [],
  selectedPaths: new Set(),
  activeDiffPath: null,
  packagesData: null,
  syntaxTested: false,
  syntaxOk: false,
  chatFile: null,
  chatPreviewText: "",
  mdFiles: [],
  officeFiles: [],
  wpFile: null,
  wpOrigUrl: null,
  wpOutUrl: null,
  wpTimer: null,
  wpAbort: null,
  pdfFiles: [],
  pdfPrevUrl: null,
  remoteStatus: null,
};

const DICT = {
  ru: {
    brandSub: "Dotfiles Manager",
    navOverview: "Главная",
    navGit: "Сохранить в Git",
    navConvert: "Конвертер",
    navPackages: "Программы",
    navTracked: "Памятка & Лог",
    lblBranch: "Ветка:",
    lblScheme: "Тема:",
    btnEditRepo: "Папка репы",
    btnApiDocs: "API ↗",
    refreshAll: "↻ Обновить",
    titleOverview: "Главная",
    titleGit: "Сохранить изменения в Git",
    titleConvert: "Конвертер чатов ИИ и ГОСТ-документов",
    titlePackages: "Программы на ПК и в dotfiles",
    titleTracked: "Памятка конфигов и история действий",
    statChanges: "Несохранённых файлов",
    statBranch: "Git-ветка",
    statTheme: "Тема системы",
    statPackages: "Программ на ПК",
    bannerClean: "Всё чисто — все конфиги синхронизированы с GitHub.",
    bannerDirty: "Есть несохранённые правки:",
    bannerGoGit: "Перейти к сохранению →",
    guideTitle: "Коротко: зачем какая вкладка",
    guideHide: "Свернуть",
    guideShow: "Показать",
    gGitTitle: "Сохранить в Git",
    gGitDesc: "Поменял конфиг — зайди сюда, глянь что изменилось и отправь на GitHub. Пароли проверятся сами.",
    gConvTitle: "Конвертер",
    gConvDesc: "Перетащи экспорт чата ИИ (почистить от лишнего и токенов) или .md отчёт (собрать по ГОСТ в DOCX/PDF).",
    gPkgTitle: "Программы",
    gPkgDesc: "Поставил новую программу — добавь её в список dotfiles одной кнопкой, чтобы не забыть при переустановке.",
    gTrackTitle: "Памятка & Лог",
    gTrackDesc: "Твоя шпаргалка, где какой конфиг лежит, плюс история всех действий и конвертаций.",
    stowTitle: "Связь конфигов с dotfiles",
    stowSub: "Зелёный — правки в системе сразу попадают в папку репозитория",
    toolsTitle: "Скрипты и проверка",
    toolsSub: "Проверка, что установщики не сломаны по синтаксису",
    btnApplyTheme: "Применить тему",
    applyingTheme: "Применяю Zero 246...",
    themeAppliedToast: "Тема применена!",
    themeApplyErrToast: "Ошибка применения темы",
    btnPullDotfiles: "↓ Подтянуть",
    pullingLog: "Тяну обновления с GitHub (git pull --ff-only)...",
    pullOkToast: "dotfiles обновлён!",
    pullErrToast: "Не удалось подтянуть (конфликт или сеть)",
    btnCheckSyntax: "Проверить скрипты",
    syntaxHint: "Нажми «Проверить скрипты» после правок install.sh, zapret-update или helium-update.",
    step1: "Отметь файлы галочками",
    step2: "Напиши пару слов о правках",
    step3: "Нажми «Отправить» (секреты проверятся сами)",
    gitChangedFiles: "Изменённые файлы",
    gitFilterPh: "Поиск файла (например kitty, install)...",
    btnAll: "Все",
    btnNoImages: "Только конфиги",
    btnReset: "Снять",
    commitMsgPh: "Что поменял? (напр. Обновил тему kitty)",
    btnScanSecrets: "🛡 Проверить секреты",
    btnPush: "▲ Отправить на GitHub",
    diffPickPrompt: "Выбери файл слева",
    diffEmptyPrompt: "Нажми на любой файл слева: зелёным будет показано, что добавилось, красным — что удалилось.",
    convTabChat: "Чат ИИ → Чистый текст",
    convTabMd: "Markdown → ГОСТ DOCX / PDF",
    chatTitle: "Чистка экспорта чатов ИИ",
    chatSub: "Google AI Studio, ChatGPT, Claude, DeepSeek / Ollama JSON или обычный .txt / .md",
    chatDropTitle: "Перетащи файл чата сюда или нажми для выбора",
    chatDropHint: "До 50 МБ • обработка идёт локально, ничего не уходит в сеть",
    chatFmtLbl: "Формат",
    optAuto: "Определить автоматически",
    optPlain: "Обычный текст / Markdown",
    chatChunkLbl: "Делить на части",
    opt400: "По 400 КБ (рекомендуется)",
    optNoSplit: "Одним файлом",
    chkThoughts: "Убрать размышления ИИ (экономит много токенов)",
    chkSystem: "Оставить system prompt",
    btnChatDownload: "Скачать результат",
    btnChatCopy: "Копировать превью",
    chatResultTitle: "Статистика и предпросмотр",
    chatWaitFile: "Загрузи файл слева — здесь сразу появится экономия токенов и начало чистого диалога.",
    mdTitle: "Сборка ГОСТ DOCX / PDF из Markdown",
    mdSub: "A4, поля 30/15/20/20 мм, Times New Roman 14 pt, умные таблицы, Courier New для кода и нумерация страниц",
    mdDropTitle: "Перетащи .md файлы, картинки или .zip архив с отчётом",
    mdDropHint: "Если в отчёте есть картинки — добавь их сюда вместе с .md или закинь общим .zip",
    btnMdBuild: "Собрать документ",
    btnMdPickDir: "Выбрать папку",
    mdSettingsTitle: "Параметры оформления",
    mdOutLbl: "Что скачать",
    optBoth: "DOCX + PDF (архив .zip)",
    mdBodyPtLbl: "Шрифт текста (pt)",
    mdLineSpLbl: "Интервал",
    mdCodePtLbl: "Шрифт кода (pt)",
    mdMaxImgLbl: "Макс. ширина картинок (см)",
    chkStripHr: "Убирать лишние линии «---» (кроме блоков кода)",
    mdNote: "Совет: если внутри .md указано images/fig1.png, просто положи папку images и .md в один .zip и перетащи его сюда — все картинки встроятся и подожмутся под ширину страницы автоматически.",
    pkgSearchPh: "Поиск программы...",
    pkgLegend: "Куда добавлять:",
    pkgLegendCommon: "нужно и на ПК, и на ноуте",
    pkgLegendExtra: "тяжёлое по желанию (Steam, Code, виртуалки)",
    pkgLegendFlatpak: "Flatpak-приложения",
    pkgNewTitle: "Есть на ПК, но нет в dotfiles",
    pkgFlatpakTitle: "Flatpak & сторонние пакеты",
    pkgFlatpakMissingLbl: "Flatpak вне списка:",
    pkgAurLbl: "AUR / Собрано вручную",
    pkgNotInstLbl: "Есть в dotfiles, но здесь не стоит:",
    trackedTitle: "Памятка конфигов",
    trackedSub: "Список важных файлов, чтобы не забыть где что лежит (хранится в SQLite)",
    trNamePh: "Название (напр. zapret2)",
    trLocalPh: "Файл в системе (напр. ~/.zshrc)",
    trRepoPh: "В папке dotfiles (напр. common/zsh/.zshrc)",
    trNotePh: "Короткая заметка",
    btnAddDb: "+ Добавить в памятку",
    historyTitle: "История действий",
    historySub: "Последние пуши, проверки, добавления пакетов и конвертации",
    modalRepoTitle: "Папка с репозиторием Dotfiles",
    modalRepoDesc: "Укажи путь, где лежит твой .git репозиторий:",
    btnCancel: "Отмена",
    btnSave: "Сохранить",
    modalSecTitle: "⚠ Найдены возможные секреты!",
    modalSecDesc: "Не отправляй токены, пароли и ключи в открытый GitHub:",
    btnCancelPush: "Отменить отправку",
    btnForcePush: "Всё равно отправить",
    kittyZero246: "Kitty: Zero 246",
    kittyBreeze: "Kitty: Breeze Dark",
    stowLinked: "Привязано",
    stowPlain: "Отдельный файл",
    stowMissing: "Нет",
    toolReady: "Есть",
    toolMissing: "Нет",
    checkingSyntax: "Проверяю bash -n ...",
    syntaxOkMsg: "Все скрипты прошли проверку без ошибок!",
    syntaxOkToast: "Скрипты в порядке!",
    syntaxErrToast: "Найдены ошибки в скриптах",
    gitClean: "Изменений нет — всё сохранено!",
    gitNothingFound: "Ничего не найдено",
    diffLoading: "Загружаю...",
    diffNoText: "Нет текстовых различий",
    pickFilesFirst: "Сначала отметь файлы галочками",
    pickFileOne: "Отметь хотя бы один файл",
    enterCommitMsg: "Напиши пару слов о правках",
    noSecretsToast: "Секретов не найдено!",
    pushingLog: "Отправляю на GitHub...",
    pushOkLog: "Готово, изменения на GitHub!",
    pushOkToast: "Отправлено на GitHub!",
    pushErrToast: "Ошибка отправки",
    pkgAllSynced: "Все программы уже записаны в dotfiles!",
    fpAllSynced: "Все Flatpak уже в списке!",
    none: "Нет",
    allInstalled: "Всё установлено",
    addedTo: "Добавлено в",
    statTotalPacman: "Всего pacman:",
    statExplicit: "Явных:",
    statAur: "AUR:",
    statInRepo: "В dotfiles:",
    pkgExplicitSub: "явн.",
    badgeSymlink: "Связан",
    badgeLocalOk: "Есть",
    badgeLocalMissing: "Нет",
    btnDelete: "Удалить",
    lblSystem: "Система:",
    lblRepo: "Dotfiles:",
    deletedFromDb: "Удалено",
    savedToDb: "Добавлено в памятку!",
    repoUpdated: "Путь обновлён",
    refreshed: "Обновлено",
    noCommits: "Нет коммитов",
    chatFmtBadge: "Формат:",
    chatSaved: "Экономия:",
    chatTokens: "Токенов:",
    chatParts: "Частей:",
    chatWorking: "Обрабатываю файл...",
    chatCopied: "Превью скопировано!",
    mdBuilding: "Собираю документ...",
    mdDone: "Документ готов!",
    mdWarnTitle: "Предупреждения при сборке:",
    convTabOffice: "DOCX → PDF",
    convTabWp: "Обои → Zero 246",
    officeTitle: "Пакетная конвертация DOCX / Office → PDF",
    officeSub: "Сохраняет твою вёрстку 1-в-1 через LibreOffice • принимает .docx, .doc, .odt, .rtf, .pptx, .xlsx, папки и .zip",
    officeDropTitle: "Перетащи документы, папку или .zip архив сюда",
    officeDropHint: "1 файл скачается сразу как .pdf • несколько — одним архивом .zip (до 200 МБ)",
    btnOfficeBuild: "Конвертировать в PDF",
    officeBuilding: "Конвертирую в PDF...",
    officeDone: "PDF готовы!",
    wpTitle: "Перекраска обоев в Zero 246",
    wpSub: "Обработка локально в OKLab строго по твоему palette.json • экспорт в PNG без артефактов",
    wpDropTitle: "Перетащи картинку сюда или нажми для выбора",
    wpDropHint: "PNG, JPG, WebP, BMP • до 40 МБ",
    wpModeLbl: "Режим",
    wpModeSmooth: "Плавная палитра (Smooth)",
    wpModeDuotone: "Дуотон OLED (Синий)",
    wpModeTint: "Мягкий сдвиг (Tint)",
    wpPresetLbl: "Оттенки",
    wpPresetCool: "Только холодные (Zero 246)",
    wpPresetFull: "Вся палитра (28 цветов)",
    wpStrengthLbl: "Сила эффекта",
    wpSmoothLbl: "Плавность переходов",
    wpDarkLbl: "Затемнение (OLED)",
    btnWpDownload: "Скачать PNG",
    btnWpReset: "Сбросить настройки",
    wpPreviewTitle: "Предпросмотр",
    wpOrigLbl: "Оригинал",
    wpOutLbl: "Zero 246",
    wpWaitImg: "Выбери картинку слева",
    wpRendering: "Перекрашиваю...",
    wpSaving: "Сохраняю полный размер...",
    wpDone: "Обои готовы!",
    convTabPdf: "PDF & Метаданные",
    pdfTitle: "PDF-инструменты и чистка метаданных",
    pdfSub: "PDF → DOCX (pdf2docx + fallback LibreOffice), склейка, сжатие, выбор страниц и удаление метаданных/EXIF",
    pdfDropTitle: "Перетащи PDF (или картинки для чистки EXIF) или .zip сюда",
    pdfDropHint: "До 200 МБ • обработка локально, ничего не уходит в сеть",
    btnPdfRun: "Выполнить",
    pdfRunning: "Обрабатываю...",
    pdfDone: "Готово!",
    pdfOptsTitle: "Режим и параметры",
    pdfActionLbl: "Операция",
    pdfActDocx: "PDF → DOCX (редактируемый Word)",
    pdfActMerge: "Склеить несколько PDF в один",
    pdfActCompress: "Сжать PDF (уменьшить вес)",
    pdfActExtract: "Вырезать нужные страницы",
    pdfActMeta: "Убрать метаданные (PDF и фото)",
    pdfQualLbl: "Степень сжатия",
    pdfQualLow: "Бережное (без сжатия картинок)",
    pdfQualMed: "Среднее (рекомендуется, 120 DPI)",
    pdfQualStrong: "Сильное (для лимита 5–10 МБ, 85 DPI)",
    pdfPagesLbl: "Диапазон страниц",
    pdfHintDocx: "Хорошо работает для текстовых PDF (отчёты, методички, договоры). Если PDF — это скан/фото, нужен OCR.",
    pdfHintMerge: "Порядок склейки задаётся кнопками ↑ и ↓ прямо в списке файлов. Нужно минимум 2 PDF.",
    pdfHintCompress: "Уменьшает размер за счёт оптимизации структуры и пересжатия картинок внутри PDF. Процент экономии покажется ниже.",
    pdfHintExtract: "Укажи нужные страницы через запятую или дефис (например: 1-3, 5, 7-9). Применится к каждому PDF.",
    pdfHintMeta: "Удаляет автора/программу/XMP из PDF и EXIF/GPS из картинок (PNG, JPG, WebP, BMP).",
    pdfNeedTwo: "Для склейки нужно минимум 2 PDF-файла",
    pdfEnterPages: "Укажи диапазон страниц (например: 1-3, 5)",
    btnClearLog: "Очистить лог",
    logCleared: "Лог очищен",
    removedFrom: "Удалено из",
    dropEmpty: "Браузер не передал файлы при перетаскивании — кликни по рамке (или попробуй в Helium)",
    dropAdded: "Добавлено файлов:",
    dropAddedSkip: "Добавлено / пропущено:",
    dropBadFmt: "Неподдерживаемый формат",
    svcActive: "active",
    svcOff: "off",
    remoteBehind: "новых коммитов на GitHub",
  },
  en: {
    brandSub: "Dotfiles Manager",
    navOverview: "Home",
    navGit: "Save to Git",
    navConvert: "Converter",
    navPackages: "Packages",
    navTracked: "Notes & Log",
    lblBranch: "Branch:",
    lblScheme: "Theme:",
    btnEditRepo: "Repo path",
    btnApiDocs: "API ↗",
    refreshAll: "↻ Refresh",
    titleOverview: "Home",
    titleGit: "Save Changes to Git",
    titleConvert: "AI Chat & GOST Document Converter",
    titlePackages: "System & dotfiles Packages",
    titleTracked: "Config Notes & Activity Log",
    statChanges: "Unsaved Files",
    statBranch: "Git Branch",
    statTheme: "System Theme",
    statPackages: "Installed Apps",
    bannerClean: "Everything is clean — all configs are synced with GitHub.",
    bannerDirty: "Unsaved changes found:",
    bannerGoGit: "Review & save →",
    guideTitle: "Quick guide: what each tab does",
    guideHide: "Hide",
    guideShow: "Show",
    gGitTitle: "Save to Git",
    gGitDesc: "Edited a config? Inspect the diff here and push to GitHub. Secrets are scanned automatically.",
    gConvTitle: "Converter",
    gConvDesc: "Drop an AI chat export (strip noise & tokens) or Markdown report (build GOST DOCX/PDF).",
    gPkgTitle: "Packages",
    gPkgDesc: "Installed a new app? Add it to your dotfiles list in one click for future reinstalls.",
    gTrackTitle: "Notes & Log",
    gTrackDesc: "Cheat-sheet of where important configs live, plus a log of actions and conversions.",
    stowTitle: "Links to dotfiles",
    stowSub: "Green means edits in ~ are stored directly inside the repo",
    toolsTitle: "Scripts & Check",
    toolsSub: "Verify shell scripts have no syntax errors",
    btnApplyTheme: "Apply theme",
    applyingTheme: "Applying Zero 246...",
    themeAppliedToast: "Theme applied!",
    themeApplyErrToast: "Failed to apply theme",
    btnPullDotfiles: "↓ Pull",
    pullingLog: "Pulling updates from GitHub (git pull --ff-only)...",
    pullOkToast: "dotfiles pulled!",
    pullErrToast: "Pull failed (conflict or network)",
    btnCheckSyntax: "Check scripts",
    syntaxHint: "Click «Check scripts» after editing install.sh, zapret-update or helium-update.",
    step1: "Check files to include",
    step2: "Write a short message",
    step3: "Click «Push» (secrets are checked first)",
    gitChangedFiles: "Changed Files",
    gitFilterPh: "Filter path (e.g. kitty, install)...",
    btnAll: "All",
    btnNoImages: "Configs only",
    btnReset: "Clear",
    commitMsgPh: "What changed? (e.g. Update kitty theme)",
    btnScanSecrets: "🛡 Scan secrets",
    btnPush: "▲ Push to GitHub",
    diffPickPrompt: "Select a file on the left",
    diffEmptyPrompt: "Click any file on the left: green shows added lines, red shows removed lines.",
    convTabChat: "AI Chat → Clean Text",
    convTabMd: "Markdown → GOST DOCX / PDF",
    chatTitle: "AI Chat Export Cleaner",
    chatSub: "Google AI Studio, ChatGPT, Claude, DeepSeek / Ollama JSON or plain .txt / .md",
    chatDropTitle: "Drop a chat file here or click to browse",
    chatDropHint: "Up to 50 MB • processed strictly locally",
    chatFmtLbl: "Format",
    optAuto: "Auto-detect",
    optPlain: "Plain Text / Markdown",
    chatChunkLbl: "Split into parts",
    opt400: "400 KB chunks (recommended)",
    optNoSplit: "Single file",
    chkThoughts: "Strip AI reasoning/thoughts (saves tokens)",
    chkSystem: "Keep system prompt",
    btnChatDownload: "Download result",
    btnChatCopy: "Copy preview",
    chatResultTitle: "Stats & Preview",
    chatWaitFile: "Drop a file on the left to see token savings and a preview of the cleaned chat.",
    mdTitle: "GOST DOCX / PDF Builder from Markdown",
    mdSub: "A4, 30/15/20/20 mm margins, Times New Roman 14 pt, smart tables, Courier New code blocks, page numbers",
    mdDropTitle: "Drop .md files, images, or a .zip bundle",
    mdDropHint: "If your report uses images, include them alongside .md or upload a single .zip",
    btnMdBuild: "Build document",
    btnMdPickDir: "Pick folder",
    mdSettingsTitle: "Formatting options",
    mdOutLbl: "Output format",
    optBoth: "DOCX + PDF (.zip archive)",
    mdBodyPtLbl: "Body font (pt)",
    mdLineSpLbl: "Line spacing",
    mdCodePtLbl: "Code font (pt)",
    mdMaxImgLbl: "Max image width (cm)",
    chkStripHr: "Remove standalone «---» lines (outside code blocks)",
    mdNote: "Tip: if your .md references images/fig1.png, zip the images folder and .md together and drop the .zip here — all images will embed and scale automatically.",
    pkgSearchPh: "Search package...",
    pkgLegend: "Where to add:",
    pkgLegendCommon: "needed on both PC and laptop",
    pkgLegendExtra: "optional heavy apps (Steam, Code, VMs)",
    pkgLegendFlatpak: "Flatpak apps",
    pkgNewTitle: "Installed here, missing in dotfiles",
    pkgFlatpakTitle: "Flatpak & custom packages",
    pkgFlatpakMissingLbl: "Flatpak not in list:",
    pkgAurLbl: "AUR / Custom built",
    pkgNotInstLbl: "In dotfiles, not installed here:",
    trackedTitle: "Config Notes",
    trackedSub: "Cheat-sheet of key config paths stored in SQLite",
    trNamePh: "Name (e.g. zapret2)",
    trLocalPh: "System path (e.g. ~/.zshrc)",
    trRepoPh: "Repo path (e.g. common/zsh/.zshrc)",
    trNotePh: "Short note",
    btnAddDb: "+ Add note",
    historyTitle: "Activity Log",
    historySub: "Recent pushes, checks, package adds and conversions",
    modalRepoTitle: "Dotfiles Repository Path",
    modalRepoDesc: "Enter the directory containing your .git repository:",
    btnCancel: "Cancel",
    btnSave: "Save",
    modalSecTitle: "⚠ Potential Secrets Found!",
    modalSecDesc: "Do not push tokens, passwords or private keys to GitHub:",
    btnCancelPush: "Cancel push",
    btnForcePush: "Push anyway",
    kittyZero246: "Kitty: Zero 246",
    kittyBreeze: "Kitty: Breeze Dark",
    stowLinked: "Linked",
    stowPlain: "Plain file",
    stowMissing: "Missing",
    toolReady: "Ready",
    toolMissing: "Missing",
    checkingSyntax: "Running bash -n ...",
    syntaxOkMsg: "All scripts passed syntax check with no errors!",
    syntaxOkToast: "Scripts look clean!",
    syntaxErrToast: "Syntax errors found",
    gitClean: "No changes — everything is saved!",
    gitNothingFound: "Nothing found",
    diffLoading: "Loading...",
    diffNoText: "No text differences",
    pickFilesFirst: "Check at least one file first",
    pickFileOne: "Select at least one file",
    enterCommitMsg: "Enter a short commit message",
    noSecretsToast: "No secrets detected!",
    pushingLog: "Pushing to GitHub...",
    pushOkLog: "Done, pushed to GitHub!",
    pushOkToast: "Pushed to GitHub!",
    pushErrToast: "Push failed",
    pkgAllSynced: "All explicit packages are already tracked!",
    fpAllSynced: "All Flatpak apps are already listed!",
    none: "None",
    allInstalled: "All installed",
    addedTo: "Added to",
    statTotalPacman: "Total pacman:",
    statExplicit: "Explicit:",
    statAur: "AUR:",
    statInRepo: "In dotfiles:",
    pkgExplicitSub: "explicit",
    badgeSymlink: "Linked",
    badgeLocalOk: "Exists",
    badgeLocalMissing: "Missing",
    btnDelete: "Delete",
    lblSystem: "System:",
    lblRepo: "Dotfiles:",
    deletedFromDb: "Deleted",
    savedToDb: "Saved to notes!",
    repoUpdated: "Repo path updated",
    refreshed: "Refreshed",
    noCommits: "No commits",
    chatFmtBadge: "Format:",
    chatSaved: "Saved:",
    chatTokens: "Tokens:",
    chatParts: "Parts:",
    chatWorking: "Processing file...",
    chatCopied: "Preview copied!",
    mdBuilding: "Building document...",
    mdDone: "Document ready!",
    mdWarnTitle: "Build warnings:",
    convTabOffice: "DOCX → PDF",
    convTabWp: "Wallpaper → Zero 246",
    officeTitle: "Batch DOCX / Office → PDF Converter",
    officeSub: "Preserves your layout 1-to-1 via LibreOffice • accepts .docx, .doc, .odt, .rtf, .pptx, .xlsx, folders & .zip",
    officeDropTitle: "Drop documents, a folder, or a .zip archive here",
    officeDropHint: "1 file downloads directly as .pdf • multiple as a .zip archive (up to 200 MB)",
    btnOfficeBuild: "Convert to PDF",
    officeBuilding: "Converting to PDF...",
    officeDone: "PDFs ready!",
    wpTitle: "Wallpaper Recolor → Zero 246",
    wpSub: "Processed locally in OKLab from palette.json • lossless PNG export",
    wpDropTitle: "Drop an image here or click to browse",
    wpDropHint: "PNG, JPG, WebP, BMP • up to 40 MB",
    wpModeLbl: "Mode",
    wpModeSmooth: "Smooth Palette",
    wpModeDuotone: "OLED Blue Duotone",
    wpModeTint: "Soft Tint",
    wpPresetLbl: "Colors",
    wpPresetCool: "Cool only (Zero 246)",
    wpPresetFull: "Full palette (28 colors)",
    wpStrengthLbl: "Strength",
    wpSmoothLbl: "Smoothness",
    wpDarkLbl: "Darkness (OLED)",
    btnWpDownload: "Download PNG",
    btnWpReset: "Reset sliders",
    wpPreviewTitle: "Preview",
    wpOrigLbl: "Original",
    wpOutLbl: "Zero 246",
    wpWaitImg: "Pick an image on the left",
    wpRendering: "Rendering...",
    wpSaving: "Exporting full-res PNG...",
    wpDone: "Wallpaper ready!",
    convTabPdf: "PDF & Metadata",
    pdfTitle: "PDF Tools & Metadata Cleaner",
    pdfSub: "PDF → DOCX (pdf2docx + LibreOffice fallback), merge, compress, extract pages & strip PDF/EXIF metadata",
    pdfDropTitle: "Drop PDFs (or images to strip EXIF) or a .zip archive here",
    pdfDropHint: "Up to 200 MB • processed strictly locally",
    btnPdfRun: "Run",
    pdfRunning: "Processing...",
    pdfDone: "Done!",
    pdfOptsTitle: "Action & options",
    pdfActionLbl: "Action",
    pdfActDocx: "PDF → DOCX (editable Word)",
    pdfActMerge: "Merge multiple PDFs into one",
    pdfActCompress: "Compress PDF (reduce size)",
    pdfActExtract: "Extract specific pages",
    pdfActMeta: "Strip metadata (PDF & images)",
    pdfQualLbl: "Compression level",
    pdfQualLow: "Light (keep image quality)",
    pdfQualMed: "Medium (recommended, 120 DPI)",
    pdfQualStrong: "Strong (for 5–10 MB limits, 85 DPI)",
    pdfPagesLbl: "Page range",
    pdfHintDocx: "Works best for text-based PDFs (reports, manuals, docs). Scanned/photo PDFs require OCR.",
    pdfHintMerge: "Use ↑ and ↓ buttons in the file list to set merge order. Requires at least 2 PDFs.",
    pdfHintCompress: "Optimizes structure and recompresses embedded images. Size savings appear below.",
    pdfHintExtract: "Enter pages separated by commas or dashes (e.g. 1-3, 5, 7-9). Applied to each PDF.",
    pdfHintMeta: "Removes author/creator/XMP from PDFs and EXIF/GPS from images (PNG, JPG, WebP, BMP).",
    pdfNeedTwo: "Select at least 2 PDF files to merge",
    pdfEnterPages: "Enter a page range (e.g. 1-3, 5)",
    btnClearLog: "Clear log",
    logCleared: "Log cleared",
    removedFrom: "Removed from",
    dropEmpty: "Browser passed no files on drop — click the box to pick them (or try Helium)",
    dropAdded: "Files added:",
    dropAddedSkip: "Added / skipped:",
    dropBadFmt: "Unsupported format",
    svcActive: "active",
    svcOff: "off",
    remoteBehind: "new commits on GitHub",
  },
};

const TAB_TITLE_KEYS = {
  overview: "titleOverview",
  git: "titleGit",
  convert: "titleConvert",
  packages: "titlePackages",
  tracked: "titleTracked",
};

function t(key) {
  return (DICT[state.lang] && DICT[state.lang][key]) || DICT.ru[key] || key;
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function toast(msg, type = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.getElementById("toast-container").appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".tab-view").forEach((v) => v.classList.toggle("active", v.id === `tab-${tab}`));
  document.getElementById("page-title").textContent = t(TAB_TITLE_KEYS[tab]);
}

function applyGuideState() {
  document.getElementById("quick-guide").classList.toggle("hidden", !state.guideOpen);
  document.getElementById("btn-toggle-guide").textContent = t(state.guideOpen ? "guideHide" : "guideShow");
}

function applyLanguage(lang) {
  state.lang = lang === "en" ? "en" : "ru";
  localStorage.setItem("dotpilot_lang", state.lang);
  document.documentElement.lang = state.lang;
  document.querySelectorAll(".lang-btn").forEach((b) => b.classList.toggle("active", b.dataset.lang === state.lang));
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const k = el.dataset.i18n;
    if (k === "syntaxHint" && state.syntaxTested) return;
    if (k === "chatDropTitle" && state.chatFile) return;
    if (k === "wpDropTitle" && state.wpFile) return;
    el.textContent = t(k);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  document.getElementById("page-title").textContent = t(TAB_TITLE_KEYS[state.activeTab]);
  applyGuideState();
  if (!state.activeDiffPath) document.getElementById("diff-filename").textContent = t("diffPickPrompt");
  if (state.syntaxTested && state.syntaxOk) document.getElementById("syntax-result").textContent = t("syntaxOkMsg");
  if (typeof syncPullButton === "function") syncPullButton();
  if (typeof syncPdfControls === "function") syncPdfControls();
}

document.querySelectorAll(".lang-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    applyLanguage(btn.dataset.lang);
    await refreshAll();
  });
});

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

document.getElementById("btn-toggle-guide").addEventListener("click", () => {
  state.guideOpen = !state.guideOpen;
  localStorage.setItem("dotpilot_guide", state.guideOpen ? "1" : "0");
  applyGuideState();
});

document.querySelectorAll(".subtab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.subtab;
    document.querySelectorAll(".subtab-btn").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".conv-pane").forEach((p) => p.classList.toggle("active", p.id === `conv-pane-${target}`));
  });
});

function renderConvDeps(c) {
  if (!c) return;
  const bar = document.getElementById("conv-deps-bar");
  const item = (lbl, ok) => `<span class="badge ${ok ? "badge-green" : "badge-red"}">${esc(lbl)}: ${ok ? "OK" : "NO"}</span>`;
  bar.innerHTML = [
    item("pandoc", c.pandoc),
    item("python-docx", c.python_docx),
    item("python-multipart", c.python_multipart),
    item("LibreOffice PDF", c.libreoffice),
    item("Pillow", c.pillow),
    item("NumPy", c.numpy),
    item("pdf2docx", c.pdf2docx),
    item("PyMuPDF", c.pymupdf),
  ].join("");
}

async function loadOverview() {
  const d = await api("/api/overview");
  const schemeText = d.kde_scheme === "Не определена" && state.lang === "en" ? "Unknown" : d.kde_scheme;

  document.getElementById("sb-branch").textContent = d.branch;
  document.getElementById("sb-changes-badge").textContent = d.changes_count;
  document.getElementById("sb-repo-path").textContent = d.repo_path;
  document.getElementById("sb-theme-badge").textContent = schemeText;
  document.getElementById("input-repo-path").value = d.repo_path;

  const banner = document.getElementById("ov-status-banner");
  if (d.changes_count > 0) {
    banner.className = "status-banner has-changes";
    banner.innerHTML = `<span>${esc(t("bannerDirty"))} <strong class="mono accent">${d.changes_count}</strong></span><button class="btn btn-primary btn-sm" id="btn-goto-git">${esc(t("bannerGoGit"))}</button>`;
    banner.querySelector("#btn-goto-git").addEventListener("click", () => switchTab("git"));
  } else {
    banner.className = "status-banner";
    banner.innerHTML = `<span>${esc(t("bannerClean"))}</span>`;
  }

  document.getElementById("ov-branch").textContent = d.branch;
  document.getElementById("ov-remote").textContent = d.remote;
  document.getElementById("ov-changes").textContent = d.changes_count;
  document.getElementById("ov-changes").className = `stat-value mono ${d.changes_count > 0 ? "accent" : ""}`;
  document.getElementById("ov-last-commit").textContent = d.last_commit || t("noCommits");
  document.getElementById("ov-theme").textContent = schemeText;
  document.getElementById("ov-kitty-state").textContent = d.kitty_zero_246 ? t("kittyZero246") : t("kittyBreeze");

  document.getElementById("stow-grid").innerHTML = d.stow.map((s) => {
    const badge =
      s.state === "linked"
        ? `<span class="badge badge-green">${esc(t("stowLinked"))}</span>`
        : s.state === "plain"
        ? `<span class="badge badge-yellow">${esc(t("stowPlain"))}</span>`
        : `<span class="badge badge-red">${esc(t("stowMissing"))}</span>`;
    return `<div class="mini-card"><div><div class="mini-title">${esc(s.module)}</div><div class="mini-path mono">${esc(s.path)}</div></div>${badge}</div>`;
  }).join("");

  const toolItems = [
    ["helium-update", "~/.local/bin/helium-update", d.tools.helium_update],
    ["zapret-update", "~/.local/bin/zapret-update", d.tools.zapret_update],
    ["hpwnr", "/usr/bin/hpwnr", d.tools.hpwnr],
    ["Arch Logo SVG", "arch-zero-246.svg", d.tools.arch_icon],
  ];
  document.getElementById("tools-grid").innerHTML = toolItems.map(([name, sub, ok]) =>
    `<div class="mini-card"><div><div class="mini-title">${esc(name)}</div><div class="mini-path mono">${esc(sub)}</div></div><span class="badge ${ok ? "badge-green" : "badge-yellow"}">${esc(ok ? t("toolReady") : t("toolMissing"))}</span></div>`
  ).join("");

  const svcHtml = d.services
    ? [
        ["zapret2", "zapret2.service", d.services.zapret2, d.services.zapret2 ? t("svcActive") : t("svcOff"), d.services.zapret2 ? "badge-green" : "badge-yellow"],
        ["DoT DNS", "systemd-resolved", d.services.dot === "yes", d.services.dot, d.services.dot === "yes" ? "badge-green" : d.services.dot === "off" ? "badge-red" : "badge-yellow"],
      ].map(([name, sub, _ok, lbl, cls]) =>
        `<div class="mini-card"><div><div class="mini-title">${esc(name)}</div><div class="mini-path mono">${esc(sub)}</div></div><span class="badge ${cls}">${esc(lbl)}</span></div>`
      ).join("")
    : "";
  document.getElementById("tools-grid").innerHTML += svcHtml;
  renderConvDeps(d.converters);
}

document.getElementById("btn-apply-theme").addEventListener("click", async () => {
  const btn = document.getElementById("btn-apply-theme");
  const box = document.getElementById("syntax-result");
  btn.disabled = true;
  box.style.color = "var(--muted)";
  box.textContent = t("applyingTheme");
  try {
    const res = await api("/api/theme/apply", { method: "POST" });
    state.syntaxTested = true;
    state.syntaxOk = false;
    box.style.color = "var(--green)";
    box.textContent = res.output;
    toast(t("themeAppliedToast"), "ok");
    await Promise.all([loadOverview(), loadHistory()]);
  } catch (e) {
    state.syntaxTested = true;
    state.syntaxOk = false;
    box.style.color = "var(--red)";
    box.textContent = e.message;
    toast(t("themeApplyErrToast"), "err");
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btn-pull-dotfiles").addEventListener("click", async () => {
  const btn = document.getElementById("btn-pull-dotfiles");
  const box = document.getElementById("syntax-result");
  btn.disabled = true;
  box.style.color = "var(--muted)";
  box.textContent = t("pullingLog");
  try {
    const res = await api("/api/git/pull", { method: "POST" });
    state.syntaxTested = true;
    state.syntaxOk = false;
    box.style.color = "var(--green)";
    box.textContent = res.output;
    toast(t("pullOkToast"), "ok");
    await refreshAll();
  } catch (e) {
    state.syntaxTested = true;
    state.syntaxOk = false;
    box.style.color = "var(--red)";
    box.textContent = e.message;
    toast(t("pullErrToast"), "err");
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btn-check-syntax").addEventListener("click", async () => {
  const box = document.getElementById("syntax-result");
  box.textContent = t("checkingSyntax");
  try {
    const res = await api("/api/scripts/check-syntax", { method: "POST" });
    state.syntaxTested = true;
    state.syntaxOk = res.ok;
    box.style.color = res.ok ? "var(--green)" : "var(--red)";
    box.textContent = res.ok ? t("syntaxOkMsg") : res.output;
    toast(res.ok ? t("syntaxOkToast") : t("syntaxErrToast"), res.ok ? "ok" : "err");
    loadHistory();
  } catch (e) {
    box.style.color = "var(--red)";
    box.textContent = e.message;
  }
});

async function loadGitStatus() {
  try {
    const d = await api("/api/git/status");
    state.gitFiles = d.files;
    const validSet = new Set(d.files.map((f) => f.path));
    state.selectedPaths.forEach((p) => { if (!validSet.has(p)) state.selectedPaths.delete(p); });
    if (state.activeDiffPath && !validSet.has(state.activeDiffPath)) {
      state.activeDiffPath = null;
      document.getElementById("diff-filename").textContent = t("diffPickPrompt");
      document.getElementById("diff-content").innerHTML = `<div class="empty-state">${esc(t("diffEmptyPrompt"))}</div>`;
    } else if (state.activeDiffPath) {
      const curItem = d.files.find((f) => f.path === state.activeDiffPath);
      if (curItem && curItem.kind === "deleted" && /\.(png|jpe?g|webp|gif|bmp)$/i.test(curItem.path)) {
        document.getElementById("diff-content").innerHTML = `<div class="empty-state muted">--- Deleted: ${esc(curItem.path)}</div>`;
      }
    }
    renderGitFiles();
  } catch (e) {
    document.getElementById("git-files-list").innerHTML = `<div class="empty-state">${esc(e.message)}</div>`;
  }
}

function renderGitFiles() {
  const filter = document.getElementById("git-filter").value.trim().toLowerCase();
  const listEl = document.getElementById("git-files-list");
  const filtered = state.gitFiles.filter((f) => f.path.toLowerCase().includes(filter));
  document.getElementById("git-selected-count").textContent = state.selectedPaths.size;

  if (!filtered.length) {
    listEl.innerHTML = `<div class="empty-state">${esc(state.gitFiles.length === 0 ? t("gitClean") : t("gitNothingFound"))}</div>`;
    return;
  }

  listEl.innerHTML = "";
  const badgeMap = { modified: ["M", "badge-yellow"], added: ["A", "badge-green"], deleted: ["D", "badge-red"], untracked: ["??", "badge-cyan"] };
  filtered.forEach((f) => {
    const row = document.createElement("div");
    row.className = `file-row${state.activeDiffPath === f.path ? " selected" : ""}`;
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.selectedPaths.has(f.path);
    cb.addEventListener("click", (ev) => ev.stopPropagation());
    cb.addEventListener("change", () => {
      if (cb.checked) state.selectedPaths.add(f.path);
      else state.selectedPaths.delete(f.path);
      document.getElementById("git-selected-count").textContent = state.selectedPaths.size;
    });
    const [lbl, cls] = badgeMap[f.kind] || [f.code, "badge-blue"];
    const bdg = document.createElement("span");
    bdg.className = `badge ${cls}`;
    bdg.textContent = lbl;
    const p = document.createElement("span");
    p.className = "file-path mono";
    p.title = f.path;
    p.textContent = f.path;
    row.append(cb, bdg, p);
    row.addEventListener("click", () => loadDiff(f.path));
    listEl.appendChild(row);
  });
}

async function loadDiff(path) {
  state.activeDiffPath = path;
  renderGitFiles();
  document.getElementById("diff-filename").textContent = path;
  const contentEl = document.getElementById("diff-content");
  contentEl.innerHTML = `<div class="empty-state">${esc(t("diffLoading"))}</div>`;

  const fileItem = state.gitFiles.find((f) => f.path === path);
  const isDeleted = Boolean(fileItem && fileItem.kind === "deleted");
  const isImg = /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(path);
  const isSvg = /\.svg$/i.test(path);
  const imgUrl = `/api/git/raw?path=${encodeURIComponent(path)}&t=${Date.now()}`;
  const imgHtml = isImg && !isDeleted
    ? `<div class="diff-img-box"><img src="${imgUrl}" alt="${esc(path)}" onerror="this.parentElement.remove()"></div>`
    : "";

  if (isImg && !isSvg) {
    contentEl.innerHTML = isDeleted
      ? `<div class="empty-state muted">--- Deleted: ${esc(path)}</div>`
      : imgHtml + `<div class="empty-state small">${esc(path)}</div>`;
    return;
  }

  try {
    const d = await api(`/api/git/diff?path=${encodeURIComponent(path)}`);
    if (!d.diff) {
      contentEl.innerHTML = imgHtml || `<div class="empty-state">${esc(t("diffNoText"))}</div>`;
      return;
    }
    const textHtml = d.diff.split("\n").map((ln) => {
      let cls = "";
      if (ln.startsWith("+++") || ln.startsWith("---") || ln.startsWith("diff ") || ln.startsWith("index ")) cls = "diff-meta";
      else if (ln.startsWith("@@")) cls = "diff-hunk";
      else if (ln.startsWith("+")) cls = "diff-add";
      else if (ln.startsWith("-")) cls = "diff-del";
      return `<div class="diff-line ${cls}">${esc(ln) || " "}</div>`;
    }).join("");
    contentEl.innerHTML = imgHtml + textHtml;
  } catch (e) {
    contentEl.innerHTML = `<div class="empty-state red">${esc(e.message)}</div>`;
  }
}

document.getElementById("git-filter").addEventListener("input", renderGitFiles);
document.getElementById("btn-select-all").addEventListener("click", () => { state.gitFiles.forEach((f) => state.selectedPaths.add(f.path)); renderGitFiles(); });
document.getElementById("btn-select-none").addEventListener("click", () => { state.selectedPaths.clear(); renderGitFiles(); });
document.getElementById("btn-select-configs").addEventListener("click", () => {
  state.selectedPaths.clear();
  const imgExt = /\.(jpg|jpeg|png|webp|gif)$/i;
  state.gitFiles.forEach((f) => { if (!imgExt.test(f.path)) state.selectedPaths.add(f.path); });
  renderGitFiles();
});

async function runSecretsCheck(files) {
  const res = await api("/api/git/check-secrets", { method: "POST", body: JSON.stringify({ files }) });
  return res.warnings || [];
}

document.getElementById("btn-check-secrets").addEventListener("click", async () => {
  const files = Array.from(state.selectedPaths);
  if (!files.length) return toast(t("pickFilesFirst"), "err");
  const warnings = await runSecretsCheck(files);
  if (!warnings.length) toast(t("noSecretsToast"), "ok");
  else {
    document.getElementById("secrets-list").innerHTML = warnings.map((w) => `<div>${esc(w.file)}:${w.line} — ${esc(w.type)}</div>`).join("");
    document.getElementById("modal-secrets").classList.remove("hidden");
  }
});

async function executePush() {
  const files = Array.from(state.selectedPaths);
  const message = document.getElementById("commit-message").value.trim();
  const consoleEl = document.getElementById("git-console");
  const btn = document.getElementById("btn-push");
  btn.disabled = true;
  consoleEl.classList.remove("hidden");
  consoleEl.style.color = "var(--muted)";
  consoleEl.textContent = t("pushingLog");
  try {
    const res = await api("/api/git/push", { method: "POST", body: JSON.stringify({ files, message }) });
    consoleEl.style.color = "var(--green)";
    consoleEl.textContent = res.log || t("pushOkLog");
    document.getElementById("commit-message").value = "";
    state.selectedPaths.clear();
    toast(t("pushOkToast"), "ok");
    await refreshAll();
  } catch (e) {
    consoleEl.style.color = "var(--red)";
    consoleEl.textContent = e.message;
    toast(t("pushErrToast"), "err");
  } finally {
    btn.disabled = false;
  }
}

document.getElementById("btn-push").addEventListener("click", async () => {
  const files = Array.from(state.selectedPaths);
  const message = document.getElementById("commit-message").value.trim();
  if (!files.length) return toast(t("pickFileOne"), "err");
  if (!message) return toast(t("enterCommitMsg"), "err");
  const warnings = await runSecretsCheck(files);
  if (warnings.length > 0) {
    document.getElementById("secrets-list").innerHTML = warnings.map((w) => `<div>${esc(w.file)}:${w.line} — ${esc(w.type)}</div>`).join("");
    document.getElementById("modal-secrets").classList.remove("hidden");
    return;
  }
  await executePush();
});

document.getElementById("btn-cancel-secrets").addEventListener("click", () => document.getElementById("modal-secrets").classList.add("hidden"));
document.getElementById("btn-force-push").addEventListener("click", async () => {
  document.getElementById("modal-secrets").classList.add("hidden");
  await executePush();
});

function parseFilename(cd, fallback) {
  if (!cd) return fallback;
  const mUtf = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (mUtf) {
    try { return decodeURIComponent(mUtf[1]); } catch (_) {}
  }
  const mAscii = cd.match(/filename="([^"]+)"/i);
  return mAscii ? mAscii[1] : fallback;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


async function extractDroppedItems(dt) {
  const rawFiles = Array.from((dt && dt.files) || []);
  const fileItems = Array.from((dt && dt.items) || []).filter((it) => it.kind === "file");
  const entries = fileItems
    .map((it) => (typeof it.webkitGetAsEntry === "function" ? it.webkitGetAsEntry() : null))
    .filter(Boolean);

  if (entries.some((en) => en.isDirectory)) {
    try {
      const groups = await Promise.all(entries.map((en) => traverseEntry(en)));
      const flat = groups.flat();
      if (flat.length > 0) return { items: flat, rawCount: rawFiles.length };
    } catch (_) {}
  }

  return {
    items: rawFiles.map((f) => ({ file: f, relPath: f.name })),
    rawCount: rawFiles.length,
  };
}

function reportDropResult(result, added, skipped, skippedNames = []) {
  const sample = skippedNames.length ? `: ${skippedNames.join(", ")}` : "";
  if (result.items.length === 0) {
    toast(t("dropEmpty"), "err");
  } else if (added > 0 && skipped > 0) {
    toast(`${t("dropAddedSkip")} ${added} / ${skipped}${sample}`, "ok");
  } else if (added > 0) {
    toast(`${t("dropAdded")} ${added}`, "ok");
  } else if (skipped > 0) {
    toast(`${t("dropBadFmt")} (${skipped}${sample})`, "err");
  }
}

window.addEventListener("dragover", (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) e.preventDefault();
});
window.addEventListener("drop", (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) e.preventDefault();
});

function bindDropzone(zone, input, onFiles) {
  zone.addEventListener("click", () => input.click());
  zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("dragover"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("dragover");
    if (e.dataTransfer.files && e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
  });
  input.addEventListener("change", () => {
    if (input.files && input.files.length) onFiles(Array.from(input.files));
    input.value = "";
  });
}

function buildChatFormData() {
  const fd = new FormData();
  fd.append("file", state.chatFile);
  fd.append("fmt", document.getElementById("chat-format").value);
  fd.append("chunk_kb", document.getElementById("chat-chunk").value);
  fd.append("strip_thoughts", document.getElementById("chat-strip-thoughts").checked ? "true" : "false");
  fd.append("include_system", document.getElementById("chat-include-system").checked ? "true" : "false");
  return fd;
}

async function previewChat() {
  if (!state.chatFile) return;
  const stats = document.getElementById("chat-stats-card");
  const prev = document.getElementById("chat-preview");
  stats.textContent = t("chatWorking");
  try {
    const res = await fetch("/api/convert/chat/preview", { method: "POST", body: buildChatFormData() });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.detail || `HTTP ${res.status}`);
    state.chatPreviewText = d.preview || "";
    stats.innerHTML = `<div class="stats-pills">
      <span class="badge badge-blue">${esc(t("chatFmtBadge"))} ${esc(d.format_label)}</span>
      <span class="badge badge-cyan">${esc(fmtBytes(d.orig_bytes))} → ${esc(fmtBytes(d.clean_bytes))}</span>
      <span class="badge badge-green">${esc(t("chatSaved"))} ${d.saved_pct}%</span>
      <span class="badge badge-indigo">${esc(t("chatTokens"))} ~${d.est_tokens.toLocaleString()}</span>
      <span class="badge badge-yellow">${esc(t("chatParts"))} ${d.parts_count}</span>
    </div>`;
    prev.textContent = d.preview || "";
    document.getElementById("btn-chat-download").disabled = false;
    document.getElementById("btn-chat-copy").disabled = !state.chatPreviewText;
  } catch (e) {
    stats.innerHTML = `<span class="red">${esc(e.message)}</span>`;
    prev.textContent = "";
    document.getElementById("btn-chat-download").disabled = true;
    document.getElementById("btn-chat-copy").disabled = true;
  }
}

bindDropzone(
  document.getElementById("chat-dropzone"),
  document.getElementById("chat-file-input"),
  (files) => {
    state.chatFile = files[0];
    document.getElementById("chat-file-label").textContent = `${state.chatFile.name} (${fmtBytes(state.chatFile.size)})`;
    previewChat();
  }
);

["chat-format", "chat-chunk", "chat-strip-thoughts", "chat-include-system"].forEach((id) => {
  document.getElementById(id).addEventListener("change", () => { if (state.chatFile) previewChat(); });
});

document.getElementById("btn-chat-download").addEventListener("click", async () => {
  if (!state.chatFile) return;
  const btn = document.getElementById("btn-chat-download");
  btn.disabled = true;
  try {
    const res = await fetch("/api/convert/chat/download", { method: "POST", body: buildChatFormData() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const fname = parseFilename(res.headers.get("Content-Disposition"), "clean_chat.txt");
    triggerBlobDownload(blob, fname);
    toast(fname, "ok");
    loadHistory();
  } catch (e) {
    toast(e.message, "err");
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btn-chat-copy").addEventListener("click", async () => {
  if (!state.chatPreviewText) return;
  await navigator.clipboard.writeText(state.chatPreviewText);
  toast(t("chatCopied"), "ok");
});

const ALLOWED_MD_EXT = /\.(md|zip|png|jpe?g|webp|svg|gif)$/i;

function addMdItems(items) {
  let added = 0, skipped = 0;
  const skippedNames = [];
  items.forEach(({ file, relPath }) => {
    if (!ALLOWED_MD_EXT.test(relPath)) {
      skipped++;
      if (skippedNames.length < 3) skippedNames.push(relPath);
      return;
    }
    if (!state.mdFiles.some((ex) => ex.relPath === relPath && ex.file.size === file.size)) {
      state.mdFiles.push({ file, relPath });
      added++;
    }
  });
  renderMdFiles();
  return { added, skipped, skippedNames };
}

function readAllEntries(reader) {
  return new Promise((resolve) => {
    const all = [];
    const pump = () => {
      reader.readEntries((batch) => {
        if (!batch.length) return resolve(all);
        all.push(...batch);
        pump();
      }, () => resolve(all));
    };
    pump();
  });
}

async function traverseEntry(entry, prefix = "") {
  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file((file) => resolve([{ file, relPath: prefix ? `${prefix}/${file.name}` : file.name }]), () => resolve([]));
    });
  }
  if (entry.isDirectory) {
    const children = await readAllEntries(entry.createReader());
    const next = prefix ? `${prefix}/${entry.name}` : entry.name;
    const nested = await Promise.all(children.map((ch) => traverseEntry(ch, next)));
    return nested.flat();
  }
  return [];
}

function renderMdFiles() {
  const wrap = document.getElementById("md-file-list");
  wrap.innerHTML = "";
  state.mdFiles.forEach((item, idx) => {
    const chip = document.createElement("span");
    chip.className = "chip mono";
    chip.title = item.relPath;
    chip.textContent = `${item.relPath} (${fmtBytes(item.file.size)}) `;
    const x = document.createElement("button");
    x.className = "chip-x";
    x.textContent = "×";
    x.addEventListener("click", () => {
      state.mdFiles.splice(idx, 1);
      renderMdFiles();
    });
    chip.appendChild(x);
    wrap.appendChild(chip);
  });
  const has = state.mdFiles.length > 0;
  document.getElementById("btn-md-build").disabled = !has;
  document.getElementById("btn-md-clear").disabled = !has;
}

const mdZone = document.getElementById("md-dropzone");
const mdFileInput = document.getElementById("md-file-input");
const mdDirInput = document.getElementById("md-dir-input");

mdZone.addEventListener("click", () => mdFileInput.click());
mdZone.addEventListener("dragover", (e) => { e.preventDefault(); mdZone.classList.add("dragover"); });
mdZone.addEventListener("dragleave", () => mdZone.classList.remove("dragover"));
mdZone.addEventListener("drop", async (e) => {
  e.preventDefault();
  e.stopPropagation();
  mdZone.classList.remove("dragover");
  const result = await extractDroppedItems(e.dataTransfer);
  const res = addMdItems(result.items);
  reportDropResult(result, res.added, res.skipped, res.skippedNames);
});

mdFileInput.addEventListener("change", () => {
  addMdItems(Array.from(mdFileInput.files || []).map((f) => ({ file: f, relPath: f.name })));
  mdFileInput.value = "";
});

document.getElementById("btn-md-pick-dir").addEventListener("click", () => mdDirInput.click());
mdDirInput.addEventListener("change", () => {
  addMdItems(Array.from(mdDirInput.files || []).map((f) => ({ file: f, relPath: f.webkitRelativePath || f.name })));
  mdDirInput.value = "";
});

document.getElementById("btn-md-clear").addEventListener("click", () => {
  state.mdFiles = [];
  document.getElementById("md-warnings").classList.add("hidden");
  renderMdFiles();
});

document.getElementById("btn-md-build").addEventListener("click", async () => {
  if (!state.mdFiles.length) return;
  const btn = document.getElementById("btn-md-build");
  const warnBox = document.getElementById("md-warnings");
  warnBox.classList.add("hidden");
  btn.disabled = true;
  const origTxt = btn.textContent;
  btn.textContent = t("mdBuilding");

  try {
    const fd = new FormData();
    state.mdFiles.forEach((item) => fd.append("files", item.file));
    fd.append("rel_paths", JSON.stringify(state.mdFiles.map((item) => item.relPath)));
    fd.append("output_mode", document.getElementById("md-output-mode").value);
    fd.append("strip_hr", document.getElementById("md-strip-hr").checked ? "true" : "false");
    fd.append("body_font_pt", document.getElementById("md-body-pt").value);
    fd.append("line_spacing", document.getElementById("md-line-spacing").value);
    fd.append("code_font_pt", document.getElementById("md-code-pt").value);
    fd.append("max_img_cm", document.getElementById("md-max-img").value);

    const res = await fetch("/api/convert/md/download", { method: "POST", body: fd });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }

    const wHdr = res.headers.get("X-Dotpilot-Warnings");
    if (wHdr) {
      try {
        const warns = JSON.parse(decodeURIComponent(wHdr));
        if (warns.length) {
          warnBox.innerHTML = `<strong>${esc(t("mdWarnTitle"))}</strong><br>${warns.map(esc).join("<br>")}`;
          warnBox.classList.remove("hidden");
        }
      } catch (_) {}
    }

    const blob = await res.blob();
    const fname = parseFilename(res.headers.get("Content-Disposition"), "document.docx");
    triggerBlobDownload(blob, fname);
    toast(`${t("mdDone")} (${fname})`, "ok");
    loadHistory();
  } catch (e) {
    toast(e.message, "err");
  } finally {
    btn.textContent = origTxt;
    btn.disabled = state.mdFiles.length === 0;
  }
});

async function loadPackages() {
  const d = await api("/api/packages");
  state.packagesData = d;
  document.getElementById("ov-packages").textContent = `${d.counts.total_pacman} + ${d.counts.flatpak}`;
  document.getElementById("ov-packages-sub").textContent = `pacman (${d.counts.explicit_native} ${t("pkgExplicitSub")}, ${d.counts.foreign_aur} AUR) + flatpak`;
  document.getElementById("pkg-stats").innerHTML = `
    <span class="badge badge-blue">${esc(t("statTotalPacman"))} ${d.counts.total_pacman}</span>
    <span class="badge badge-cyan">${esc(t("statExplicit"))} ${d.counts.explicit_native}</span>
    <span class="badge badge-indigo">${esc(t("statAur"))} ${d.counts.foreign_aur}</span>
    <span class="badge badge-green">Flatpak: ${d.counts.flatpak}</span>
    <span class="badge badge-yellow">${esc(t("statInRepo"))} ${d.counts.repo_common} common / ${d.counts.repo_extra} extra</span>
  `;
  renderPackages();
}

function renderPackages() {
  const d = state.packagesData;
  if (!d) return;
  const q = document.getElementById("pkg-filter").value.trim().toLowerCase();

  const missing = d.missing_from_repo.filter((p) => p.toLowerCase().includes(q));
  document.getElementById("pkg-missing-count").textContent = d.missing_from_repo.length;
  const missingEl = document.getElementById("pkg-missing-list");
  missingEl.innerHTML = missing.length ? "" : `<div class="empty-state">${esc(t("pkgAllSynced"))}</div>`;
  missing.forEach((pkg) => {
    const row = document.createElement("div");
    row.className = "pkg-row";
    const name = document.createElement("span");
    name.className = "mono";
    name.textContent = pkg;
    const acts = document.createElement("div");
    acts.className = "pkg-actions";
    ["common", "extra"].forEach((target) => {
      const b = document.createElement("button");
      b.className = "btn btn-outline btn-xs";
      b.textContent = `+ ${target}`;
      b.addEventListener("click", () => addPackage(pkg, target));
      acts.appendChild(b);
    });
    row.append(name, acts);
    missingEl.appendChild(row);
  });

  const fpMissing = d.flatpak_missing_from_repo.filter((p) => p.toLowerCase().includes(q));
  document.getElementById("pkg-flatpak-count").textContent = d.flatpak_missing_from_repo.length;
  const fpEl = document.getElementById("pkg-flatpak-missing-list");
  fpEl.innerHTML = fpMissing.length ? "" : `<div class="muted small">${esc(t("fpAllSynced"))}</div>`;
  fpMissing.forEach((pkg) => {
    const row = document.createElement("div");
    row.className = "pkg-row";
    const name = document.createElement("span");
    name.className = "mono small";
    name.textContent = pkg;
    const b = document.createElement("button");
    b.className = "btn btn-outline btn-xs";
    b.textContent = "+ flatpak";
    b.addEventListener("click", () => addPackage(pkg, "flatpak"));
    row.append(name, b);
    fpEl.appendChild(row);
  });

  document.getElementById("pkg-aur-list").innerHTML = d.foreign_packages
    .filter((p) => p.toLowerCase().includes(q))
    .map((p) => `<span class="chip mono">${esc(p)}</span>`).join("") || `<span class="muted small">${esc(t("none"))}</span>`;

  const niEl = document.getElementById("pkg-not-installed-list");
  const niItems = (d.not_installed_detailed || d.not_installed_from_repo.map((p) => ({ package: p, target: "common" })))
    .filter((it) => it.package.toLowerCase().includes(q));
  niEl.innerHTML = "";
  if (!niItems.length) {
    niEl.innerHTML = `<span class="muted small">${esc(t("allInstalled"))}</span>`;
  } else {
    niItems.forEach((it) => {
      const chip = document.createElement("span");
      chip.className = "chip mono muted";
      chip.title = `common/packages-${it.target}.txt`;
      chip.textContent = `${it.package} `;
      const x = document.createElement("button");
      x.className = "chip-x";
      x.title = `Remove from ${it.target}`;
      x.textContent = "×";
      x.addEventListener("click", () => removePackage(it.package, it.target));
      chip.appendChild(x);
      niEl.appendChild(chip);
    });
  }
}

document.getElementById("pkg-filter").addEventListener("input", renderPackages);

async function addPackage(pkg, target) {
  try {
    const res = await api("/api/packages/add", { method: "POST", body: JSON.stringify({ package: pkg, target }) });
    toast(`${t("addedTo")} ${res.file}`, "ok");
    await refreshAll();
  } catch (e) {
    toast(e.message, "err");
  }
}

async function loadTracked() {
  const d = await api("/api/tracked");
  const el = document.getElementById("tracked-list");
  el.innerHTML = "";
  d.items.forEach((item) => {
    const card = document.createElement("div");
    card.className = "tracked-item";
    const statusBadge = item.is_symlink
      ? `<span class="badge badge-green">${esc(t("badgeSymlink"))}</span>`
      : item.exists_local
      ? `<span class="badge badge-blue">${esc(t("badgeLocalOk"))}</span>`
      : `<span class="badge badge-red">${esc(t("badgeLocalMissing"))}</span>`;
    card.innerHTML = `
      <div class="tracked-top">
        <div><strong>${esc(item.name)}</strong> <span class="badge badge-cyan">${esc(item.category)}</span> ${statusBadge}</div>
        <button class="btn btn-danger btn-xs">${esc(t("btnDelete"))}</button>
      </div>
      <div class="tracked-paths mono">
        <div>${esc(t("lblSystem"))} ${esc(item.local_path)}</div>
        <div>${esc(t("lblRepo"))} ${esc(item.repo_path)}</div>
      </div>
      ${item.note ? `<div class="muted small" style="margin-top:6px;">${esc(item.note)}</div>` : ""}
    `;
    card.querySelector("button").addEventListener("click", async () => {
      await api(`/api/tracked/${item.id}`, { method: "DELETE" });
      toast(t("deletedFromDb"), "ok");
      loadTracked();
      loadHistory();
    });
    el.appendChild(card);
  });
}

document.getElementById("form-tracked").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api("/api/tracked", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("tr-name").value,
        category: document.getElementById("tr-cat").value,
        local_path: document.getElementById("tr-local").value,
        repo_path: document.getElementById("tr-repo").value,
        note: document.getElementById("tr-note").value,
      }),
    });
    e.target.reset();
    toast(t("savedToDb"), "ok");
    loadTracked();
    loadHistory();
  } catch (err) {
    toast(err.message, "err");
  }
});

async function loadHistory() {
  const d = await api("/api/history");
  document.getElementById("history-list").innerHTML = d.items.map((h) => `
    <div class="history-item">
      <div class="history-top">
        <span class="badge ${h.status === "error" ? "badge-red" : "badge-blue"}">${esc(h.action)}</span>
        <span class="muted small mono">${esc(h.created_at)}</span>
      </div>
      <div class="small">${esc(h.details)}</div>
    </div>
  `).join("");
}

document.getElementById("btn-edit-repo").addEventListener("click", () => document.getElementById("modal-repo").classList.remove("hidden"));
document.getElementById("btn-cancel-repo").addEventListener("click", () => document.getElementById("modal-repo").classList.add("hidden"));
document.getElementById("btn-save-repo").addEventListener("click", async () => {
  try {
    await api("/api/settings/repo", { method: "POST", body: JSON.stringify({ repo_path: document.getElementById("input-repo-path").value }) });
    document.getElementById("modal-repo").classList.add("hidden");
    toast(t("repoUpdated"), "ok");
    await refreshAll();
  } catch (e) {
    toast(e.message, "err");
  }
});

async function refreshAll() {
  await Promise.all([loadOverview(), loadGitStatus(), loadPackages(), loadTracked(), loadHistory()]);
  loadRemoteStatus();
}

document.getElementById("btn-refresh-all").addEventListener("click", async () => {
  await refreshAll();
  toast(t("refreshed"), "ok");
});


const ALLOWED_OFFICE_EXT = /\.(docx?|docm|dotx|dotm|f?odt|rtf|pptx?|pptm|odp|xlsx?|xlsm|ods|csv|zip)$/i;

function addOfficeItems(items) {
  let added = 0, skipped = 0;
  const skippedNames = [];
  items.forEach(({ file, relPath }) => {
    if (!ALLOWED_OFFICE_EXT.test(relPath)) {
      skipped++;
      if (skippedNames.length < 3) skippedNames.push(relPath);
      return;
    }
    if (!state.officeFiles.some((ex) => ex.relPath === relPath && ex.file.size === file.size)) {
      state.officeFiles.push({ file, relPath });
      added++;
    }
  });
  renderOfficeFiles();
  return { added, skipped, skippedNames };
}

function renderOfficeFiles() {
  const wrap = document.getElementById("office-file-list");
  wrap.innerHTML = "";
  state.officeFiles.forEach((item, idx) => {
    const chip = document.createElement("span");
    chip.className = "chip mono";
    chip.title = item.relPath;
    chip.textContent = `${item.relPath} (${fmtBytes(item.file.size)}) `;
    const x = document.createElement("button");
    x.className = "chip-x";
    x.textContent = "×";
    x.addEventListener("click", () => {
      state.officeFiles.splice(idx, 1);
      renderOfficeFiles();
    });
    chip.appendChild(x);
    wrap.appendChild(chip);
  });
  const has = state.officeFiles.length > 0;
  document.getElementById("btn-office-build").disabled = !has;
  document.getElementById("btn-office-clear").disabled = !has;
}

const offZone = document.getElementById("office-dropzone");
const offFileInput = document.getElementById("office-file-input");
const offDirInput = document.getElementById("office-dir-input");

offZone.addEventListener("click", () => offFileInput.click());
offZone.addEventListener("dragover", (e) => { e.preventDefault(); offZone.classList.add("dragover"); });
offZone.addEventListener("dragleave", () => offZone.classList.remove("dragover"));
offZone.addEventListener("drop", async (e) => {
  e.preventDefault();
  e.stopPropagation();
  offZone.classList.remove("dragover");
  const result = await extractDroppedItems(e.dataTransfer);
  const res = addOfficeItems(result.items);
  reportDropResult(result, res.added, res.skipped, res.skippedNames);
});

offFileInput.addEventListener("change", () => {
  addOfficeItems(Array.from(offFileInput.files || []).map((f) => ({ file: f, relPath: f.name })));
  offFileInput.value = "";
});

document.getElementById("btn-office-pick-dir").addEventListener("click", () => offDirInput.click());
offDirInput.addEventListener("change", () => {
  addOfficeItems(Array.from(offDirInput.files || []).map((f) => ({ file: f, relPath: f.webkitRelativePath || f.name })));
  offDirInput.value = "";
});

document.getElementById("btn-office-clear").addEventListener("click", () => {
  state.officeFiles = [];
  document.getElementById("office-warnings").classList.add("hidden");
  renderOfficeFiles();
});

document.getElementById("btn-office-build").addEventListener("click", async () => {
  if (!state.officeFiles.length) return;
  const btn = document.getElementById("btn-office-build");
  const warnBox = document.getElementById("office-warnings");
  warnBox.classList.add("hidden");
  btn.disabled = true;
  const origTxt = btn.textContent;
  btn.textContent = t("officeBuilding");
  try {
    const fd = new FormData();
    state.officeFiles.forEach((item) => fd.append("files", item.file));
    fd.append("rel_paths", JSON.stringify(state.officeFiles.map((item) => item.relPath)));

    const res = await fetch("/api/convert/office/download", { method: "POST", body: fd });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    const wHdr = res.headers.get("X-Dotpilot-Warnings");
    if (wHdr) {
      try {
        const warns = JSON.parse(decodeURIComponent(wHdr));
        if (warns.length) {
          warnBox.innerHTML = `<strong>${esc(t("mdWarnTitle"))}</strong><br>${warns.map(esc).join("<br>")}`;
          warnBox.classList.remove("hidden");
        }
      } catch (_) {}
    }
    const blob = await res.blob();
    const fname = parseFilename(res.headers.get("Content-Disposition"), "converted.pdf");
    triggerBlobDownload(blob, fname);
    toast(`${t("officeDone")} (${fname})`, "ok");
    loadHistory();
  } catch (e) {
    toast(e.message, "err");
  } finally {
    btn.textContent = origTxt;
    btn.disabled = state.officeFiles.length === 0;
  }
});

function syncWpControls() {
  const mode = document.getElementById("wp-mode").value;
  document.getElementById("wp-preset-wrap").classList.toggle("hidden", mode !== "smooth");
  document.getElementById("wp-smooth-wrap").classList.toggle("hidden", mode !== "smooth");
  document.getElementById("wp-strength-val").textContent = `${document.getElementById("wp-strength").value}%`;
  document.getElementById("wp-smoothness-val").textContent = (Number(document.getElementById("wp-smoothness").value) / 100).toFixed(2);
  const dk = Number(document.getElementById("wp-darkness").value);
  document.getElementById("wp-darkness-val").textContent = `${dk > 0 ? "+" : ""}${dk}%`;
}

function buildWpFormData() {
  const fd = new FormData();
  fd.append("file", state.wpFile);
  fd.append("mode", document.getElementById("wp-mode").value);
  fd.append("preset", document.getElementById("wp-preset").value);
  fd.append("strength", String(Number(document.getElementById("wp-strength").value) / 100));
  fd.append("smoothness", String(Number(document.getElementById("wp-smoothness").value) / 100));
  fd.append("darkness", String(Number(document.getElementById("wp-darkness").value) / 100));
  return fd;
}

async function renderWpPreview() {
  if (!state.wpFile) return;
  if (state.wpAbort) state.wpAbort.abort();
  state.wpAbort = new AbortController();
  const statusEl = document.getElementById("wp-status");
  const outBox = document.getElementById("wp-out-box");
  statusEl.textContent = t("wpRendering");
  try {
    const res = await fetch("/api/convert/wallpaper/preview", {
      method: "POST",
      body: buildWpFormData(),
      signal: state.wpAbort.signal,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    const blob = await res.blob();
    if (state.wpOutUrl) URL.revokeObjectURL(state.wpOutUrl);
    state.wpOutUrl = URL.createObjectURL(blob);
    outBox.innerHTML = `<img src="${state.wpOutUrl}" alt="Zero 246">`;
    statusEl.textContent = "";
    document.getElementById("btn-wp-download").disabled = false;
  } catch (e) {
    if (e.name === "AbortError") return;
    statusEl.textContent = "";
    outBox.innerHTML = `<span class="red small">${esc(e.message)}</span>`;
    document.getElementById("btn-wp-download").disabled = true;
  }
}

function scheduleWpPreview() {
  syncWpControls();
  if (!state.wpFile) return;
  clearTimeout(state.wpTimer);
  state.wpTimer = setTimeout(renderWpPreview, 180);
}

bindDropzone(
  document.getElementById("wp-dropzone"),
  document.getElementById("wp-file-input"),
  (files) => {
    const f = files[0];
    if (!f) return;
    state.wpFile = f;
    document.getElementById("wp-file-label").textContent = `${f.name} (${fmtBytes(f.size)})`;
    if (state.wpOrigUrl) URL.revokeObjectURL(state.wpOrigUrl);
    state.wpOrigUrl = URL.createObjectURL(f);
    document.getElementById("wp-orig-box").innerHTML = `<img src="${state.wpOrigUrl}" alt="Original">`;
    document.getElementById("btn-wp-reset").disabled = false;
    syncWpControls();
    renderWpPreview();
  }
);

["wp-mode", "wp-preset"].forEach((id) => {
  document.getElementById(id).addEventListener("change", () => {
    syncWpControls();
    if (state.wpFile) renderWpPreview();
  });
});

["wp-strength", "wp-smoothness", "wp-darkness"].forEach((id) => {
  document.getElementById(id).addEventListener("input", scheduleWpPreview);
});

document.getElementById("btn-wp-reset").addEventListener("click", () => {
  document.getElementById("wp-mode").value = "smooth";
  document.getElementById("wp-preset").value = "cool";
  document.getElementById("wp-strength").value = "85";
  document.getElementById("wp-smoothness").value = "10";
  document.getElementById("wp-darkness").value = "0";
  syncWpControls();
  if (state.wpFile) renderWpPreview();
});

document.getElementById("btn-wp-download").addEventListener("click", async () => {
  if (!state.wpFile) return;
  const btn = document.getElementById("btn-wp-download");
  const statusEl = document.getElementById("wp-status");
  btn.disabled = true;
  statusEl.textContent = t("wpSaving");
  try {
    const res = await fetch("/api/convert/wallpaper/download", { method: "POST", body: buildWpFormData() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const fname = parseFilename(res.headers.get("Content-Disposition"), "wallpaper_zero246.png");
    triggerBlobDownload(blob, fname);
    toast(`${t("wpDone")} (${fname})`, "ok");
    loadHistory();
  } catch (e) {
    toast(e.message, "err");
  } finally {
    statusEl.textContent = "";
    btn.disabled = false;
  }
});

syncWpControls();


function syncPullButton() {
  const btn = document.getElementById("btn-pull-dotfiles");
  if (!btn) return;
  const rs = state.remoteStatus;
  btn.classList.remove("btn-pull-alert");
  if (rs && rs.ok && rs.behind > 0) {
    btn.textContent = `${t("btnPullDotfiles")} (${rs.behind})`;
    btn.classList.add("btn-pull-alert");
  } else if (rs && rs.ok && rs.ahead > 0) {
    btn.textContent = `${t("btnPullDotfiles")} ↑${rs.ahead}`;
  } else {
    btn.textContent = t("btnPullDotfiles");
  }
}

async function loadRemoteStatus() {
  try {
    const rs = await api("/api/git/remote-status");
    state.remoteStatus = rs;
    syncPullButton();
    const banner = document.getElementById("ov-status-banner");
    const oldBadge = banner ? banner.querySelector(".remote-behind-badge") : null;
    if (oldBadge) oldBadge.remove();
    if (banner && rs.ok && rs.behind > 0) {
      const sp = document.createElement("span");
      sp.className = "badge badge-blue remote-behind-badge";
      sp.textContent = `↓ ${rs.behind} ${t("remoteBehind")}`;
      banner.appendChild(sp);
    }
  } catch (_) {}
}

async function removePackage(pkg, target) {
  try {
    const res = await api("/api/packages/remove", { method: "POST", body: JSON.stringify({ package: pkg, target }) });
    toast(`${t("removedFrom")} ${res.file}`, "ok");
    await refreshAll();
  } catch (e) {
    toast(e.message, "err");
  }
}

const clearLogBtn = document.getElementById("btn-clear-history");
if (clearLogBtn) {
  clearLogBtn.addEventListener("click", async () => {
    try {
      await api("/api/history", { method: "DELETE" });
      toast(t("logCleared"), "ok");
      loadHistory();
    } catch (e) {
      toast(e.message, "err");
    }
  });
}

const ALLOWED_PDF_EXT = /\.(pdf|zip|png|jpe?g|webp|bmp)$/i;
const PDF_HINTS = {
  to_docx: "pdfHintDocx",
  merge: "pdfHintMerge",
  compress: "pdfHintCompress",
  extract: "pdfHintExtract",
  strip_meta: "pdfHintMeta",
};

function syncPdfControls() {
  const actEl = document.getElementById("pdf-action");
  if (!actEl) return;
  const act = actEl.value;
  document.getElementById("pdf-quality-wrap").classList.toggle("hidden", act !== "compress");
  document.getElementById("pdf-pages-wrap").classList.toggle("hidden", act !== "extract");
  const hint = document.getElementById("pdf-mode-hint");
  if (hint) hint.textContent = t(PDF_HINTS[act] || "pdfHintDocx");
  renderPdfFiles();
}

function addPdfItems(items) {
  let added = 0, skipped = 0;
  const skippedNames = [];
  items.forEach(({ file, relPath }) => {
    if (!ALLOWED_PDF_EXT.test(relPath)) {
      skipped++;
      if (skippedNames.length < 3) skippedNames.push(relPath);
      return;
    }
    if (!state.pdfFiles.some((ex) => ex.relPath === relPath && ex.file.size === file.size)) {
      state.pdfFiles.push({ file, relPath });
      added++;
    }
  });
  renderPdfFiles();
  return { added, skipped, skippedNames };
}

function renderPdfFiles() {
  const wrap = document.getElementById("pdf-file-list");
  if (!wrap) return;
  const isMerge = document.getElementById("pdf-action").value === "merge";
  wrap.innerHTML = "";
  state.pdfFiles.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "pdf-row";
    const name = document.createElement("span");
    name.className = "pdf-row-name mono";
    name.title = item.relPath;
    name.textContent = `${isMerge ? `${idx + 1}. ` : ""}${item.relPath} (${fmtBytes(item.file.size)})`;
    const acts = document.createElement("div");
    acts.className = "pdf-row-acts";
    if (isMerge) {
      const up = document.createElement("button");
      up.className = "chip-move";
      up.textContent = "↑";
      up.disabled = idx === 0;
      up.addEventListener("click", () => {
        [state.pdfFiles[idx - 1], state.pdfFiles[idx]] = [state.pdfFiles[idx], state.pdfFiles[idx - 1]];
        renderPdfFiles();
      });
      const dn = document.createElement("button");
      dn.className = "chip-move";
      dn.textContent = "↓";
      dn.disabled = idx === state.pdfFiles.length - 1;
      dn.addEventListener("click", () => {
        [state.pdfFiles[idx], state.pdfFiles[idx + 1]] = [state.pdfFiles[idx + 1], state.pdfFiles[idx]];
        renderPdfFiles();
      });
      acts.append(up, dn);
    }
    const x = document.createElement("button");
    x.className = "chip-x";
    x.textContent = "×";
    x.addEventListener("click", () => {
      state.pdfFiles.splice(idx, 1);
      renderPdfFiles();
    });
    acts.appendChild(x);
    row.append(name, acts);
    wrap.appendChild(row);
  });
  const has = state.pdfFiles.length > 0;
  document.getElementById("btn-pdf-run").disabled = !has;
  document.getElementById("btn-pdf-clear").disabled = !has;
}

const pdfZone = document.getElementById("pdf-dropzone");
const pdfInput = document.getElementById("pdf-file-input");
if (pdfZone && pdfInput) {
  pdfZone.addEventListener("click", () => pdfInput.click());
  pdfZone.addEventListener("dragover", (e) => { e.preventDefault(); pdfZone.classList.add("dragover"); });
  pdfZone.addEventListener("dragleave", () => pdfZone.classList.remove("dragover"));
  pdfZone.addEventListener("drop", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    pdfZone.classList.remove("dragover");
    const result = await extractDroppedItems(e.dataTransfer);
    const res = addPdfItems(result.items);
    reportDropResult(result, res.added, res.skipped, res.skippedNames);
  });
  pdfInput.addEventListener("change", () => {
    const items = Array.from(pdfInput.files || []).map((f) => ({ file: f, relPath: f.name }));
    const res = addPdfItems(items);
    reportDropResult({ items }, res.added, res.skipped, res.skippedNames);
    pdfInput.value = "";
  });
  document.getElementById("pdf-action").addEventListener("change", syncPdfControls);
  document.getElementById("btn-pdf-clear").addEventListener("click", () => {
    state.pdfFiles = [];
    document.getElementById("pdf-warnings").classList.add("hidden");
    document.getElementById("pdf-preview-wrap").classList.add("hidden");
    document.getElementById("pdf-preview-frame").src = "about:blank";
    if (state.pdfPrevUrl) { URL.revokeObjectURL(state.pdfPrevUrl); state.pdfPrevUrl = null; }
    renderPdfFiles();
  });
  document.getElementById("btn-pdf-run").addEventListener("click", async () => {
    const act = document.getElementById("pdf-action").value;
    const pages = document.getElementById("pdf-pages").value.trim();
    if (!state.pdfFiles.length) return;
    if (act === "merge" && state.pdfFiles.length < 2) return toast(t("pdfNeedTwo"), "err");
    if (act === "extract" && !pages) return toast(t("pdfEnterPages"), "err");

    const btn = document.getElementById("btn-pdf-run");
    const warnBox = document.getElementById("pdf-warnings");
    warnBox.classList.add("hidden");
    btn.disabled = true;
    const origTxt = btn.textContent;
    btn.textContent = t("pdfRunning");
    try {
      const fd = new FormData();
      state.pdfFiles.forEach((item) => fd.append("files", item.file));
      fd.append("rel_paths", JSON.stringify(state.pdfFiles.map((item) => item.relPath)));
      fd.append("action", act);
      fd.append("pages", pages);
      fd.append("quality", document.getElementById("pdf-quality").value);

      const res = await fetch("/api/convert/pdf/download", { method: "POST", body: fd });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      const wHdr = res.headers.get("X-Dotpilot-Warnings");
      if (wHdr) {
        try {
          const warns = JSON.parse(decodeURIComponent(wHdr));
          if (warns.length) {
            warnBox.innerHTML = warns.map(esc).join("<br>");
            warnBox.classList.remove("hidden");
          }
        } catch (_) {}
      }
      const blob = await res.blob();
      const fname = parseFilename(res.headers.get("Content-Disposition"), "result.pdf");
      triggerBlobDownload(blob, fname);
      if (fname.toLowerCase().endsWith(".pdf")) {
        if (state.pdfPrevUrl) URL.revokeObjectURL(state.pdfPrevUrl);
        state.pdfPrevUrl = URL.createObjectURL(blob);
        document.getElementById("pdf-preview-name").textContent = fname;
        document.getElementById("pdf-preview-frame").src = state.pdfPrevUrl;
        document.getElementById("pdf-preview-wrap").classList.remove("hidden");
      }
      toast(`${t("pdfDone")} (${fname})`, "ok");
      loadHistory();
    } catch (e) {
      toast(e.message, "err");
    } finally {
      btn.textContent = origTxt;
      btn.disabled = state.pdfFiles.length === 0;
    }
  });
  syncPdfControls();
}


const pdfPrevClose = document.getElementById("btn-pdf-preview-close");
if (pdfPrevClose) {
  pdfPrevClose.addEventListener("click", () => {
    document.getElementById("pdf-preview-wrap").classList.add("hidden");
    document.getElementById("pdf-preview-frame").src = "about:blank";
    if (state.pdfPrevUrl) {
      URL.revokeObjectURL(state.pdfPrevUrl);
      state.pdfPrevUrl = null;
    }
  });
}

const cmdkModal = document.getElementById("modal-cmdk");
const cmdkInput = document.getElementById("cmdk-input");
const cmdkList = document.getElementById("cmdk-list");
let cmdkIdx = 0;
let cmdkFiltered = [];

function openSubtab(sub) {
  switchTab("convert");
  const btn = document.querySelector(`.subtab-btn[data-subtab="${sub}"]`);
  if (btn) btn.click();
}

function getCmdkItems() {
  const ru = state.lang === "ru";
  return [
    { label: ru ? "Главная (Overview)" : "Home (Overview)", group: "Tab", kw: "home overview главная", run: () => switchTab("overview") },
    { label: ru ? "Сохранить в Git" : "Save to Git", group: "Tab", kw: "git commit push diff сохранить", run: () => switchTab("git") },
    { label: ru ? "Программы (Packages)" : "Packages", group: "Tab", kw: "packages pacman flatpak программы", run: () => switchTab("packages") },
    { label: ru ? "Памятка & Лог" : "Notes & Log", group: "Tab", kw: "notes log history памятка лог", run: () => switchTab("tracked") },
    { label: ru ? "Конвертер: Чат ИИ → текст" : "Converter: AI Chat → Text", group: "Conv", kw: "chat ai clean чат", run: () => openSubtab("chat") },
    { label: ru ? "Конвертер: Markdown → ГОСТ" : "Converter: Markdown → GOST", group: "Conv", kw: "md markdown gost гост", run: () => openSubtab("md") },
    { label: ru ? "Конвертер: DOCX → PDF" : "Converter: DOCX → PDF", group: "Conv", kw: "docx word office pdf", run: () => openSubtab("office") },
    { label: ru ? "Конвертер: PDF & Метаданные" : "Converter: PDF & Metadata", group: "Conv", kw: "pdf merge compress extract exif meta метаданные", run: () => openSubtab("pdf") },
    { label: ru ? "Конвертер: Обои → Zero 246" : "Converter: Wallpaper → Zero 246", group: "Conv", kw: "wallpaper oboi обои zero 246", run: () => openSubtab("wallpaper") },
    { label: ru ? "↓ Подтянуть dotfiles (git pull)" : "↓ Pull dotfiles (git pull)", group: "Act", kw: "pull sync update подтянуть", run: () => { switchTab("overview"); document.getElementById("btn-pull-dotfiles").click(); } },
    { label: ru ? "Применить тему Zero 246" : "Apply Zero 246 theme", group: "Act", kw: "theme zero 246 apply тема", run: () => { switchTab("overview"); document.getElementById("btn-apply-theme").click(); } },
    { label: ru ? "Проверить скрипты (bash -n)" : "Check scripts (bash -n)", group: "Act", kw: "check syntax bash scripts проверка", run: () => { switchTab("overview"); document.getElementById("btn-check-syntax").click(); } },
    { label: ru ? "Обновить всё" : "Refresh all", group: "Act", kw: "refresh reload обновить", run: () => refreshAll() },
    { label: ru ? "Переключить язык (RU / EN)" : "Switch language (EN / RU)", group: "Act", kw: "lang ru en язык", run: async () => { applyLanguage(state.lang === "ru" ? "en" : "ru"); await refreshAll(); } },
    { label: ru ? "Очистить лог истории" : "Clear activity log", group: "Act", kw: "clear log history очистить", run: () => { const b = document.getElementById("btn-clear-history"); if (b) b.click(); } },
  ];
}

function renderCmdk() {
  const q = cmdkInput.value.trim().toLowerCase();
  cmdkFiltered = getCmdkItems().filter((it) => !q || it.label.toLowerCase().includes(q) || it.kw.includes(q));
  if (cmdkIdx >= cmdkFiltered.length) cmdkIdx = 0;
  cmdkList.innerHTML = "";
  cmdkFiltered.forEach((it, idx) => {
    const btn = document.createElement("button");
    btn.className = `cmdk-item${idx === cmdkIdx ? " active" : ""}`;
    btn.innerHTML = `<span>${esc(it.label)}</span><span class="badge badge-blue">${esc(it.group)}</span>`;
    btn.addEventListener("mouseenter", () => {
      cmdkIdx = idx;
      cmdkList.querySelectorAll(".cmdk-item").forEach((el, i) => el.classList.toggle("active", i === idx));
    });
    btn.addEventListener("click", () => { closeCmdk(); it.run(); });
    cmdkList.appendChild(btn);
  });
}

function openCmdk() {
  if (!cmdkModal) return;
  cmdkModal.classList.remove("hidden");
  cmdkInput.value = "";
  cmdkIdx = 0;
  renderCmdk();
  setTimeout(() => cmdkInput.focus(), 10);
}

function closeCmdk() {
  if (!cmdkModal) return;
  cmdkModal.classList.add("hidden");
}

if (cmdkModal) {
  document.getElementById("btn-open-cmdk").addEventListener("click", openCmdk);
  cmdkModal.addEventListener("click", (e) => { if (e.target === cmdkModal) closeCmdk(); });
  cmdkInput.addEventListener("input", () => { cmdkIdx = 0; renderCmdk(); });
  cmdkInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (cmdkFiltered.length) { cmdkIdx = (cmdkIdx + 1) % cmdkFiltered.length; renderCmdk(); }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (cmdkFiltered.length) { cmdkIdx = (cmdkIdx - 1 + cmdkFiltered.length) % cmdkFiltered.length; renderCmdk(); }
    } else if (e.key === "Enter" && cmdkFiltered[cmdkIdx]) {
      e.preventDefault();
      const chosen = cmdkFiltered[cmdkIdx];
      closeCmdk();
      chosen.run();
    } else if (e.key === "Escape") {
      closeCmdk();
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
      e.preventDefault();
      if (cmdkModal.classList.contains("hidden")) openCmdk();
      else closeCmdk();
    } else if (e.key === "Escape" && !cmdkModal.classList.contains("hidden")) {
      closeCmdk();
    }
  });
}

applyLanguage(state.lang);
refreshAll();
