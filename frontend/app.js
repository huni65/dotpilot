const state = {
  lang: localStorage.getItem("dotpilot_lang") || "ru",
  activeTab: "overview",
  gitFiles: [],
  selectedPaths: new Set(),
  activeDiffPath: null,
  packagesData: null,
  syntaxTested: false,
  syntaxOk: false,
  syntaxText: "",
};

const DICT = {
  ru: {
    brandSub: "Arch Total Black",
    navOverview: "Обзор & Stow",
    navGit: "Git & Push",
    navPackages: "Пакеты Arch",
    navTracked: "Конфиги & БД",
    lblBranch: "Ветка:",
    lblScheme: "Схема:",
    btnEditRepo: "Путь репы",
    btnApiDocs: "API Docs ↗",
    refreshAll: "↻ Обновить всё",
    titleOverview: "Обзор системы и репозитория",
    titleGit: "Git Diff & Push на GitHub",
    titlePackages: "Синхронизация пакетов Arch и Flatpak",
    titleTracked: "Отслеживаемые конфиги и история (SQLite)",
    statBranch: "Ветка Git / Remote",
    statChanges: "Незапушенных файлов",
    statTheme: "Тема Plasma / Kitty",
    statPackages: "Установлено в Arch",
    stowTitle: "Симлинки GNU Stow",
    stowSub: "Связь с домашней папкой ~",
    toolsTitle: "Утилиты и проверка скриптов",
    btnCheckSyntax: "Проверить bash -n",
    syntaxHint: "Нажми «Проверить bash -n», чтобы проверить install.sh и скрипты в extras/ на ошибки синтаксиса.",
    gitChangedFiles: "Изменённые файлы",
    gitFilterPh: "Фильтр по пути (напр. kitty, install)...",
    btnAll: "Все",
    btnNoImages: "Без картинок",
    btnReset: "Сброс",
    commitMsgPh: "Сообщение коммита (напр. Update kitty & install.sh)",
    btnScanSecrets: "🛡 Скан секретов",
    btnPush: "▲ Commit & Push",
    diffPickPrompt: "Выбери файл слева для просмотра Diff",
    diffEmptyPrompt: "Кликни по любому файлу в списке, чтобы увидеть добавленные и удалённые строки.",
    pkgSearchPh: "Поиск пакета...",
    pkgNewTitle: "Новые пакеты на ПК (не в dotfiles)",
    pkgNewDesc: "Программы, установленные через pacman явно, но ещё не записанные в",
    pkgFlatpakTitle: "Flatpak (не в dotfiles) & AUR",
    pkgFlatpakDesc: "Отслеживание Flatpak-приложений и сторонних/собранных пакетов",
    pkgFlatpakMissingLbl: "Flatpak вне списка:",
    pkgAurLbl: "AUR / Собранные вручную",
    pkgNotInstLbl: "Есть в репе, но не установлены тут:",
    trackedTitle: "Отслеживаемые конфиги (SQLite CRUD)",
    trNamePh: "Название (напр. SDDM)",
    trLocalPh: "Путь в системе (напр. ~/.zshrc)",
    trRepoPh: "Путь в репе (напр. common/zsh/.zshrc)",
    trNotePh: "Заметка (для чего этот конфиг)",
    btnAddDb: "+ Добавить в базу SQLite",
    historyTitle: "Журнал операций (SQLite Audit Log)",
    modalRepoTitle: "Путь к репозиторию Dotfiles",
    modalRepoDesc: "Укажи локальную папку, где лежит твой .git репозиторий:",
    btnCancel: "Отмена",
    btnSave: "Сохранить",
    modalSecTitle: "⚠ Найдены возможные секреты перед Push!",
    modalSecDesc: "Не отправляй токены, пароли и приватные ключи в публичный репозиторий:",
    btnCancelPush: "Отменить Push",
    btnForcePush: "Всё равно отправить",
    kittyTotalBlack: "Kitty: Total Black (theme.conf)",
    kittyBreeze: "Kitty: Базовый Breeze Dark",
    stowLinked: "Symlink OK",
    stowPlain: "Обычный файл",
    stowMissing: "Нет",
    toolReady: "Готово",
    toolMissing: "Нет",
    checkingSyntax: "Проверяю bash -n ...",
    syntaxOkMsg: "Все скрипты прошли проверку bash -n без ошибок!",
    syntaxOkToast: "Скрипты без ошибок!",
    syntaxErrToast: "Найдены ошибки синтаксиса",
    gitClean: "Рабочее дерево чистое — изменений нет!",
    gitNothingFound: "Ничего не найдено",
    diffLoading: "Загружаю diff...",
    diffNoText: "Нет текстовых различий",
    pickFilesFirst: "Сначала выбери файлы галочками",
    pickFileOne: "Выбери хотя бы один файл",
    enterCommitMsg: "Напиши сообщение коммита",
    noSecretsToast: "Утечек и секретов не найдено!",
    pushingLog: "Выполняю git add, commit & push...",
    pushOkLog: "Успешно отправлено на GitHub!",
    pushOkToast: "Успешно запушено на GitHub!",
    pushErrToast: "Ошибка при Push",
    pkgAllSynced: "Все явные пакеты синхронизированы!",
    fpAllSynced: "Все Flatpak-приложения уже в списке!",
    none: "Нет",
    allInstalled: "Всё установлено",
    addedTo: "Добавлено в",
    statTotalPacman: "Всего pacman:",
    statExplicit: "Явных:",
    statAur: "AUR/Локальных:",
    statInRepo: "В репе:",
    pkgExplicitSub: "явн.",
    pkgSystemSub: "pacman + flatpak",
    badgeSymlink: "Symlink",
    badgeLocalOk: "Файл на месте",
    badgeLocalMissing: "Нет локально",
    btnDelete: "Удалить",
    lblSystem: "Система:",
    lblRepo: "Репа:",
    deletedFromDb: "Удалено из БД",
    savedToDb: "Конфиг сохранён в SQLite!",
    repoUpdated: "Путь к репозиторию обновлён",
    refreshed: "Данные обновлены",
    noCommits: "Нет коммитов",
  },
  en: {
    brandSub: "Arch Total Black",
    navOverview: "Overview & Stow",
    navGit: "Git & Push",
    navPackages: "Arch Packages",
    navTracked: "Configs & DB",
    lblBranch: "Branch:",
    lblScheme: "Scheme:",
    btnEditRepo: "Repo path",
    btnApiDocs: "API Docs ↗",
    refreshAll: "↻ Refresh all",
    titleOverview: "System & Repository Overview",
    titleGit: "Git Diff & Push to GitHub",
    titlePackages: "Arch & Flatpak Package Sync",
    titleTracked: "Tracked Configs & Audit Log (SQLite)",
    statBranch: "Git Branch / Remote",
    statChanges: "Uncommitted Changes",
    statTheme: "Plasma / Kitty Theme",
    statPackages: "Installed on Arch",
    stowTitle: "GNU Stow Symlinks",
    stowSub: "Symlinks in home directory ~",
    toolsTitle: "Tools & Script Validation",
    btnCheckSyntax: "Check bash -n",
    syntaxHint: "Click «Check bash -n» to validate install.sh and extras/ scripts for syntax errors.",
    gitChangedFiles: "Changed Files",
    gitFilterPh: "Filter by path (e.g. kitty, install)...",
    btnAll: "All",
    btnNoImages: "No images",
    btnReset: "Clear",
    commitMsgPh: "Commit message (e.g. Update kitty & install.sh)",
    btnScanSecrets: "🛡 Scan secrets",
    btnPush: "▲ Commit & Push",
    diffPickPrompt: "Select a file on the left to view Diff",
    diffEmptyPrompt: "Click any file in the list to inspect added and removed lines.",
    pkgSearchPh: "Search package...",
    pkgNewTitle: "New on PC (not in dotfiles)",
    pkgNewDesc: "Packages installed explicitly via pacman, not yet listed in",
    pkgFlatpakTitle: "Flatpak (not in dotfiles) & AUR",
    pkgFlatpakDesc: "Tracking Flatpak apps and foreign/custom packages",
    pkgFlatpakMissingLbl: "Flatpak not in list:",
    pkgAurLbl: "AUR / Custom built",
    pkgNotInstLbl: "In dotfiles, not installed here:",
    trackedTitle: "Tracked Configs (SQLite CRUD)",
    trNamePh: "Name (e.g. SDDM)",
    trLocalPh: "System path (e.g. ~/.zshrc)",
    trRepoPh: "Repo path (e.g. common/zsh/.zshrc)",
    trNotePh: "Note (what this config does)",
    btnAddDb: "+ Add to SQLite DB",
    historyTitle: "Activity Log (SQLite Audit Log)",
    modalRepoTitle: "Dotfiles Repository Path",
    modalRepoDesc: "Enter the local directory containing your .git repository:",
    btnCancel: "Cancel",
    btnSave: "Save",
    modalSecTitle: "⚠ Potential Secrets Detected Before Push!",
    modalSecDesc: "Do not push tokens, passwords, or private keys to a public repository:",
    btnCancelPush: "Cancel Push",
    btnForcePush: "Push Anyway",
    kittyTotalBlack: "Kitty: Total Black (theme.conf)",
    kittyBreeze: "Kitty: Base Breeze Dark",
    stowLinked: "Symlink OK",
    stowPlain: "Plain file",
    stowMissing: "Missing",
    toolReady: "Ready",
    toolMissing: "Missing",
    checkingSyntax: "Checking bash -n ...",
    syntaxOkMsg: "All scripts passed bash -n with zero syntax errors!",
    syntaxOkToast: "Scripts look clean!",
    syntaxErrToast: "Syntax errors found",
    gitClean: "Working tree is clean — no changes!",
    gitNothingFound: "Nothing found",
    diffLoading: "Loading diff...",
    diffNoText: "No text differences",
    pickFilesFirst: "Select at least one file first",
    pickFileOne: "Select at least one file",
    enterCommitMsg: "Enter a commit message",
    noSecretsToast: "No secrets or leaks detected!",
    pushingLog: "Running git add, commit & push...",
    pushOkLog: "Successfully pushed to GitHub!",
    pushOkToast: "Pushed to GitHub!",
    pushErrToast: "Push failed",
    pkgAllSynced: "All explicit packages are synced!",
    fpAllSynced: "All Flatpak apps are already tracked!",
    none: "None",
    allInstalled: "All installed",
    addedTo: "Added to",
    statTotalPacman: "Total pacman:",
    statExplicit: "Explicit:",
    statAur: "AUR/Foreign:",
    statInRepo: "In repo:",
    pkgExplicitSub: "explicit",
    pkgSystemSub: "pacman + flatpak",
    badgeSymlink: "Symlink",
    badgeLocalOk: "File exists",
    badgeLocalMissing: "Missing locally",
    btnDelete: "Delete",
    lblSystem: "System:",
    lblRepo: "Repo:",
    deletedFromDb: "Deleted from DB",
    savedToDb: "Config saved to SQLite!",
    repoUpdated: "Repository path updated",
    refreshed: "Data refreshed",
    noCommits: "No commits",
  },
};

const TAB_TITLE_KEYS = {
  overview: "titleOverview",
  git: "titleGit",
  packages: "titlePackages",
  tracked: "titleTracked",
};

function t(key) {
  return (DICT[state.lang] && DICT[state.lang][key]) || DICT.ru[key] || key;
}

function applyLanguage(lang) {
  state.lang = lang === "en" ? "en" : "ru";
  localStorage.setItem("dotpilot_lang", state.lang);
  document.documentElement.lang = state.lang;

  document.querySelectorAll(".lang-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.lang === state.lang);
  });

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const k = el.dataset.i18n;
    if (k === "syntaxHint" && state.syntaxTested) return;
    el.textContent = t(k);
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });

  document.getElementById("page-title").textContent = t(TAB_TITLE_KEYS[state.activeTab]);

  if (!state.activeDiffPath) {
    document.getElementById("diff-filename").textContent = t("diffPickPrompt");
  }
  if (state.syntaxTested && state.syntaxOk) {
    document.getElementById("syntax-result").textContent = t("syntaxOkMsg");
  }
}

document.querySelectorAll(".lang-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    applyLanguage(btn.dataset.lang);
    await refreshAll();
  });
});

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
  if (!res.ok) {
    throw new Error(data.detail || `HTTP ${res.status}`);
  }
  return data;
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    state.activeTab = tab;
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-view").forEach((v) => v.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${tab}`).classList.add("active");
    document.getElementById("page-title").textContent = t(TAB_TITLE_KEYS[tab]);
  });
});

async function loadOverview() {
  const d = await api("/api/overview");
  const schemeText = d.kde_scheme === "Не определена" && state.lang === "en" ? "Unknown" : d.kde_scheme;

  document.getElementById("sb-branch").textContent = d.branch;
  document.getElementById("sb-changes-badge").textContent = d.changes_count;
  document.getElementById("sb-repo-path").textContent = d.repo_path;
  document.getElementById("sb-theme-badge").textContent = schemeText;
  document.getElementById("input-repo-path").value = d.repo_path;

  document.getElementById("ov-branch").textContent = d.branch;
  document.getElementById("ov-remote").textContent = d.remote;
  document.getElementById("ov-changes").textContent = d.changes_count;
  document.getElementById("ov-changes").className = `stat-value mono ${d.changes_count > 0 ? "accent" : ""}`;
  document.getElementById("ov-last-commit").textContent = d.last_commit || t("noCommits");
  document.getElementById("ov-theme").textContent = schemeText;
  document.getElementById("ov-kitty-state").textContent = d.kitty_total_black ? t("kittyTotalBlack") : t("kittyBreeze");

  const stowHtml = d.stow.map((s) => {
    const badge =
      s.state === "linked"
        ? `<span class="badge badge-green">${esc(t("stowLinked"))}</span>`
        : s.state === "plain"
        ? `<span class="badge badge-yellow">${esc(t("stowPlain"))}</span>`
        : `<span class="badge badge-red">${esc(t("stowMissing"))}</span>`;
    return `
      <div class="mini-card">
        <div>
          <div class="mini-title">${esc(s.module)}</div>
          <div class="mini-path mono">${esc(s.path)}</div>
        </div>
        ${badge}
      </div>`;
  }).join("");
  document.getElementById("stow-grid").innerHTML = stowHtml;

  const toolItems = [
    ["helium-update", "~/.local/bin/helium-update", d.tools.helium_update],
    ["zapret-update", "~/.local/bin/zapret-update", d.tools.zapret_update],
    ["hpwnr", "/usr/bin/hpwnr", d.tools.hpwnr],
    ["Arch Total Black SVG", "arch-total-black.svg", d.tools.arch_icon],
  ];
  document.getElementById("tools-grid").innerHTML = toolItems
    .map(([name, sub, ok]) => `
      <div class="mini-card">
        <div>
          <div class="mini-title">${esc(name)}</div>
          <div class="mini-path mono">${esc(sub)}</div>
        </div>
        <span class="badge ${ok ? "badge-green" : "badge-yellow"}">${esc(ok ? t("toolReady") : t("toolMissing"))}</span>
      </div>`)
    .join("");
}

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

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">${esc(state.gitFiles.length === 0 ? t("gitClean") : t("gitNothingFound"))}</div>`;
    return;
  }

  listEl.innerHTML = "";
  const badgeMap = {
    modified: ["M", "badge-yellow"],
    added: ["A", "badge-green"],
    deleted: ["D", "badge-red"],
    untracked: ["??", "badge-cyan"],
  };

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
  try {
    const d = await api(`/api/git/diff?path=${encodeURIComponent(path)}`);
    if (!d.diff) {
      contentEl.innerHTML = `<div class="empty-state">${esc(t("diffNoText"))}</div>`;
      return;
    }
    const linesHtml = d.diff.split("\n").map((ln) => {
      let cls = "";
      if (ln.startsWith("+++") || ln.startsWith("---") || ln.startsWith("diff ") || ln.startsWith("index ")) cls = "diff-meta";
      else if (ln.startsWith("@@")) cls = "diff-hunk";
      else if (ln.startsWith("+")) cls = "diff-add";
      else if (ln.startsWith("-")) cls = "diff-del";
      return `<div class="diff-line ${cls}">${esc(ln) || " "}</div>`;
    }).join("");
    contentEl.innerHTML = linesHtml;
  } catch (e) {
    contentEl.innerHTML = `<div class="empty-state red">${esc(e.message)}</div>`;
  }
}

document.getElementById("git-filter").addEventListener("input", renderGitFiles);
document.getElementById("btn-select-all").addEventListener("click", () => {
  state.gitFiles.forEach((f) => state.selectedPaths.add(f.path));
  renderGitFiles();
});
document.getElementById("btn-select-none").addEventListener("click", () => {
  state.selectedPaths.clear();
  renderGitFiles();
});
document.getElementById("btn-select-configs").addEventListener("click", () => {
  state.selectedPaths.clear();
  const imgExt = /\.(jpg|jpeg|png|webp|gif)$/i;
  state.gitFiles.forEach((f) => {
    if (!imgExt.test(f.path)) state.selectedPaths.add(f.path);
  });
  renderGitFiles();
});

async function runSecretsCheck(files) {
  const res = await api("/api/git/check-secrets", {
    method: "POST",
    body: JSON.stringify({ files }),
  });
  return res.warnings || [];
}

document.getElementById("btn-check-secrets").addEventListener("click", async () => {
  const files = Array.from(state.selectedPaths);
  if (!files.length) return toast(t("pickFilesFirst"), "err");
  const warnings = await runSecretsCheck(files);
  if (!warnings.length) {
    toast(t("noSecretsToast"), "ok");
  } else {
    document.getElementById("secrets-list").innerHTML = warnings
      .map((w) => `<div>${esc(w.file)}:${w.line} — ${esc(w.type)}</div>`).join("");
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
    const res = await api("/api/git/push", {
      method: "POST",
      body: JSON.stringify({ files, message }),
    });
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
    document.getElementById("secrets-list").innerHTML = warnings
      .map((w) => `<div>${esc(w.file)}:${w.line} — ${esc(w.type)}</div>`).join("");
    document.getElementById("modal-secrets").classList.remove("hidden");
    return;
  }
  await executePush();
});

document.getElementById("btn-cancel-secrets").addEventListener("click", () => {
  document.getElementById("modal-secrets").classList.add("hidden");
});
document.getElementById("btn-force-push").addEventListener("click", async () => {
  document.getElementById("modal-secrets").classList.add("hidden");
  await executePush();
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

  document.getElementById("pkg-not-installed-list").innerHTML = d.not_installed_from_repo
    .filter((p) => p.toLowerCase().includes(q))
    .map((p) => `<span class="chip mono muted">${esc(p)}</span>`).join("") || `<span class="muted small">${esc(t("allInstalled"))}</span>`;
}

document.getElementById("pkg-filter").addEventListener("input", renderPackages);

async function addPackage(pkg, target) {
  try {
    const res = await api("/api/packages/add", {
      method: "POST",
      body: JSON.stringify({ package: pkg, target }),
    });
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
        <div>
          <strong>${esc(item.name)}</strong>
          <span class="badge badge-cyan">${esc(item.category)}</span>
          ${statusBadge}
        </div>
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

document.getElementById("btn-edit-repo").addEventListener("click", () => {
  document.getElementById("modal-repo").classList.remove("hidden");
});
document.getElementById("btn-cancel-repo").addEventListener("click", () => {
  document.getElementById("modal-repo").classList.add("hidden");
});
document.getElementById("btn-save-repo").addEventListener("click", async () => {
  try {
    await api("/api/settings/repo", {
      method: "POST",
      body: JSON.stringify({ repo_path: document.getElementById("input-repo-path").value }),
    });
    document.getElementById("modal-repo").classList.add("hidden");
    toast(t("repoUpdated"), "ok");
    await refreshAll();
  } catch (e) {
    toast(e.message, "err");
  }
});

async function refreshAll() {
  await Promise.all([loadOverview(), loadGitStatus(), loadPackages(), loadTracked(), loadHistory()]);
}

document.getElementById("btn-refresh-all").addEventListener("click", async () => {
  await refreshAll();
  toast(t("refreshed"), "ok");
});

applyLanguage(state.lang);
refreshAll();
