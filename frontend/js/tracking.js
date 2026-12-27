import { t } from "./i18n.js";
import { api, esc, toast } from "./ui.js";
import { openTracked } from "./files.js";

export async function loadHistory() {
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

export async function loadTracked() {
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
        <div class="tracked-acts">
          <button class="btn btn-outline btn-xs btn-tr-reveal">${esc(t("btnShowShort"))}</button>
          <button class="btn btn-ghost btn-xs btn-tr-edit">${esc(t("btnEditShort"))}</button>
          <button class="btn btn-danger btn-xs btn-tr-del">${esc(t("btnDelete"))}</button>
        </div>
      </div>
      <div class="tracked-paths mono">
        <div>${esc(t("lblSystem"))} ${esc(item.local_path)}</div>
        <div>${esc(t("lblRepo"))} ${esc(item.repo_path)}</div>
      </div>
      ${item.note ? `<div class="muted small" style="margin-top:6px;">${esc(item.note)}</div>` : ""}
    `;
    card.querySelector(".btn-tr-reveal").addEventListener("click", () => openTracked(item.id, "reveal", loadHistory));
    card.querySelector(".btn-tr-edit").addEventListener("click", () => openTracked(item.id, "editor", loadHistory));
    card.querySelector(".btn-tr-del").addEventListener("click", async () => {
      await api(`/api/tracked/${item.id}`, { method: "DELETE" });
      toast(t("deletedFromDb"), "ok");
      loadTracked();
      loadHistory();
    });
    el.appendChild(card);
  });
}

export function bindTracking() {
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
    } catch (err) { toast(err.message, "err"); }
  });

  const clearBtn = document.getElementById("btn-clear-history");
  if (clearBtn) {
    clearBtn.addEventListener("click", async () => {
      try {
        await api("/api/history", { method: "DELETE" });
        toast(t("logCleared"), "ok");
        loadHistory();
      } catch (e) { toast(e.message, "err"); }
    });
  }
}
