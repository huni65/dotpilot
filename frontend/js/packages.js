import { state } from "./state.js";
import { t } from "./i18n.js";
import { api, esc, toast } from "./ui.js";

let refreshCb = async () => {};

export async function loadPackages() {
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

async function addPackage(pkg, target) {
  try {
    const res = await api("/api/packages/add", { method: "POST", body: JSON.stringify({ package: pkg, target }) });
    toast(`${t("addedTo")} ${res.file}`, "ok");
    await refreshCb();
  } catch (e) { toast(e.message, "err"); }
}

async function removePackage(pkg, target) {
  try {
    const res = await api("/api/packages/remove", { method: "POST", body: JSON.stringify({ package: pkg, target }) });
    toast(`${t("removedFrom")} ${res.file}`, "ok");
    await refreshCb();
  } catch (e) { toast(e.message, "err"); }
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
      x.textContent = "×";
      x.addEventListener("click", () => removePackage(it.package, it.target));
      chip.appendChild(x);
      niEl.appendChild(chip);
    });
  }
}

export function bindPackages({ onRefresh }) {
  refreshCb = onRefresh;
  document.getElementById("pkg-filter").addEventListener("input", renderPackages);
}
