import { state } from "./state.js";
import { esc, switchTab } from "./ui.js";
import { openRepoPath } from "./files.js";

function openSubtab(sub) {
  switchTab("convert");
  const btn = document.querySelector(`.subtab-btn[data-subtab="${sub}"]`);
  if (btn) btn.click();
}

export function bindCmdk({ onRefresh, onSwitchLang, onHistory }) {
  const modal = document.getElementById("modal-cmdk");
  const input = document.getElementById("cmdk-input");
  const list = document.getElementById("cmdk-list");
  if (!modal || !input || !list) return;

  let idx = 0;
  let filtered = [];

  const getItems = () => {
    const ru = state.lang === "ru";
    return [
      { label: ru ? "Главная (Overview)" : "Home (Overview)", group: "Tab", kw: "home overview главная", run: () => switchTab("overview") },
      { label: ru ? "Сохранить в Git" : "Save to Git", group: "Tab", kw: "git commit push diff сохранить", run: () => switchTab("git") },
      { label: ru ? "Файлы dotfiles" : "Files (Dotfiles Explorer)", group: "Tab", kw: "files explorer folder dolphin файлы проводник", run: () => switchTab("files") },
      { label: ru ? "Программы (Packages)" : "Packages", group: "Tab", kw: "packages pacman flatpak программы", run: () => switchTab("packages") },
      { label: ru ? "Памятка & Лог" : "Notes & Log", group: "Tab", kw: "notes log history памятка лог", run: () => switchTab("tracked") },
      { label: ru ? "Конвертер: Чат ИИ → текст" : "Converter: AI Chat → Text", group: "Conv", kw: "chat ai clean чат", run: () => openSubtab("chat") },
      { label: ru ? "Конвертер: Markdown → ГОСТ" : "Converter: Markdown → GOST", group: "Conv", kw: "md markdown gost гост", run: () => openSubtab("md") },
      { label: ru ? "Конвертер: DOCX → PDF" : "Converter: DOCX → PDF", group: "Conv", kw: "docx word office pdf", run: () => openSubtab("office") },
      { label: ru ? "Конвертер: PDF & Метаданные" : "Converter: PDF & Metadata", group: "Conv", kw: "pdf merge compress extract exif meta метаданные", run: () => openSubtab("pdf") },
      { label: ru ? "Конвертер: Обои → Zero 246" : "Converter: Wallpaper → Zero 246", group: "Conv", kw: "wallpaper oboi обои zero 246", run: () => openSubtab("wallpaper") },
      { label: ru ? "Открыть папку dotfiles" : "Show dotfiles in file manager", group: "Act", kw: "open dolphin folder reveal открыть папка", run: () => openRepoPath("", "reveal", onHistory) },
      { label: ru ? "Открыть терминал в dotfiles" : "Open terminal in dotfiles", group: "Act", kw: "terminal kitty shell терминал", run: () => openRepoPath("", "terminal", onHistory) },
      { label: ru ? "↓ Подтянуть dotfiles (git pull)" : "↓ Pull dotfiles (git pull)", group: "Act", kw: "pull sync update подтянуть", run: () => { switchTab("overview"); document.getElementById("btn-pull-dotfiles").click(); } },
      { label: ru ? "Применить тему Zero 246" : "Apply Zero 246 theme", group: "Act", kw: "theme zero 246 apply тема", run: () => { switchTab("overview"); document.getElementById("btn-apply-theme").click(); } },
      { label: ru ? "Проверить скрипты (bash -n)" : "Check scripts (bash -n)", group: "Act", kw: "check syntax bash scripts проверка", run: () => { switchTab("overview"); document.getElementById("btn-check-syntax").click(); } },
      { label: ru ? "Обновить всё" : "Refresh all", group: "Act", kw: "refresh reload обновить", run: () => onRefresh() },
      { label: ru ? "Переключить язык (RU / EN)" : "Switch language (EN / RU)", group: "Act", kw: "lang ru en язык", run: () => onSwitchLang(state.lang === "ru" ? "en" : "ru") },
      { label: ru ? "Очистить лог истории" : "Clear activity log", group: "Act", kw: "clear log history очистить", run: () => document.getElementById("btn-clear-history")?.click() },
    ];
  };

  const render = () => {
    const q = input.value.trim().toLowerCase();
    filtered = getItems().filter((it) => !q || it.label.toLowerCase().includes(q) || it.kw.includes(q));
    if (idx >= filtered.length) idx = 0;
    list.innerHTML = "";
    filtered.forEach((it, i) => {
      const btn = document.createElement("button");
      btn.className = `cmdk-item${i === idx ? " active" : ""}`;
      btn.innerHTML = `<span>${esc(it.label)}</span><span class="badge badge-blue">${esc(it.group)}</span>`;
      btn.addEventListener("mouseenter", () => {
        idx = i;
        list.querySelectorAll(".cmdk-item").forEach((el, j) => el.classList.toggle("active", j === i));
      });
      btn.addEventListener("click", () => { close(); it.run(); });
      list.appendChild(btn);
    });
  };

  const open = () => { modal.classList.remove("hidden"); input.value = ""; idx = 0; render(); setTimeout(() => input.focus(), 10); };
  const close = () => modal.classList.add("hidden");

  document.getElementById("btn-open-cmdk").addEventListener("click", open);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  input.addEventListener("input", () => { idx = 0; render(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && filtered.length) { e.preventDefault(); idx = (idx + 1) % filtered.length; render(); }
    else if (e.key === "ArrowUp" && filtered.length) { e.preventDefault(); idx = (idx - 1 + filtered.length) % filtered.length; render(); }
    else if (e.key === "Enter" && filtered[idx]) { e.preventDefault(); const chosen = filtered[idx]; close(); chosen.run(); }
    else if (e.key === "Escape") close();
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
      e.preventDefault();
      if (modal.classList.contains("hidden")) open();
      else close();
    } else if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      close();
    }
  });
}
