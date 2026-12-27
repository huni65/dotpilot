import { state } from "./state.js";
import { t, applyLanguage } from "./i18n.js";
import { toast, switchTab } from "./ui.js";
import { loadOverview, loadRemoteStatus, syncPullButton, bindOverview } from "./overview.js";
import { loadGitStatus, bindGit } from "./git.js";
import { loadFilesList, bindFiles } from "./files.js";
import { syncPdfControls, bindConverters } from "./converters.js";
import { loadPackages, bindPackages } from "./packages.js";
import { loadTracked, loadHistory, bindTracking } from "./tracking.js";
import { bindCmdk } from "./cmdk.js";

async function refreshAll() {
  await Promise.all([
    loadOverview(),
    loadGitStatus(),
    loadPackages(),
    loadTracked(),
    loadHistory(),
    loadFilesList(state.filesCurPath),
  ]);
  loadRemoteStatus();
}

function setLang(lang) {
  applyLanguage(lang, () => {
    syncPullButton();
    syncPdfControls();
  });
}

document.querySelectorAll(".lang-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    setLang(btn.dataset.lang);
    await refreshAll();
  });
});

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

document.getElementById("btn-refresh-all").addEventListener("click", async () => {
  await refreshAll();
  toast(t("refreshed"), "ok");
});

bindOverview({ onRefresh: refreshAll, onHistory: loadHistory });
bindGit({ onRefresh: refreshAll });
bindFiles({ onHistory: loadHistory });
bindConverters({ onHistory: loadHistory });
bindPackages({ onRefresh: refreshAll });
bindTracking();
bindCmdk({
  onRefresh: refreshAll,
  onHistory: loadHistory,
  onSwitchLang: async (lang) => { setLang(lang); await refreshAll(); },
});

setLang(state.lang);
refreshAll();
