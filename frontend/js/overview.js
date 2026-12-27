import { state } from "./state.js";
import { t, applyGuideState } from "./i18n.js";
import { api, esc, toast, switchTab } from "./ui.js";

export function renderConvDeps(c) {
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

export function syncPullButton() {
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

export async function loadRemoteStatus() {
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

export async function loadOverview() {
  const d = await api("/api/overview");
  const schemeText = (d.kde_scheme === "Unknown" || d.kde_scheme === "Не определена")
    ? (state.lang === "en" ? "Unknown" : "Не определена")
    : d.kde_scheme;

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
    const badge = s.state === "linked"
      ? `<span class="badge badge-green">${esc(t("stowLinked"))}</span>`
      : s.state === "plain"
      ? `<span class="badge badge-yellow">${esc(t("stowPlain"))}</span>`
      : `<span class="badge badge-red">${esc(t("stowMissing"))}</span>`;
    return `<div class="mini-card"><div><div class="mini-title">${esc(s.module)}</div><div class="mini-path mono">${esc(s.path)}</div></div>${badge}</div>`;
  }).join("");

  const toolItems = [
    ["helium-update", "~/.local/bin/helium-update", d.tools.helium_update],
    ["zapret-update", "~/.local/bin/zapret-update", d.tools.zapret_update],
    ["hpwnr", "~/.local/bin/hpwnr", d.tools.hpwnr],
    ["Arch Logo SVG", "arch-zero-246.svg", d.tools.arch_icon],
  ];
  let html = toolItems.map(([name, sub, ok]) =>
    `<div class="mini-card"><div><div class="mini-title">${esc(name)}</div><div class="mini-path mono">${esc(sub)}</div></div><span class="badge ${ok ? "badge-green" : "badge-yellow"}">${esc(ok ? t("toolReady") : t("toolMissing"))}</span></div>`
  ).join("");

  if (d.services) {
    html += [
      ["zapret2", "zapret2.service", d.services.zapret2 ? t("svcActive") : t("svcOff"), d.services.zapret2 ? "badge-green" : "badge-yellow"],
      ["DoT DNS", "systemd-resolved", d.services.dot, d.services.dot === "yes" ? "badge-green" : d.services.dot === "off" ? "badge-red" : "badge-yellow"],
    ].map(([name, sub, lbl, cls]) =>
      `<div class="mini-card"><div><div class="mini-title">${esc(name)}</div><div class="mini-path mono">${esc(sub)}</div></div><span class="badge ${cls}">${esc(lbl)}</span></div>`
    ).join("");
  }
  document.getElementById("tools-grid").innerHTML = html;
  renderConvDeps(d.converters);
}

export function bindOverview({ onRefresh, onHistory }) {
  document.getElementById("btn-toggle-guide").addEventListener("click", () => {
    state.guideOpen = !state.guideOpen;
    localStorage.setItem("dotpilot_guide", state.guideOpen ? "1" : "0");
    applyGuideState();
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
      onHistory();
    } catch (e) {
      box.style.color = "var(--red)";
      box.textContent = e.message;
    }
  });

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
      await Promise.all([loadOverview(), onHistory()]);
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
      await onRefresh();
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

  document.getElementById("btn-edit-repo").addEventListener("click", () => document.getElementById("modal-repo").classList.remove("hidden"));
  document.getElementById("btn-cancel-repo").addEventListener("click", () => document.getElementById("modal-repo").classList.add("hidden"));
  document.getElementById("btn-save-repo").addEventListener("click", async () => {
    try {
      await api("/api/settings/repo", { method: "POST", body: JSON.stringify({ repo_path: document.getElementById("input-repo-path").value }) });
      document.getElementById("modal-repo").classList.add("hidden");
      toast(t("repoUpdated"), "ok");
      await onRefresh();
    } catch (e) {
      toast(e.message, "err");
    }
  });
}
