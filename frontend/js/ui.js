import { state, TAB_TITLE_KEYS } from "./state.js";
import { t } from "./i18n.js";

export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function fmtBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function toast(msg, type = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.getElementById("toast-container").appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

export function getCsrfToken() {
  const m = document.cookie.match(/(?:^|; )dotpilot_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

export function apiFetch(url, opts = {}) {
  const headers = new Headers(opts.headers || {});
  const method = (opts.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    headers.set("X-Dotpilot-Token", getCsrfToken());
  }
  return fetch(url, { ...opts, headers });
}

export async function api(url, opts = {}) {
  const headers = new Headers(opts.headers || {});
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const res = await apiFetch(url, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

export function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".tab-view").forEach((v) => v.classList.toggle("active", v.id === `tab-${tab}`));
  document.getElementById("page-title").textContent = t(TAB_TITLE_KEYS[tab]);
}

export function parseFilename(cd, fallback) {
  if (!cd) return fallback;
  const mUtf = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (mUtf) {
    try { return decodeURIComponent(mUtf[1]); } catch (_) {}
  }
  const mAscii = cd.match(/filename="([^"]+)"/i);
  return mAscii ? mAscii[1] : fallback;
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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

export async function extractDroppedItems(dt) {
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

export function reportDropResult(result, added, skipped, skippedNames = []) {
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

export function bindDropzone(zone, input, onFiles) {
  zone.addEventListener("click", () => input.click());
  zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("dragover"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    e.stopPropagation();
    zone.classList.remove("dragover");
    if (e.dataTransfer.files && e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
  });
  input.addEventListener("change", () => {
    if (input.files && input.files.length) onFiles(Array.from(input.files));
    input.value = "";
  });
}

window.addEventListener("dragover", (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) e.preventDefault();
});
window.addEventListener("drop", (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) e.preventDefault();
});
