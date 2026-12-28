import { state } from "./state.js";
import { t } from "./i18n.js";
import {
  apiFetch, esc, fmtBytes, toast, parseFilename, triggerBlobDownload,
  bindDropzone, extractDroppedItems, reportDropResult,
} from "./ui.js";

const ALLOWED_MD_EXT = /\.(md|zip|png|jpe?g|webp|svg|gif)$/i;
const ALLOWED_OFFICE_EXT = /\.(docx?|docm|dotx|dotm|f?odt|rtf|pptx?|pptm|odp|xlsx?|xlsm|ods|csv|zip)$/i;
const ALLOWED_PDF_EXT = /\.(pdf|zip|png|jpe?g|webp|bmp)$/i;

const PDF_HINTS = {
  to_docx: "pdfHintDocx",
  merge: "pdfHintMerge",
  compress: "pdfHintCompress",
  extract: "pdfHintExtract",
  strip_meta: "pdfHintMeta",
};

function addItems(arr, extRe, items, renderFn) {
  let added = 0;
  let skipped = 0;
  const skippedNames = [];
  items.forEach(({ file, relPath }) => {
    if (!extRe.test(relPath)) {
      skipped++;
      if (skippedNames.length < 3) skippedNames.push(relPath);
      return;
    }
    if (!arr.some((ex) => ex.relPath === relPath && ex.file.size === file.size)) {
      arr.push({ file, relPath });
      added++;
    }
  });
  renderFn();
  return { added, skipped, skippedNames };
}

function renderChips(wrapId, arr, buildBtnId, clearBtnId) {
  const wrap = document.getElementById(wrapId);
  wrap.innerHTML = "";
  arr.forEach((item, idx) => {
    const chip = document.createElement("span");
    chip.className = "chip mono";
    chip.title = item.relPath;
    chip.textContent = `${item.relPath} (${fmtBytes(item.file.size)}) `;
    const x = document.createElement("button");
    x.className = "chip-x";
    x.textContent = "×";
    x.addEventListener("click", () => {
      arr.splice(idx, 1);
      renderChips(wrapId, arr, buildBtnId, clearBtnId);
    });
    chip.appendChild(x);
    wrap.appendChild(chip);
  });
  const has = arr.length > 0;
  document.getElementById(buildBtnId).disabled = !has;
  document.getElementById(clearBtnId).disabled = !has;
}

function bindMultiDrop(zoneId, fileInputId, dirInputId, pickDirBtnId, arr, extRe, renderFn) {
  const zone = document.getElementById(zoneId);
  const fileInput = document.getElementById(fileInputId);
  if (!zone || !fileInput) return;
  zone.addEventListener("click", () => fileInput.click());
  zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("dragover"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
  zone.addEventListener("drop", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    zone.classList.remove("dragover");
    const result = await extractDroppedItems(e.dataTransfer);
    const res = addItems(arr, extRe, result.items, renderFn);
    reportDropResult(result, res.added, res.skipped, res.skippedNames);
  });
  fileInput.addEventListener("change", () => {
    const items = Array.from(fileInput.files || []).map((f) => ({ file: f, relPath: f.name }));
    const res = addItems(arr, extRe, items, renderFn);
    reportDropResult({ items }, res.added, res.skipped, res.skippedNames);
    fileInput.value = "";
  });
  if (dirInputId && pickDirBtnId) {
    const dirInput = document.getElementById(dirInputId);
    document.getElementById(pickDirBtnId).addEventListener("click", () => dirInput.click());
    dirInput.addEventListener("change", () => {
      const items = Array.from(dirInput.files || []).map((f) => ({ file: f, relPath: f.webkitRelativePath || f.name }));
      const res = addItems(arr, extRe, items, renderFn);
      reportDropResult({ items }, res.added, res.skipped, res.skippedNames);
      dirInput.value = "";
    });
  }
}

function showWarnings(boxId, res, withTitle = false) {
  const box = document.getElementById(boxId);
  const wHdr = res.headers.get("X-Dotpilot-Warnings");
  if (!wHdr) return;
  try {
    const warns = JSON.parse(decodeURIComponent(wHdr));
    if (warns.length) {
      box.innerHTML = (withTitle ? `<strong>${esc(t("mdWarnTitle"))}</strong><br>` : "") + warns.map(esc).join("<br>");
      box.classList.remove("hidden");
    }
  } catch (_) {}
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
    const res = await apiFetch("/api/convert/chat/preview", { method: "POST", body: buildChatFormData() });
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

export function syncPdfControls() {
  const actEl = document.getElementById("pdf-action");
  if (!actEl) return;
  const act = actEl.value;
  document.getElementById("pdf-quality-wrap").classList.toggle("hidden", act !== "compress");
  document.getElementById("pdf-pages-wrap").classList.toggle("hidden", act !== "extract");
  const hint = document.getElementById("pdf-mode-hint");
  if (hint) hint.textContent = t(PDF_HINTS[act] || "pdfHintDocx");
  renderPdfFiles();
}

function closePdfPreview() {
  document.getElementById("pdf-preview-wrap").classList.add("hidden");
  document.getElementById("pdf-preview-frame").src = "about:blank";
  if (state.pdfPrevUrl) {
    URL.revokeObjectURL(state.pdfPrevUrl);
    state.pdfPrevUrl = null;
  }
}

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
    const res = await apiFetch("/api/convert/wallpaper/preview", { method: "POST", body: buildWpFormData(), signal: state.wpAbort.signal });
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

export function bindConverters({ onHistory }) {
  document.querySelectorAll(".subtab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.subtab;
      document.querySelectorAll(".subtab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".conv-pane").forEach((p) => p.classList.toggle("active", p.id === `conv-pane-${target}`));
    });
  });

  bindDropzone(document.getElementById("chat-dropzone"), document.getElementById("chat-file-input"), (files) => {
    state.chatFile = files[0];
    document.getElementById("chat-file-label").textContent = `${state.chatFile.name} (${fmtBytes(state.chatFile.size)})`;
    previewChat();
  });
  ["chat-format", "chat-chunk", "chat-strip-thoughts", "chat-include-system"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => { if (state.chatFile) previewChat(); });
  });
  document.getElementById("btn-chat-download").addEventListener("click", async () => {
    if (!state.chatFile) return;
    const btn = document.getElementById("btn-chat-download");
    btn.disabled = true;
    try {
      const res = await apiFetch("/api/convert/chat/download", { method: "POST", body: buildChatFormData() });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `HTTP ${res.status}`); }
      const fname = parseFilename(res.headers.get("Content-Disposition"), "clean_chat.txt");
      triggerBlobDownload(await res.blob(), fname);
      toast(fname, "ok");
      onHistory();
    } catch (e) { toast(e.message, "err"); } finally { btn.disabled = false; }
  });
  document.getElementById("btn-chat-copy").addEventListener("click", async () => {
    if (!state.chatPreviewText) return;
    await navigator.clipboard.writeText(state.chatPreviewText);
    toast(t("chatCopied"), "ok");
  });

  const renderMd = () => renderChips("md-file-list", state.mdFiles, "btn-md-build", "btn-md-clear");
  bindMultiDrop("md-dropzone", "md-file-input", "md-dir-input", "btn-md-pick-dir", state.mdFiles, ALLOWED_MD_EXT, renderMd);
  document.getElementById("btn-md-clear").addEventListener("click", () => {
    state.mdFiles = [];
    document.getElementById("md-warnings").classList.add("hidden");
    renderMd();
  });
  document.getElementById("btn-md-build").addEventListener("click", async () => {
    if (!state.mdFiles.length) return;
    const btn = document.getElementById("btn-md-build");
    document.getElementById("md-warnings").classList.add("hidden");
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
      const res = await apiFetch("/api/convert/md/download", { method: "POST", body: fd });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `HTTP ${res.status}`); }
      showWarnings("md-warnings", res, true);
      const fname = parseFilename(res.headers.get("Content-Disposition"), "document.docx");
      triggerBlobDownload(await res.blob(), fname);
      toast(`${t("mdDone")} (${fname})`, "ok");
      onHistory();
    } catch (e) { toast(e.message, "err"); } finally { btn.textContent = origTxt; btn.disabled = state.mdFiles.length === 0; }
  });

  const renderOff = () => renderChips("office-file-list", state.officeFiles, "btn-office-build", "btn-office-clear");
  bindMultiDrop("office-dropzone", "office-file-input", "office-dir-input", "btn-office-pick-dir", state.officeFiles, ALLOWED_OFFICE_EXT, renderOff);
  document.getElementById("btn-office-clear").addEventListener("click", () => {
    state.officeFiles = [];
    document.getElementById("office-warnings").classList.add("hidden");
    renderOff();
  });
  document.getElementById("btn-office-build").addEventListener("click", async () => {
    if (!state.officeFiles.length) return;
    const btn = document.getElementById("btn-office-build");
    document.getElementById("office-warnings").classList.add("hidden");
    btn.disabled = true;
    const origTxt = btn.textContent;
    btn.textContent = t("officeBuilding");
    try {
      const fd = new FormData();
      state.officeFiles.forEach((item) => fd.append("files", item.file));
      fd.append("rel_paths", JSON.stringify(state.officeFiles.map((item) => item.relPath)));
      const res = await apiFetch("/api/convert/office/download", { method: "POST", body: fd });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `HTTP ${res.status}`); }
      showWarnings("office-warnings", res, true);
      const fname = parseFilename(res.headers.get("Content-Disposition"), "converted.pdf");
      triggerBlobDownload(await res.blob(), fname);
      toast(`${t("officeDone")} (${fname})`, "ok");
      onHistory();
    } catch (e) { toast(e.message, "err"); } finally { btn.textContent = origTxt; btn.disabled = state.officeFiles.length === 0; }
  });

  bindMultiDrop("pdf-dropzone", "pdf-file-input", null, null, state.pdfFiles, ALLOWED_PDF_EXT, renderPdfFiles);
  document.getElementById("pdf-action").addEventListener("change", syncPdfControls);
  document.getElementById("btn-pdf-preview-close").addEventListener("click", closePdfPreview);
  document.getElementById("btn-pdf-clear").addEventListener("click", () => {
    state.pdfFiles = [];
    document.getElementById("pdf-warnings").classList.add("hidden");
    closePdfPreview();
    renderPdfFiles();
  });
  document.getElementById("btn-pdf-run").addEventListener("click", async () => {
    const act = document.getElementById("pdf-action").value;
    const pages = document.getElementById("pdf-pages").value.trim();
    if (!state.pdfFiles.length) return;
    if (act === "merge" && state.pdfFiles.length < 2) return toast(t("pdfNeedTwo"), "err");
    if (act === "extract" && !pages) return toast(t("pdfEnterPages"), "err");
    const btn = document.getElementById("btn-pdf-run");
    document.getElementById("pdf-warnings").classList.add("hidden");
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
      const res = await apiFetch("/api/convert/pdf/download", { method: "POST", body: fd });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `HTTP ${res.status}`); }
      showWarnings("pdf-warnings", res, false);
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
      onHistory();
    } catch (e) { toast(e.message, "err"); } finally { btn.textContent = origTxt; btn.disabled = state.pdfFiles.length === 0; }
  });
  syncPdfControls();

  bindDropzone(document.getElementById("wp-dropzone"), document.getElementById("wp-file-input"), (files) => {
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
  });
  ["wp-mode", "wp-preset"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => { syncWpControls(); if (state.wpFile) renderWpPreview(); });
  });
  ["wp-strength", "wp-smoothness", "wp-darkness"].forEach((id) => {
    document.getElementById(id).addEventListener("input", () => {
      syncWpControls();
      if (!state.wpFile) return;
      clearTimeout(state.wpTimer);
      state.wpTimer = setTimeout(renderWpPreview, 180);
    });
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
      const res = await apiFetch("/api/convert/wallpaper/download", { method: "POST", body: buildWpFormData() });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `HTTP ${res.status}`); }
      const fname = parseFilename(res.headers.get("Content-Disposition"), "wallpaper_zero246.png");
      triggerBlobDownload(await res.blob(), fname);
      toast(`${t("wpDone")} (${fname})`, "ok");
      onHistory();
    } catch (e) { toast(e.message, "err"); } finally { statusEl.textContent = ""; btn.disabled = false; }
  });
  syncWpControls();
}
