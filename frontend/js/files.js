import { state } from "./state.js";
import { t } from "./i18n.js";
import { api, esc, fmtBytes, toast } from "./ui.js";

export async function openRepoPath(path, mode, onHistory) {
  try {
    const res = await api("/api/files/open", { method: "POST", body: JSON.stringify({ path, mode }) });
    toast(`${mode} (${res.method})`, "ok");
    if (onHistory) onHistory();
  } catch (e) {
    toast(e.message, "err");
  }
}

export async function openTracked(id, mode, onHistory) {
  try {
    const res = await api(`/api/files/open-tracked/${id}`, { method: "POST", body: JSON.stringify({ mode }) });
    toast(`${mode} (${res.method})`, "ok");
    if (onHistory) onHistory();
  } catch (e) {
    toast(e.message, "err");
  }
}

export async function loadFilesList(relPath = "") {
  const listEl = document.getElementById("files-list");
  if (!listEl) return;
  try {
    const d = await api(`/api/files/list?path=${encodeURIComponent(relPath)}`);
    state.filesCurPath = d.path;
    state.filesParent = d.parent;
    document.getElementById("files-cur-path").textContent = d.path ? `dotfiles/${d.path}` : "dotfiles/";
    document.getElementById("btn-files-up").disabled = d.parent === null;
    listEl.innerHTML = "";
    d.entries.forEach((en) => {
      const row = document.createElement("div");
      row.className = `file-row${state.activeFilePath === en.path ? " selected" : ""}`;
      const bdg = document.createElement("span");
      bdg.className = `badge ${en.is_dir ? "badge-blue" : en.is_image ? "badge-cyan" : "badge-indigo"}`;
      bdg.textContent = en.is_dir ? "DIR" : en.is_image ? "IMG" : "FILE";
      const nm = document.createElement("span");
      nm.className = "file-path mono";
      nm.textContent = en.name;
      const sz = document.createElement("span");
      sz.className = "muted small mono";
      sz.textContent = en.is_dir ? "" : fmtBytes(en.size);
      row.append(bdg, nm, sz);
      row.addEventListener("click", () => {
        if (en.is_dir) loadFilesList(en.path);
        else viewRepoFile(en.path);
      });
      listEl.appendChild(row);
    });
  } catch (e) {
    listEl.innerHTML = `<div class="empty-state red">${esc(e.message)}</div>`;
  }
}

async function viewRepoFile(relPath) {
  state.activeFilePath = relPath;
  document.getElementById("file-view-name").textContent = relPath;
  document.getElementById("btn-file-reveal").disabled = false;
  document.getElementById("btn-file-edit").disabled = false;
  const view = document.getElementById("file-view-content");
  view.innerHTML = `<div class="empty-state">${esc(t("diffLoading"))}</div>`;
  try {
    const d = await api(`/api/files/read?path=${encodeURIComponent(relPath)}`);
    const imgHtml = d.is_image
      ? `<div class="diff-img-box"><img src="/api/git/raw?path=${encodeURIComponent(relPath)}&t=${Date.now()}" alt="${esc(relPath)}"></div>`
      : "";
    view.innerHTML = d.binary
      ? (imgHtml || `<div class="empty-state muted">Binary / large file (${fmtBytes(d.size)})</div>`)
      : imgHtml + `<pre class="file-content-pre mono">${esc(d.content)}</pre>`;
    loadFilesList(state.filesCurPath);
  } catch (e) {
    view.innerHTML = `<div class="empty-state red">${esc(e.message)}</div>`;
  }
}

export function bindFiles({ onHistory }) {
  const upBtn = document.getElementById("btn-files-up");
  if (!upBtn) return;
  upBtn.addEventListener("click", () => {
    if (state.filesParent !== null) loadFilesList(state.filesParent);
  });
  document.getElementById("btn-files-open-dir").addEventListener("click", () => openRepoPath(state.filesCurPath, "reveal", onHistory));
  document.getElementById("btn-files-term").addEventListener("click", () => openRepoPath(state.filesCurPath, "terminal", onHistory));
  document.getElementById("btn-file-reveal").addEventListener("click", () => { if (state.activeFilePath) openRepoPath(state.activeFilePath, "reveal", onHistory); });
  document.getElementById("btn-file-edit").addEventListener("click", () => { if (state.activeFilePath) openRepoPath(state.activeFilePath, "editor", onHistory); });
  document.getElementById("btn-open-repo-fm").addEventListener("click", () => openRepoPath("", "reveal", onHistory));
}
