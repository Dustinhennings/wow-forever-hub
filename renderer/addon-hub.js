// ==============================================================================
// Centralized WoW Sync, Addon Manager & Data Hygiene (v1.15.2)
// • Single source of truth for #appVersionBadge (reads from main.js app:info + module ver)
// • Dynamically loads modular route-hub.css & route-hub.js (Alt Leveling Route & Spec Hygiene)
// • Top-bar 🧩 Addon pill & modal + Clear Item Cache & Re-Resolve button
// • Applies live in-game enchantName from WoWForeverHubSync v2.4.0 & teaches item-cache.json
// • Fixes non-Priest spec labels & per-character Alchemy recipe bleed
// • Repairs legacy Latin-1 mojibake emojis in DEFAULT_SITES & state.pinnedSites
// • Hides empty legacy Onyxia FR loadout tab
// ==============================================================================
(function () {
  const HUB_MODULE_VERSION = "1.15.2";
  let lastAddonStatus = null;
  let lastSyncTimestampMs = 0;

  // ---------------------------------------------------------------------------
  // 0. Dynamic Loader for route-hub.css & route-hub.js (No index.html edit needed)
  // ---------------------------------------------------------------------------
  (function loadRouteHubAssets() {
    try {
      const head = document.head || document.documentElement;
      if (head && !document.getElementById("routeHubStylesheet")) {
        const link = document.createElement("link");
        link.id = "routeHubStylesheet";
        link.rel = "stylesheet";
        link.href = "route-hub.css";
        head.appendChild(link);
      }
      if (head && !document.getElementById("routeHubScript")) {
        const sc = document.createElement("script");
        sc.id = "routeHubScript";
        sc.src = "route-hub.js";
        sc.async = false;
        head.appendChild(sc);
      }
    } catch (_) {}
  })();

  function pickHigherVer(a, b) {
    if (typeof pickHigherVersion === "function") return pickHigherVersion(a, b);
    const parse = v => String(v || "").replace(/^v/i, "").split(".").map(n => parseInt(n, 10) || 0);
    const pa = parse(a);
    const pb = parse(b);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const da = pa[i] || 0;
      const db = pb[i] || 0;
      if (da > db) return String(a || "").replace(/^v/i, "");
      if (db > da) return String(b || "").replace(/^v/i, "");
    }
    return String(a || b || "").replace(/^v/i, "");
  }

  // ---------------------------------------------------------------------------
  // 1. Immediate Emoji Mojibake Scrubber
  // ---------------------------------------------------------------------------
  const KNOWN_SITE_ICONS = {
    site_wh: "📘",
    site_fc: "🔄",
    site_mt: "⚔️",
    site_zh: "✨",
    site_zg: "⚙️",
    site_ms: "📊",
    site_ts: "💰",
    site_ba: "🛡️",
    site_fa: "🧭",
    site_rd: "💬",
    site_yt: "▶️"
  };

  function repairMojibakeStr(str) {
    if (typeof str !== "string" || !str) return str;
    if (!/[ÃÂâð]/.test(str)) return str;
    try {
      const bytes = new Uint8Array([...str].map(ch => ch.charCodeAt(0) & 0xff));
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (decoded && decoded !== str) return decoded;
    } catch (_) {}
    return str;
  }

  function scrubSitesIcons(list) {
    if (!Array.isArray(list)) return false;
    let changed = false;
    list.forEach(s => {
      if (!s || typeof s !== "object") return;
      if (s.id && KNOWN_SITE_ICONS[s.id] && s.icon !== KNOWN_SITE_ICONS[s.id]) {
        s.icon = KNOWN_SITE_ICONS[s.id];
        changed = true;
      } else if (typeof s.icon === "string" && /[ÃÂâð]/.test(s.icon)) {
        const fixed = repairMojibakeStr(s.icon);
        if (fixed !== s.icon) {
          s.icon = fixed;
          changed = true;
        }
      }
    });
    return changed;
  }

  if (typeof DEFAULT_SITES !== "undefined" && Array.isArray(DEFAULT_SITES)) {
    scrubSitesIcons(DEFAULT_SITES);
  }

  // ---------------------------------------------------------------------------
  // 2. Synchronous Overrides (run BEFORE app.js init() completes!)
  // ---------------------------------------------------------------------------
  // Drop legacy empty "fr" loadout tab (keep only if user actually has items in loadouts.fr)
  window.getAllLoadoutKeysForCharacter = function (c) {
    const ch = c || (typeof state === "object" && state && state.character) || {};
    const setMeta = ch.setMeta || {};
    const eqKeys = Object.keys(setMeta).filter(k => k.startsWith("eqset_")).sort((a, b) => {
      const sa = Number(setMeta[a] && setMeta[a].setId) || 0;
      const sb = Number(setMeta[b] && setMeta[b].setId) || 0;
      return sa - sb;
    });
    if (eqKeys.length > 0) return eqKeys;
    const loadouts = ch.loadouts || {};
    const fallback = ["holy", "shadow"];
    Object.keys(loadouts).forEach(k => {
      if (k === "fr" && (!loadouts.fr || Object.keys(loadouts.fr).length === 0)) return;
      if (!fallback.includes(k)) fallback.push(k);
    });
    return fallback;
  };

  // Wrap mergeSingleSyncCharIntoRecord to ingest live enchantName, real alt spec labels,
  // per-char recipes, reputations, Brooch/Shards, and ENCOUNTER_END boss kills
  const origMerge = window.mergeSingleSyncCharIntoRecord;
  if (typeof origMerge === "function" && !origMerge._addonHubV114Wrapped) {
    const wrappedMerge = function (rec, data) {
      const baseRes = origMerge.apply(this, arguments) || { recipeHits: 0, raidHits: 0 };
      if (!rec || !data) return baseRes;

      // A. Apply live in-game enchantName from equipped, equipmentSets & bags + teach item-cache.json
      const learnedEnchants = {};

      function collectAndApplyEnchantNames(itemsArr, targetMap) {
        if (!Array.isArray(itemsArr)) return;
        itemsArr.forEach(it => {
          if (!it || !it.enchant) return;
          const eId = String(it.enchant).replace(/[^\d]/g, "");
          const eName = typeof it.enchantName === "string" ? it.enchantName.trim() : "";
          if (eId && eName && !/^(Enchant\s*#\d+|Restores\s+\+?\d+\s+mana\s+per\s+5|Increases\s+(healing|damage)|Equip:|Use:|Set:)/i.test(eName)) {
            learnedEnchants[eId] = eName;
            if (targetMap && it.slot != null && typeof mapSlotName === "function") {
              const slotKey = mapSlotName(it.slot);
              if (slotKey && targetMap[slotKey] && Number(targetMap[slotKey].id) === Number(it.id)) {
                targetMap[slotKey].enchant = eName;
                targetMap[slotKey].enchantId = eId;
              }
            }
          }
        });
      }

      if (rec.character && rec.character.loadouts) {
        if (Array.isArray(data.equipmentSets) && data.equipmentSets.length > 0) {
          data.equipmentSets.forEach(es => {
            if (!es || es.setId == null) return;
            const sk = `eqset_${es.setId}`;
            collectAndApplyEnchantNames(es.items, rec.character.loadouts[sk]);
            if (es.isEquipped) {
              collectAndApplyEnchantNames(data.equipped, rec.character.loadouts[sk]);
            }
          });
        } else {
          collectAndApplyEnchantNames(data.equipped, rec.character.loadouts.holy);
        }
        collectAndApplyEnchantNames(data.bags, null);
      }

      if (Object.keys(learnedEnchants).length > 0 && window.wowHub && typeof window.wowHub.learnEnchants === "function") {
        window.wowHub.learnEnchants(learnedEnchants).catch(() => {});
      }

      // B. Preserve real non-Priest class spec labels (don't let app.js relabel Warrior as "Holy"!)
      const clsName = String(data.className || (rec.altMeta && rec.altMeta.className) || "").trim();
      if (clsName && clsName.toLowerCase() !== "priest" && Array.isArray(data.talentSpecs) && data.talentSpecs.length > 0) {
        rec.character.talentSpecs = data.talentSpecs
          .filter(sp => sp && sp.talents && sp.talents.includes("-"))
          .map((sp, idx) => ({
            group: Number(sp.group) || (idx + 1),
            label: (sp.label && sp.label !== "Holy") ? sp.label : (clsName === "Paladin" && sp.label === "Holy" ? "Holy" : `Spec ${idx + 1}`),
            talents: sp.talents.trim()
          }));
      }

      // C. Clear leaked Alchemy recipes on non-Alchemist alts when addon sends empty knownRecipes
      if (Array.isArray(data.knownRecipes) && data.knownRecipes.length === 0) {
        const profsLow = String((rec.character && rec.character.profs) || "").toLowerCase();
        if (!profsLow.includes("alchem") && rec.professions && rec.professions.known) {
          rec.professions.known = {};
        }
      }

      // D. Process live reputations, Brooch/Shards & Tuesday-reset-validated boss kills
      if (typeof window.raidHubProcessSyncData === "function") {
        const rh = window.raidHubProcessSyncData(rec, data);
        if (rh && rh.raidHits) baseRes.raidHits = (baseRes.raidHits || 0) + rh.raidHits;
      }

      return baseRes;
    };
    wrappedMerge._addonHubV114Wrapped = true;
    window.mergeSingleSyncCharIntoRecord = wrappedMerge;
  }

  // ---------------------------------------------------------------------------
  // 3. Version Badge (Highest of main.js app:info and HUB_MODULE_VERSION)
  // ---------------------------------------------------------------------------
  function setAppVersionBadge(verStr) {
    const badge = document.getElementById("appVersionBadge");
    if (!badge) return;
    const clean = String(verStr || HUB_MODULE_VERSION).replace(/^v/i, "").trim();
    if (clean) badge.textContent = "v" + clean;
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

  // ---------------------------------------------------------------------------
  // 4. Top-Bar 🧩 Addon Pill & Modal
  // ---------------------------------------------------------------------------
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
    btn.title = `WoWForeverHubSync ${bundled} is installed and up to date — click to manage sync, WoW folder & item cache`;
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
        bannerEl.innerHTML = `<strong style="color:var(--green);">All set!</strong> <code>WoWForeverHubSync ${bundledVer}</code> is active in your WoW AddOns folder — syncing live tooltip enchant names, The Watchers rep, boss kills &amp; logout snapshots automatically.`;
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

  // Clear Item Cache & Re-Resolve (picks up Dec 14 loot buffs + clears stale Enchant #XXXX placeholders)
  window.clearItemCacheAndResolveUI = async function () {
    if (!window.wowHub || typeof window.wowHub.clearItemCache !== "function") return;
    const btn = document.getElementById("addonModalClearCacheBtn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Clearing..."; }
    try {
      await window.wowHub.clearItemCache();
      const loadouts = (typeof state === "object" && state && state.character && state.character.loadouts) || {};
      Object.values(loadouts).forEach(map => {
        Object.values(map || {}).forEach(it => {
          if (it && it.enchant && /^Enchant\s*#\d+$/i.test(it.enchant)) {
            if (!it.enchantId) {
              const m = it.enchant.match(/#(\d+)/);
              if (m) it.enchantId = m[1];
            }
          }
        });
      });
      if (typeof closeAllModals === "function") closeAllModals();
      if (typeof showToast === "function") showToast("🗑️ Cleared item-cache.json — refreshing live Forever stats...");
      if (typeof resolveAllCharacterItems === "function") {
        await resolveAllCharacterItems(false, true);
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🗑️ Clear Item Cache & Refresh"; }
    }
  };

  function wrapGlobalSyncFunctions() {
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

  // ---------------------------------------------------------------------------
  // 5. One-Time Silent save.json Hygiene Migration (Mojibake, Alt Specs & Recipes)
  // ---------------------------------------------------------------------------
  function runSaveHygienePass() {
    if (typeof state !== "object" || !state) return;
    let dirty = false;

    // 1. Repair mojibake emoji icons in saved pinnedSites
    if (scrubSitesIcons(state.pinnedSites)) {
      dirty = true;
      if (typeof renderPinnedSites === "function") renderPinnedSites();
    }

    // 2. Clean legacy v2.2.4 artifacts in state.characters (non-Priest "Holy" spec & leaked recipes)
    if (state.characters && typeof state.characters === "object") {
      Object.entries(state.characters).forEach(([_k, rec]) => {
        if (!rec || typeof rec !== "object") return;
        const cls = String((rec.altMeta && rec.altMeta.className) || "").toLowerCase();
        if (cls && cls !== "priest" && cls !== "paladin" && rec.character && Array.isArray(rec.character.talentSpecs)) {
          rec.character.talentSpecs.forEach((sp, idx) => {
            if (sp && sp.label === "Holy") {
              sp.label = cls === "warrior" ? "Arms" : `Spec ${idx + 1}`;
              dirty = true;
            }
          });
        }
        // Scrub leaked 40+ Alchemy recipes on low-level / non-Alchemist alts
        const lvl = Number(rec.altMeta && rec.altMeta.level) || 60;
        const profs = String((rec.character && rec.character.profs) || "").toLowerCase();
        const knownCount = rec.professions && rec.professions.known ? Object.keys(rec.professions.known).length : 0;
        if (lvl < 35 && !profs.includes("alchem") && knownCount >= 10) {
          rec.professions.known = {};
          dirty = true;
        }
      });
    }

    // Also clean active mirror if active char is a non-Priest/Paladin
    const activeCls = String((state.altMeta && state.altMeta.className) || "").toLowerCase();
    if (activeCls && activeCls !== "priest" && activeCls !== "paladin" && state.character && Array.isArray(state.character.talentSpecs)) {
      state.character.talentSpecs.forEach((sp, idx) => {
        if (sp && sp.label === "Holy") {
          sp.label = activeCls === "warrior" ? "Arms" : `Spec ${idx + 1}`;
          dirty = true;
        }
      });
    }

    // Scrub any polluted enchant strings (e.g. "Restores +2 mana per 5 sec." on enchant 8737)
    const KNOWN_FIXES = {
      "8737": "Enchant Boots - Speed (+8% Move Speed)",
      "8492": "Mystic Rugged Armor Kit (+6 Spell Power & +40 Armor)"
    };
    const BAD_ENCH_RE = /^(Restores\s+\+?\d+\s+mana\s+per\s+5|Increases\s+(healing|damage)|Enchant\s*#\d+)/i;
    function scrubLoadoutEnchants(charObj) {
      if (!charObj || !charObj.loadouts) return;
      Object.values(charObj.loadouts).forEach(map => {
        Object.values(map || {}).forEach(it => {
          if (!it || typeof it !== "object") return;
          const eId = String(it.enchantId || "").replace(/[^\d]/g, "");
          if (eId && KNOWN_FIXES[eId] && (!it.enchant || BAD_ENCH_RE.test(it.enchant))) {
            it.enchant = KNOWN_FIXES[eId];
            dirty = true;
          } else if (it.enchant && BAD_ENCH_RE.test(it.enchant) && !/^Enchant\s*#\d+$/i.test(it.enchant)) {
            it.enchant = eId ? `Enchant #${eId}` : "";
            dirty = true;
          }
        });
      });
    }
    scrubLoadoutEnchants(state.character);
    if (state.characters && typeof state.characters === "object") {
      Object.values(state.characters).forEach(rec => scrubLoadoutEnchants(rec && rec.character));
    }

    // Redirect legacy activeRaidTab === "prep" to "barrow"
    if (state.activeRaidTab === "prep") {
      state.activeRaidTab = "barrow";
      dirty = true;
    }

    if (dirty && typeof scheduleSave === "function") {
      scheduleSave();
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    wrapGlobalSyncFunctions();
    setAppVersionBadge(HUB_MODULE_VERSION);
    setTimeout(async () => {
      wrapGlobalSyncFunctions();
      try {
        const info = await window.wowHub.getAppInfo();
        setAppVersionBadge(pickHigherVer(info && info.version, HUB_MODULE_VERSION));
      } catch (_) {
        setAppVersionBadge(HUB_MODULE_VERSION);
      }
      runSaveHygienePass();
      if (typeof renderCharacter === "function") renderCharacter();
      if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
      if (typeof renderProfessionsTab === "function") renderProfessionsTab();
      if (typeof renderRosterTab === "function") renderRosterTab();
      await refreshAddonSyncStatus();
    }, 180);
  });
})();
