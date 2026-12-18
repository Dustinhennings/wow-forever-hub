// ==============================================================================
// Centralized WoW Sync & Addon Manager (v1.13.0)
// Single source of truth for WoWForeverHubSync version detection, installation,
// WoW _forever_ folder linking, and live SavedVariables sync status.
// ==============================================================================
(function () {
  const HUB_MODULE_VERSION = "1.13.0";
  let lastAddonStatus = null;
  let lastSyncTimestampMs = 0;

  function cmpVer(a, b) {
    const pa = String(a || "").replace(/^v/i, "").split(".").map(n => parseInt(n, 10) || 0);
    const pb = String(b || "").replace(/^v/i, "").split(".").map(n => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i++) {
      const da = pa[i] || 0;
      const db = pb[i] || 0;
      if (da > db) return 1;
      if (da < db) return -1;
    }
    return 0;
  }

  function ensureHigherAppVersionBadge(verStr) {
    const badge = document.getElementById("appVersionBadge");
    if (!badge) return;
    const cur = (badge.textContent || "").trim().replace(/^v/i, "");
    const cand = String(verStr || HUB_MODULE_VERSION).replace(/^v/i, "");
    if (!cur || cmpVer(cand, cur) > 0) {
      badge.textContent = "v" + cand;
    }
  }

  function formatRelativeOrClock(ms) {
    if (!ms || ms <= 0) return "Not synced yet";
    try {
      return new Date(ms).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
      });
    } catch (_) {
      return "Synced";
    }
  }

  function renderTopAddonButton(st) {
    const btn = document.getElementById("addonStatusBtn");
    if (!btn) return;

    btn.classList.remove("up-to-date", "needs-update");
    const bundled = (st && st.bundledVersion) ? `v${st.bundledVersion}` : "";

    if (!st || st.status === "no-folder") {
      btn.classList.add("needs-update");
      btn.textContent = bundled ? `🧩 Addon ${bundled} (Setup)` : "🧩 Addon (Setup)";
      btn.title = "Link your WoW _forever_ folder & install WoWForeverHubSync";
      return;
    }

    if (st.status === "not-installed") {
      btn.classList.add("needs-update");
      btn.textContent = bundled ? `🧩 Addon ${bundled} (Install)` : "🧩 Addon (Install)";
      btn.title = `WoWForeverHubSync ${bundled} is not installed in your WoW AddOns folder yet — click to install`;
      return;
    }

    if (st.status === "update-available") {
      btn.classList.add("needs-update");
      btn.textContent = bundled ? `🧩 Addon ${bundled} (Update)` : "🧩 Addon (Update)";
      const inst = st.installedVersion ? `v${st.installedVersion}` : "older";
      btn.title = `Addon update available: bundled ${bundled} vs installed ${inst} — click to update`;
      return;
    }

    btn.classList.add("up-to-date");
    btn.textContent = bundled ? `🧩 Addon ${bundled} ✓` : "🧩 Addon ✓";
    btn.title = `WoWForeverHubSync ${bundled} is installed and up to date — click to manage sync & WoW folder`;
  }

  function renderAddonSyncModal(st) {
    const statusBadge = document.getElementById("addonModalStatusTag");
    const bundledEl = document.getElementById("addonModalBundledVer");
    const installedEl = document.getElementById("addonModalInstalledVer");
    const folderEl = document.getElementById("addonModalWowDir");
    const svEl = document.getElementById("addonModalSavedVars");
    const installBtn = document.getElementById("addonModalInstallBtn");
    const bannerEl = document.getElementById("addonModalBanner");

    const bundledVer = (st && st.bundledVersion) ? `v${st.bundledVersion}` : "Unknown";
    const installedVer = (st && st.installed)
      ? (st.installedVersion ? `v${st.installedVersion}` : "Installed (unknown version)")
      : "Not installed";

    if (bundledEl) bundledEl.textContent = bundledVer;
    if (installedEl) {
      installedEl.textContent = installedVer;
      installedEl.style.color = (st && st.status === "up-to-date")
        ? "var(--green)"
        : (st && st.status === "update-available")
          ? "var(--gold)"
          : "var(--muted)";
    }

    if (folderEl) {
      folderEl.textContent = (st && st.wowDir)
        ? st.wowDir
        : ((typeof state === "object" && state && state.wowForeverDir) || "Not linked yet — click Set WoW Folder");
    }

    const syncMs = Math.max(lastSyncTimestampMs || 0, (st && st.savedVarsMtimeMs) || 0);
    if (svEl) {
      if (st && st.hasSavedVars) {
        svEl.innerHTML = `<span style="color:var(--green);font-weight:700;">Detected</span> · Last file write: ${formatRelativeOrClock(syncMs)}`;
      } else if (st && st.hasWowDir) {
        svEl.innerHTML = `<span style="color:var(--gold);font-weight:700;">Waiting for first snapshot</span> · Log in &amp; log out or /reload once`;
      } else {
        svEl.textContent = "Link your WoW _forever_ folder first";
      }
    }

    if (statusBadge) {
      if (!st || st.status === "no-folder") {
        statusBadge.className = "tag holy";
        statusBadge.textContent = "Setup Needed";
      } else if (st.status === "not-installed") {
        statusBadge.className = "tag holy";
        statusBadge.textContent = "Not Installed";
      } else if (st.status === "update-available") {
        statusBadge.className = "tag holy";
        statusBadge.textContent = "Update Available";
      } else {
        statusBadge.className = "tag green";
        statusBadge.textContent = "Up to Date ✓";
      }
    }

    if (bannerEl) {
      if (!st || st.status === "no-folder") {
        bannerEl.innerHTML = `Point the Hub to your <code>World of Warcraft\\_forever_</code> folder, then click <strong>Install Sync Addon</strong>. Auto-sync watches SavedVariables every 4 seconds.`;
      } else if (st.status === "not-installed") {
        bannerEl.innerHTML = `Click <strong>Install Sync Addon (${bundledVer})</strong> to copy <code>WoWForeverHubSync</code> into your WoW AddOns folder, then restart WoW or run <code>/reload</code> once.`;
      } else if (st.status === "update-available") {
        bannerEl.innerHTML = `A newer bundled addon (<strong style="color:var(--gold);">${bundledVer}</strong>) is ready to replace your installed <strong style="color:#fff;">${installedVer}</strong>. Click <strong>Update Sync Addon</strong> below, then <code>/reload</code> or relaunch WoW.`;
      } else {
        bannerEl.innerHTML = `<strong style="color:var(--green);">All set!</strong> <code>WoWForeverHubSync ${bundledVer}</code> is active in your WoW AddOns folder. Normal <strong>Logout</strong>, <strong>Exit Game</strong>, and <code>/reload</code> all auto-sync within ~4 seconds.`;
      }
    }

    if (installBtn) {
      if (st && st.status === "update-available") {
        installBtn.className = "bar-btn gold";
        installBtn.textContent = `🧩 Update Sync Addon to ${bundledVer}`;
      } else if (st && st.status === "up-to-date") {
        installBtn.className = "bar-btn green";
        installBtn.textContent = `🧩 Reinstall Addon (${bundledVer})`;
      } else {
        installBtn.className = "bar-btn gold";
        installBtn.textContent = `🧩 Install Sync Addon (${bundledVer})`;
      }
    }
  }

  async function refreshAddonSyncStatus(explicitDir) {
    if (!window.wowHub || typeof window.wowHub.getAddonStatus !== "function") return null;
    try {
      const dir = explicitDir !== undefined
        ? explicitDir
        : ((typeof state === "object" && state && state.wowForeverDir) || "");
      const st = await window.wowHub.getAddonStatus(dir);
      if (st && st.ok) {
        lastAddonStatus = st;
        if (st.wowDir && typeof state === "object" && state && !state.wowForeverDir) {
          state.wowForeverDir = st.wowDir;
          if (typeof scheduleSave === "function") scheduleSave();
        }
        renderTopAddonButton(st);
        renderAddonSyncModal(st);
      }
      return st;
    } catch (_) {
      return null;
    }
  }

  window.refreshAddonSyncStatus = refreshAddonSyncStatus;

  window.openAddonSyncModal = async function () {
    await refreshAddonSyncStatus();
    if (typeof openModal === "function") {
      openModal("addonSyncModal");
    }
  };

  function wrapGlobalSyncFunctions() {
    // Wrap pickWowFolderUI so picking a folder refreshes the top-bar badge & modal immediately
    window.pickWowFolderUI = async function () {
      const res = await window.wowHub.pickWowFolder();
      if (!res || res.canceled) return;
      if (res.ok && res.wowDir) {
        if (typeof state === "object" && state) state.wowForeverDir = res.wowDir;
        if (typeof updateWowSyncBanner === "function") updateWowSyncBanner();
        if (typeof scheduleSave === "function") scheduleSave();
        await refreshAddonSyncStatus(res.wowDir);
        if (typeof showToast === "function") showToast(`Linked WoW folder: ${res.wowDir}`);
      }
    };

    // Wrap installWowSyncAddonUI so it prints the dynamic .toc version and refreshes badge/modal
    window.installWowSyncAddonUI = async function () {
      let dir = (typeof state === "object" && state && state.wowForeverDir) || "";
      if (!dir) {
        const picked = await window.wowHub.pickWowFolder();
        if (!picked || picked.canceled || !picked.wowDir) return;
        dir = picked.wowDir;
        if (typeof state === "object" && state) state.wowForeverDir = dir;
        if (typeof scheduleSave === "function") scheduleSave();
      }
      const res = await window.wowHub.installSyncAddon(dir);
      if (res && res.ok) {
        if (typeof state === "object" && state) state.wowForeverDir = res.wowDir;
        if (typeof updateWowSyncBanner === "function") updateWowSyncBanner();
        if (typeof scheduleSave === "function") scheduleSave();
        await refreshAddonSyncStatus(res.wowDir);
        const verTag = res.version ? ` v${res.version}` : "";
        if (typeof showToast === "function") {
          showToast(`✅ Installed WoWForeverHubSync${verTag}! Relaunch WoW or /reload once to activate.`);
        }
      } else {
        if (typeof showToast === "function") {
          showToast(`Install failed: ${(res && res.error) || "Unknown error"}`);
        }
      }
    };

    // Wrap syncFromWowNowUI so manual sync refreshes last-sync timestamp inside the modal too
    const origSync = window.syncFromWowNowUI;
    if (typeof origSync === "function" && !origSync._addonHubWrapped) {
      const wrappedSync = async function () {
        const out = await origSync.apply(this, arguments);
        lastSyncTimestampMs = Date.now();
        await refreshAddonSyncStatus();
        return out;
      };
      wrappedSync._addonHubWrapped = true;
      window.syncFromWowNowUI = wrappedSync;
    }

    // Wrap applyWowHubSyncPayload so auto-syncs update the modal's last-sync time
    const origApply = window.applyWowHubSyncPayload;
    if (typeof origApply === "function" && !origApply._addonHubWrapped) {
      const wrappedApply = function (data, isAuto) {
        if (data && data.timestamp) {
          lastSyncTimestampMs = Number(data.timestamp) * 1000;
        }
        const out = origApply.apply(this, arguments);
        refreshAddonSyncStatus();
        return out;
      };
      wrappedApply._addonHubWrapped = true;
      window.applyWowHubSyncPayload = wrappedApply;
    }

    // Guard against any legacy hardcoded "WoWForeverHubSync v2.1" toast from older app.js copy
    const origToast = window.showToast;
    if (typeof origToast === "function" && !origToast._addonHubWrapped) {
      const wrappedToast = function (msg) {
        let text = String(msg || "");
        if (/WoWForeverHubSync v2\.1\b/i.test(text)) {
          const v = (lastAddonStatus && lastAddonStatus.bundledVersion) ? `v${lastAddonStatus.bundledVersion}` : "";
          text = text.replace(/WoWForeverHubSync v2\.1\b/gi, v ? `WoWForeverHubSync ${v}` : "WoWForeverHubSync");
        }
        return origToast.call(this, text);
      };
      wrappedToast._addonHubWrapped = true;
      window.showToast = wrappedToast;
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    wrapGlobalSyncFunctions();
    ensureHigherAppVersionBadge(HUB_MODULE_VERSION);
    setTimeout(async () => {
      wrapGlobalSyncFunctions();
      try {
        const info = await window.wowHub.getAppInfo();
        ensureHigherAppVersionBadge((info && info.version) || HUB_MODULE_VERSION);
      } catch (_) {
        ensureHigherAppVersionBadge(HUB_MODULE_VERSION);
      }
      await refreshAddonSyncStatus();
    }, 450);
  });
})();
