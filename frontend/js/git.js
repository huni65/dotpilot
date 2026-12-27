import { state } from "./state.js";
import { t } from "./i18n.js";
import { api, esc, toast } from "./ui.js";

export async function loadGitStatus() {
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

async function runSecretsCheck(files) {
  const res = await api("/api/git/check-secrets", { method: "POST", body: JSON.stringify({ files }) });
  return res.warnings || [];
}

async function executePush(onRefresh) {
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
    await onRefresh();
  } catch (e) {
    consoleEl.style.color = "var(--red)";
    consoleEl.textContent = e.message;
    toast(t("pushErrToast"), "err");
  } finally {
    btn.disabled = false;
  }
}

export function bindGit({ onRefresh }) {
  document.getElementById("git-filter").addEventListener("input", renderGitFiles);
  document.getElementById("btn-select-all").addEventListener("click", () => { state.gitFiles.forEach((f) => state.selectedPaths.add(f.path)); renderGitFiles(); });
  document.getElementById("btn-select-none").addEventListener("click", () => { state.selectedPaths.clear(); renderGitFiles(); });
  document.getElementById("btn-select-configs").addEventListener("click", () => {
    state.selectedPaths.clear();
    const imgExt = /\.(jpg|jpeg|png|webp|gif)$/i;
    state.gitFiles.forEach((f) => { if (!imgExt.test(f.path)) state.selectedPaths.add(f.path); });
    renderGitFiles();
  });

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
    await executePush(onRefresh);
  });

  document.getElementById("btn-cancel-secrets").addEventListener("click", () => document.getElementById("modal-secrets").classList.add("hidden"));
  document.getElementById("btn-force-push").addEventListener("click", async () => {
    document.getElementById("modal-secrets").classList.add("hidden");
    await executePush(onRefresh);
  });
}
