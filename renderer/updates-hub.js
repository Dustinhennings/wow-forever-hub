// ==============================================================================
// Unified Launch Update Center, Startup Popup & Fallback Hover Tooltips (v1.27.1)
// • Auto-checks 3 tracks ~2.5s after launch: Hotfixes, MythicSim BiS, Addon
// • Shows top-bar 🔔 Updates pill + Startup Update Popup when undismissed news lands
// • Respects "Dismiss until newer" persisted in save.json (dismissedUpdates)
// • v1.24.0: Protects live BiS source snapshot IDs during cache pruning, fixes
//   trackedBis dismissal sticking the "1 Update" badge & filters dev-note noise
// ==============================================================================
(function () {
  let latestBundle = null;
  let tooltipTimer = null;
  let activeHoverAnchor = null;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let isCheckingNow = false;

  const NOISE_DEV_NOTE_RE = /^(?:\[\d{4}-\d{2}-\d{2}\]\s*)?developers?'?\s+notes?:\s*(?:this\s+hotfix\s+did\s+not\s+work|we'?ve\s+removed\s+it|reverted)/i;

  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function decodeEntitiesSafe(s) {
    return String(s == null ? "" : s)
      .replace(/&amp;(#x?[0-9a-f]+;|[a-z]+;)/gi, "&$1")
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const c = parseInt(hex, 16);
        return (!isNaN(c) && c >= 0 && c <= 0x10ffff) ? String.fromCodePoint(c) : _m;
      })
      .replace(/&#(\d+);/g, (_m, dec) => {
        const c = parseInt(dec, 10);
        return (!isNaN(c) && c >= 0 && c <= 0x10ffff) ? String.fromCodePoint(c) : _m;
      })
      .replace(/&apos;/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/&nbsp;/gi, " ")
      .replace(/&ndash;/gi, "–")
      .replace(/&mdash;/gi, "—")
      .replace(/&rsquo;|&lsquo;/gi, "'")
      .replace(/&rdquo;|&ldquo;/gi, '"')
      .replace(/&amp;/gi, "&");
  }

  function collectAllReferencedItemIds() {
    const ids = new Set();
    const addId = (val) => {
      const n = parseInt(val, 10);
      if (n && !isNaN(n) && n > 0) ids.add(n);
    };
    const scanCharObj = (charObj) => {
      if (!charObj || typeof charObj !== "object") return;
      if (charObj.loadouts && typeof charObj.loadouts === "object") {
        Object.values(charObj.loadouts).forEach(map => {
          if (!map || typeof map !== "object") return;
          Object.values(map).forEach(it => { if (it && it.id) addId(it.id); });
        });
      }
      (charObj.bagItems || []).forEach(b => addId(b && (b.id || b)));
      (charObj.bankItems || []).forEach(b => addId(b && (b.id || b)));
    };
    const scanRoutesObj = (ur) => {
      if (!ur || typeof ur !== "object") return;
      ["holy", "shadow", "leveling"].forEach(k => {
        const b = ur[k];
        if (!b) return;
        (b.steps || b.items || []).forEach(s => { if (s && (s.itemId || s.id)) addId(s.itemId || s.id); });
      });
    };
    const scanSlotsMap = (slotsObj) => {
      if (!slotsObj || typeof slotsObj !== "object") return;
      Object.values(slotsObj).forEach(slot => {
        if (!slot || typeof slot !== "object") return;
        if (slot.id) addId(slot.id);
        if (Array.isArray(slot.candidates)) {
          slot.candidates.forEach(c => { if (c && c.id) addId(c.id); });
        }
      });
    };
    if (typeof state === "object" && state) {
      scanCharObj(state.character);
      scanRoutesObj(state.upgradeRoutes);
      if (state.professions && state.professions.recipeIds) {
        Object.values(state.professions.recipeIds).forEach(addId);
      }
      if (state.characters && typeof state.characters === "object") {
        Object.values(state.characters).forEach(rec => {
          if (!rec || typeof rec !== "object") return;
          scanCharObj(rec.character);
          scanRoutesObj(rec.upgradeRoutes);
          if (rec.professions && rec.professions.recipeIds) {
            Object.values(rec.professions.recipeIds).forEach(addId);
          }
        });
      }
      if (state.gearListsByChar && typeof state.gearListsByChar === "object") {
        Object.values(state.gearListsByChar).forEach(bucket => {
          if (!bucket || typeof bucket !== "object") return;
          (bucket.sets || []).forEach(setObj => scanSlotsMap(setObj && setObj.slots));
          (bucket.sources || []).forEach(src => scanSlotsMap(src && src.snapshot && src.snapshot.slots));
        });
      }
    }
    return [...ids];
  }

  function safeUrl(u, fallback) {
    return /^https?:\/\//i.test(String(u || "")) ? String(u) : (fallback || "https://foreverchanges.pro/patch-notes");
  }

  function formatAge(tsMs) {
    const t = Number(tsMs) || 0;
    if (!t) return "never";
    const diff = Math.max(0, Date.now() - t);
    const mins = Math.floor(diff / 60000);
    if (mins < 2) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 48) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  function getDismissed() {
    if (typeof state !== "object" || !state) return { hotfixDate: "", bisStamp: "", addonVer: "", trackedBisStamps: {} };
    if (!state.dismissedUpdates || typeof state.dismissedUpdates !== "object") {
      state.dismissedUpdates = { hotfixDate: "", bisStamp: "", addonVer: "", trackedBisStamps: {} };
    }
    if (!state.dismissedUpdates.trackedBisStamps || typeof state.dismissedUpdates.trackedBisStamps !== "object") {
      state.dismissedUpdates.trackedBisStamps = {};
    }
    return state.dismissedUpdates;
  }

  function persistState() {
    if (typeof scheduleSave === "function") scheduleSave();
  }

  function ensureUpdatesDom() {
    if (!document.getElementById("updatesStatusBtn")) {
      const addonBtn = document.getElementById("addonStatusBtn");
      if (addonBtn && addonBtn.parentNode) {
        const btn = document.createElement("button");
        btn.id = "updatesStatusBtn";
        btn.className = "status-link updates-btn";
        btn.textContent = "🔔 Updates";
        btn.title = "Check WoW: Forever hotfixes, MythicSim BiS updates, addon version & item cache";
        btn.onclick = () => window.openUpdateCenterModal(false);
        addonBtn.parentNode.insertBefore(btn, addonBtn);
      }
    }

    if (!document.getElementById("updateCenterModal")) {
      const wrap = document.createElement("div");
      wrap.innerHTML = `
        <div class="modal-backdrop" id="updateCenterModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3>🔔 WoW: Forever Update Center <span class="tag accent" id="ucHeaderBadge" style="margin-left:6px;">Checking...</span></h3>
              <button type="button" class="mini-btn danger" onclick="closeAllModals()">✕</button>
            </div>
            <div class="modal-body">
              <div id="ucBodyMount" class="uh-cards">
                <div class="uh-card"><div class="uh-card-sub">Checking ForeverChanges, Blizzard Hotfixes, MythicSim BiS, and WoWForeverHubSync...</div></div>
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="bar-btn" style="margin-right:auto;" id="btnUcCheckNow" onclick="runFullUpdateCheckUI(false, true)">↻ Check Now</button>
              <button type="button" class="bar-btn gold" onclick="dismissCurrentUpdatesUI()">Dismiss Until Newer</button>
              <button type="button" class="bar-btn" onclick="closeAllModals()">Close</button>
            </div>
          </div>
        </div>
      `;
      while (wrap.firstElementChild) {
        document.body.appendChild(wrap.firstElementChild);
      }
    }

    if (!document.getElementById("whFallbackTooltip")) {
      const tip = document.createElement("div");
      tip.id = "whFallbackTooltip";
      document.body.appendChild(tip);
    }
  }

  function getHotfixRaidStats(hf) {
    if (!hf || !hf.ok) {
      return { totalRaidCount: 0, unappliedCount: 0, hasDigest: false };
    }
    const hasDigest = Array.isArray(hf.structuredDigest) && hf.structuredDigest.length > 0;
    if (typeof window.raidHubCountUnappliedHotfixes === "function") {
      const stats = window.raidHubCountUnappliedHotfixes(hf);
      return {
        totalRaidCount: stats.totalRaidCount,
        unappliedCount: stats.unappliedCount,
        hasDigest
      };
    }
    const clean = (Array.isArray(hf.structuredDigest) ? hf.structuredDigest : [])
      .filter(e => e && e.text && !NOISE_DEV_NOTE_RE.test(String(e.text).trim()));
    const raidCnt = clean.filter(e => e.raidKey).length;
    return {
      totalRaidCount: raidCnt,
      unappliedCount: hf.hasUpdate ? raidCnt : 0,
      hasDigest
    };
  }

  function evaluateUpdateFlags(bundle) {
    const dis = getDismissed();
    const disTracked = dis.trackedBisStamps || {};
    const seenBis = (typeof state === "object" && state && state.lastSeenBisStamp) || "";

    const hf = bundle && bundle.hotfixes;
    const bis = bundle && bundle.bis;
    const addon = bundle && bundle.addon;

    // Only flag hotfixes as an actionable update when there are UNAPPLIED raid/boss matches
    // (or when a newer hotfix date landed without a structured digest we could verify)
    const hfStats = getHotfixRaidStats(hf);
    const hotfixNonRaidOnly = !!(hf && hf.ok && hf.hasUpdate && hfStats.hasDigest && hfStats.unappliedCount === 0);
    const hotfixNew = !!(hf && hf.ok && (hfStats.unappliedCount > 0 || (hf.hasUpdate && !hfStats.hasDigest)));
    const hotfixUndismissed = hotfixNew && hf.latestDate !== dis.hotfixDate;

    const trackedList = (bundle && Array.isArray(bundle.trackedBis)) ? bundle.trackedBis : [];
    const trackedUpdated = trackedList.some(t => t && t.hasUpdate);
    const trackedUndismissed = trackedList.some(t => {
      if (!t || !t.hasUpdate) return false;
      const key = String(t.id || t.url || t.name || "");
      const stamp = String(t.latestStamp || t.latestDate || "1");
      return !key || disTracked[key] !== stamp;
    });

    const mainBisNew = !!(bis && bis.ok && bis.stamp && seenBis && bis.stamp !== seenBis);
    const mainBisUndismissed = mainBisNew && bis.stamp !== dis.bisStamp;
    const bisNew = mainBisNew || trackedUpdated;
    const bisUndismissed = mainBisUndismissed || trackedUndismissed;

    const addonNew = !!(addon && addon.status === "update-available");
    const addonUndismissed = addonNew && addon.bundledVersion !== dis.addonVer;

    const totalNew = (hotfixNew ? 1 : 0) + (bisNew ? 1 : 0) + (addonNew ? 1 : 0);
    const totalUndismissed = (hotfixUndismissed ? 1 : 0) + (bisUndismissed ? 1 : 0) + (addonUndismissed ? 1 : 0);

    return {
      hotfixNew,
      hotfixNonRaidOnly,
      hotfixUnappliedRaidCount: hfStats.unappliedCount,
      hotfixTotalRaidCount: hfStats.totalRaidCount,
      hotfixUndismissed,
      bisNew,
      bisUndismissed,
      addonNew,
      addonUndismissed,
      totalNew,
      totalUndismissed
    };
  }

  function renderTopUpdatesPill(bundle) {
    const btn = document.getElementById("updatesStatusBtn");
    if (!btn) return;
    btn.classList.remove("up-to-date", "has-updates");
    if (!bundle) {
      btn.textContent = "🔔 Updates";
      return;
    }
    const flags = evaluateUpdateFlags(bundle);
    if (flags.totalUndismissed > 0) {
      btn.classList.add("has-updates");
      btn.textContent = `🔔 ${flags.totalUndismissed} Update${flags.totalUndismissed === 1 ? "" : "s"}`;
      btn.title = "New hotfix, BiS sim, or addon update available — click to review!";
    } else {
      btn.classList.add("up-to-date");
      btn.textContent = "✓ Up to Date";
      btn.title = "Hotfixes, BiS stamp & addon checked — click to inspect cache & sources";
    }
  }

  function renderUpdateCenterModal(bundle) {
    const badge = document.getElementById("ucHeaderBadge");
    const mount = document.getElementById("ucBodyMount");
    if (!mount) return;
    if (!bundle) {
      mount.innerHTML = `<div class="uh-card"><div class="uh-card-sub">No check run yet — click <strong>↻ Check Now</strong> below.</div></div>`;
      return;
    }

    const flags = evaluateUpdateFlags(bundle);
    if (badge) {
      if (flags.totalUndismissed > 0) {
        badge.className = "tag holy";
        badge.textContent = `${flags.totalUndismissed} Available`;
      } else {
        badge.className = "tag green";
        badge.textContent = "All Current ✓";
      }
    }

    const hf = bundle.hotfixes || {};
    const bis = bundle.bis || {};
    const addon = bundle.addon || {};
    const cache = bundle.cache || {};

    const hfCls = !hf.ok ? "is-err" : (flags.hotfixUndismissed ? "has-new" : "is-ok");
    const hfTag = !hf.ok
      ? `<span class="tag muted">Unreachable</span>`
      : (flags.hotfixNew
        ? `<span class="tag holy">New Raid Tuning: ${escHtml(hf.latestDate)}</span>`
        : (flags.hotfixNonRaidOnly
          ? `<span class="tag green">Raids Current · ${escHtml(hf.latestDate)} Non-Raid</span>`
          : `<span class="tag green">Current (${escHtml(hf.latestDate || "")})</span>`));
    const hfSources = Array.isArray(hf.sources) && hf.sources.length
      ? `<div class="uh-sources-row">${hf.sources.map(s =>
          s.ok
            ? `<span class="tag green" title="Fetched via ${escHtml(s.method || "fetch")}">✓ ${escHtml(s.name)}: ${escHtml(s.latestDate)}</span>`
            : `<span class="tag muted" title="${escHtml(s.error || "")}">⚠ ${escHtml(s.name)}: ${escHtml(String(s.error || "Failed").slice(0, 40))}</span>`
        ).join("")}</div>`
      : "";
    const structList = (Array.isArray(hf.structuredDigest) ? hf.structuredDigest : [])
      .filter(e => e && e.text && !NOISE_DEV_NOTE_RE.test(String(e.text).trim()));
    const raidMatchPill = hf.ok
      ? (flags.hotfixUnappliedRaidCount > 0
        ? `<span class="tag gold">⚡ ${flags.hotfixUnappliedRaidCount} Unapplied Raid Match${flags.hotfixUnappliedRaidCount === 1 ? "" : "es"}</span>`
        : (flags.hotfixTotalRaidCount > 0
          ? `<span class="tag green">✓ All ${flags.hotfixTotalRaidCount} Raid Matches in Guide</span>`
          : `<span class="tag muted">No New Boss Tuning</span>`))
      : "";
    const checkInGuide = (typeof window.raidHubIsEntryInGuide === "function") ? window.raidHubIsEntryInGuide : null;
    const previewItems = structList.slice().sort((a, b) => {
      const aUn = (a.raidKey && (!checkInGuide || !checkInGuide(a))) ? 1 : 0;
      const bUn = (b.raidKey && (!checkInGuide || !checkInGuide(b))) ? 1 : 0;
      if (bUn !== aUn) return bUn - aUn;
      return String(b.date || "").localeCompare(String(a.date || ""));
    });
    const hfDigest = previewItems.length
      ? `<ul class="uh-digest-list">${previewItems.slice(0, 5).map(e => {
          const catCls = e.category === "raid" ? "fire" : (e.category === "class" ? "shadow" : (e.category === "profession" ? "green" : "accent"));
          const catLbl = e.category === "profession" ? "Prof" : (String(e.category || "gen").charAt(0).toUpperCase() + String(e.category || "gen").slice(1));
          const inGuideBadge = (e.raidKey && checkInGuide && checkInGuide(e))
            ? `<span class="tag green" style="font-size:9px;padding:0 4px;margin-right:4px;">✓ In Guide</span>`
            : "";
          return `<li><span class="tag ${catCls}" style="font-size:9.5px;padding:0 5px;margin-right:4px;">${escHtml(catLbl)}</span>${inGuideBadge}${e.bossLabel ? `<strong style="color:var(--gold);margin-right:4px;">[${escHtml(e.bossLabel)}]</strong>` : ""}${escHtml(decodeEntitiesSafe(e.text))}</li>`;
        }).join("")}</ul>`
      : (Array.isArray(hf.digest) && hf.digest.length
        ? `<ul class="uh-digest-list">${hf.digest.filter(d => !NOISE_DEV_NOTE_RE.test(String(d || "").trim())).map(d => `<li>${escHtml(decodeEntitiesSafe(d))}</li>`).join("")}</ul>`
        : "");
    const hfUrl = safeUrl(hf.latestUrl, "https://foreverchanges.pro/patch-notes");

    const seenBis = (typeof state === "object" && state && state.lastSeenBisStamp) || "";
    const bisCls = !bis.ok ? "is-err" : (flags.bisUndismissed ? "has-new" : "is-ok");
    const bisTag = !bis.ok
      ? `<span class="tag muted">Check Failed</span>`
      : (flags.bisUndismissed ? `<span class="tag holy">Updated!</span>` : `<span class="tag green">Tracked ✓</span>`);
    const bisUrl = safeUrl(bis.url, "https://mythicsim.com/wow-forever/bis");

    const adCls = addon.status === "update-available" || addon.status === "not-installed" ? "has-new" : (addon.status === "up-to-date" ? "is-ok" : "");
    const adTag = addon.status === "update-available"
      ? `<span class="tag holy">v${escHtml(addon.installedVersion || "?")} → v${escHtml(addon.bundledVersion || "2.5.1")}</span>`
      : addon.status === "not-installed"
      ? `<span class="tag holy">Not Installed</span>`
      : addon.status === "up-to-date"
      ? `<span class="tag green">v${escHtml(addon.bundledVersion)} Installed ✓</span>`
      : `<span class="tag muted">Folder Not Linked</span>`;

    const staleCnt = Number(cache.staleCount) || 0;
    const cacheCls = staleCnt > 0 ? "has-new" : "is-ok";
    const oldestStr = cache.oldestFetchedAt ? formatAge(cache.oldestFetchedAt) : "empty";

    mount.innerHTML = `
      <div class="uh-card ${hfCls}">
        <div class="uh-card-head">
          <span class="uh-card-title">🔥 WoW: Forever Hotfixes &amp; Patch Notes ${hfTag} ${raidMatchPill}</span>
          <div class="uh-card-actions">
            <button type="button" class="mini-btn accent" onclick="closeAllModals(); openSite('${escHtml(hfUrl)}')">Patch Notes ↗</button>
            <button type="button" class="mini-btn green" onclick="closeAllModals(); if(typeof openRaidGuidesModal==='function') openRaidGuidesModal({tab:'digest'})">🔥 Digest &amp; Merge</button>
            <button type="button" class="mini-btn purple" onclick="closeAllModals(); if(typeof openRaidGuidesModal==='function') openRaidGuidesModal({tab:'delta'})">⚡ Delta JSON</button>
          </div>
        </div>
        <div class="uh-card-sub">
          ${hf.ok
            ? `Active Raid Guides: <code>${escHtml(hf.currentGuideDate || "")}</code> · Latest Live: <strong>${escHtml(hf.latestLabel || hf.latestDate)}</strong>${hf.cacheInvalidated ? " · <span style='color:var(--gold);'>Item cache auto-flagged for refresh!</span>" : ""}`
            : escHtml(hf.error || "Could not reach ForeverChanges or Blizzard hotfix feeds right now.")}
        </div>
        ${hfSources}
        ${hfDigest}
      </div>

      <div class="uh-card ${bisCls}">
        <div class="uh-card-head">
          <span class="uh-card-title">📊 MythicSim BiS Engine Stamp ${bisTag}</span>
          <div class="uh-card-actions">
            <button type="button" class="mini-btn accent" onclick="closeAllModals(); if(typeof switchMode==='function') switchMode('gearplanner');">Open Gear Planner</button>
            <button type="button" class="mini-btn gold" onclick="closeAllModals(); openSite('${escHtml(bisUrl)}')">Open BiS Page ↗</button>
            ${flags.bisUndismissed ? `<button type="button" class="mini-btn green" onclick="markBisSeenUI()">Mark Current</button>` : ""}
          </div>
        </div>
        <div class="uh-card-sub">
          ${bis.ok
            ? `MythicSim Live: <strong>${escHtml(bis.latestLabel || bis.stamp)}</strong>${seenBis && seenBis !== bis.stamp ? ` · Previous: <code>${escHtml(seenBis)}</code>` : " · Tracked against Gear Planner BiS sources."}`
            : escHtml(bis.error || "Could not read mythicsim.com/wow-forever/bis right now.")}
          ${Array.isArray(bundle.trackedBis) && bundle.trackedBis.length
            ? `<div class="uh-sources-row" style="margin-top:6px;">${bundle.trackedBis.map(tb =>
                tb.ok
                  ? `<span class="tag ${tb.hasUpdate ? "holy" : "green"}" title="${escHtml(tb.url || "")}">${tb.hasUpdate ? "🔔 " : "✓ "}${escHtml(tb.name)}: ${escHtml(tb.hasUpdate ? "Updated!" : (tb.latestLabel || "Current"))}</span>`
                  : `<span class="tag muted" title="${escHtml(tb.error || "")}">⚠ ${escHtml(tb.name)}: Offline</span>`
              ).join("")}</div>`
            : ""}
        </div>
      </div>

      <div class="uh-card ${adCls}">
        <div class="uh-card-head">
          <span class="uh-card-title">🧩 WoWForeverHubSync Companion Addon ${adTag}</span>
          <div class="uh-card-actions">
            ${addon.status === "update-available" || addon.status === "not-installed"
              ? `<button type="button" class="mini-btn gold" onclick="updateAddonFromPopupUI()">Update to v${escHtml(addon.bundledVersion)}</button>`
              : `<button type="button" class="mini-btn" onclick="closeAllModals(); if(typeof openAddonSyncModal==='function') openAddonSyncModal()">Manage Addon</button>`}
          </div>
        </div>
        <div class="uh-card-sub">
          ${addon.status === "update-available"
            ? `v${escHtml(addon.bundledVersion)} adds <strong>live profession skill-rank sync</strong> (fixes stuck 299 Alchemy) and <strong>persistent bank gear snapshots</strong> (<code>/hubext</code> in-game).`
            : addon.status === "up-to-date"
            ? `Synced &amp; current. Remember to <code>/reload</code> once in-game after updating so professions &amp; bank snapshots populate.`
            : `Link your <code>World of Warcraft\\_forever_</code> folder in Addon Manager to enable live sync.`}
        </div>
      </div>

      <div class="uh-card ${cacheCls}">
        <div class="uh-card-head">
          <span class="uh-card-title">🧰 Item Tooltip Cache <span class="tag ${staleCnt > 0 ? "holy" : "green"}">${cache.itemCount || 0} Cached · ${staleCnt} Stale</span></span>
          <div class="uh-card-actions">
            <button type="button" class="mini-btn accent" id="btnUcRefreshItems" onclick="refreshAllTrackedItemsUI(false)">↻ Refresh Items</button>
            <button type="button" class="mini-btn gold" id="btnUcForceRefresh" onclick="refreshAllTrackedItemsUI(true)" title="Re-fetches every tracked item &amp; prunes unused cache entries older than 7 days">Force Re-Fetch All</button>
          </div>
        </div>
        <div class="uh-card-sub">
          Wowhead Forever DB · Auto-refreshes every ${cache.ttlHours || 48}h · Oldest: <strong>${escHtml(oldestStr)}</strong>${cache.lastHotfixDate ? ` · Last hotfix stamp: <code>${escHtml(cache.lastHotfixDate)}</code>` : ""}${cache.lastReason ? ` · ${escHtml(cache.lastReason)}` : ""}.
        </div>
      </div>
    `;
  }

  window.refreshAllTrackedItemsAfterHotfix = async function (hotfixDate) {
    try {
      if (typeof showToast === "function") {
        showToast(`🔄 New hotfix (${hotfixDate}) — refreshing item tooltips & pruning old cache...`);
      }
      const protectedIds = collectAllReferencedItemIds();
      if (window.wowHub && typeof window.wowHub.refreshAllCachedItems === "function") {
        const res = await window.wowHub.refreshAllCachedItems({
          forceAll: false,
          pruneOlderThanDays: 7,
          protectedIds
        });
        if (latestBundle && res && res.info && res.info.ok) {
          latestBundle.cache = res.info;
          renderUpdateCenterModal(latestBundle);
        }
      }
      if (typeof resolveAllCharacterItems === "function") {
        await resolveAllCharacterItems(true, false);
      }
      if (typeof window.glRefreshTooltipsFromCache === "function") {
        await window.glRefreshTooltipsFromCache(false);
      }
    } catch (_) {}
  };

  window.refreshAllTrackedItemsUI = async function (forceAll = false) {
    const btn = document.getElementById("btnUcRefreshItems");
    const forceBtn = document.getElementById("btnUcForceRefresh");
    if (btn) { btn.disabled = true; btn.textContent = forceAll ? "⏳ Re-Fetching..." : "⏳ Refreshing..."; }
    if (forceBtn) { forceBtn.disabled = true; }
    try {
      const protectedIds = collectAllReferencedItemIds();
      let summaryMsg = "✅ Refreshed item tooltips against live Forever DB!";
      if (window.wowHub && typeof window.wowHub.refreshAllCachedItems === "function") {
        const res = await window.wowHub.refreshAllCachedItems({
          forceAll: !!forceAll,
          pruneOlderThanDays: 7,
          protectedIds
        });
        if (res && res.ok) {
          const bits = [`Refreshed ${res.refreshed || 0}`];
          if (res.pruned > 0) bits.push(`pruned ${res.pruned} unused (>7d)`);
          if (res.failed > 0) bits.push(`${res.failed} unreachable`);
          summaryMsg = `✅ Item cache updated: ${bits.join(", ")}!`;
          if (latestBundle && res.info && res.info.ok) {
            latestBundle.cache = res.info;
            renderUpdateCenterModal(latestBundle);
          }
        }
      } else if (forceAll && window.wowHub && typeof window.wowHub.invalidateItemCache === "function") {
        await window.wowHub.invalidateItemCache("Manual force refresh");
      }

      if (typeof resolveAllCharacterItems === "function") {
        await resolveAllCharacterItems(true, false);
      }
      if (typeof window.glRefreshTooltipsFromCache === "function") {
        await window.glRefreshTooltipsFromCache(false);
      }

      if (window.wowHub && typeof window.wowHub.getItemCacheInfo === "function") {
        const info = await window.wowHub.getItemCacheInfo();
        if (latestBundle && info && info.ok) {
          latestBundle.cache = info;
          renderUpdateCenterModal(latestBundle);
        }
      }
      if (typeof showToast === "function") showToast(summaryMsg);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "↻ Refresh Items"; }
      if (forceBtn) { forceBtn.disabled = false; }
    }
  };

  window.markBisSeenUI = function () {
    if (latestBundle) {
      const dis = getDismissed();
      if (latestBundle.bis && latestBundle.bis.stamp && typeof state === "object" && state) {
        state.lastSeenBisStamp = latestBundle.bis.stamp;
        dis.bisStamp = latestBundle.bis.stamp;
      }
      if (Array.isArray(latestBundle.trackedBis)) {
        latestBundle.trackedBis.forEach(t => {
          if (t && t.hasUpdate) {
            const key = String(t.id || t.url || t.name || "");
            if (key) dis.trackedBisStamps[key] = String(t.latestStamp || t.latestDate || "1");
          }
        });
      }
      persistState();
      renderTopUpdatesPill(latestBundle);
      renderUpdateCenterModal(latestBundle);
      if (typeof showToast === "function") showToast("✓ Marked current BiS source stamps as seen.");
    }
  };

  window.updateAddonFromPopupUI = async function () {
    if (typeof window.installWowSyncAddonUI === "function") {
      await window.installWowSyncAddonUI();
    }
    if (window.wowHub && typeof window.wowHub.getAddonStatus === "function") {
      const dir = (typeof state === "object" && state && state.wowForeverDir) || "";
      const st = await window.wowHub.getAddonStatus(dir);
      if (latestBundle && st && st.ok) {
        latestBundle.addon = st;
        renderTopUpdatesPill(latestBundle);
        renderUpdateCenterModal(latestBundle);
      }
    }
  };

  window.dismissCurrentUpdatesUI = function () {
    if (latestBundle) {
      const dis = getDismissed();
      if (latestBundle.hotfixes && latestBundle.hotfixes.ok && latestBundle.hotfixes.hasUpdate) {
        dis.hotfixDate = latestBundle.hotfixes.latestDate || dis.hotfixDate;
      }
      if (latestBundle.bis && latestBundle.bis.ok && latestBundle.bis.stamp) {
        dis.bisStamp = latestBundle.bis.stamp;
        if (typeof state === "object" && state) state.lastSeenBisStamp = latestBundle.bis.stamp;
      }
      if (Array.isArray(latestBundle.trackedBis)) {
        latestBundle.trackedBis.forEach(t => {
          if (t && t.hasUpdate) {
            const key = String(t.id || t.url || t.name || "");
            if (key) dis.trackedBisStamps[key] = String(t.latestStamp || t.latestDate || "1");
          }
        });
      }
      if (latestBundle.addon && latestBundle.addon.status === "update-available") {
        dis.addonVer = latestBundle.addon.bundledVersion || dis.addonVer;
      }
      persistState();
      renderTopUpdatesPill(latestBundle);
      renderUpdateCenterModal(latestBundle);
    }
    if (typeof closeAllModals === "function") closeAllModals();
    if (typeof showToast === "function") showToast("Updates dismissed until a newer release lands.");
  };

  window.ucRefreshHotfixSyncUI = function () {
    if (!latestBundle) return;
    renderTopUpdatesPill(latestBundle);
    if (document.getElementById("updateCenterModal")?.classList.contains("open")) {
      renderUpdateCenterModal(latestBundle);
    }
  };

  window.openUpdateCenterModal = function (runCheckIfEmpty = false) {
    ensureUpdatesDom();
    renderUpdateCenterModal(latestBundle);
    if (typeof openModal === "function") openModal("updateCenterModal");
    if (runCheckIfEmpty || !latestBundle) {
      window.runFullUpdateCheckUI(false, false);
    }
  };

  window.runFullUpdateCheckUI = async function (isLaunchAuto = false, forceShowModal = false) {
    ensureUpdatesDom();
    if (isCheckingNow) return latestBundle;
    if (!window.wowHub || typeof window.wowHub.checkAllUpdates !== "function") return null;
    isCheckingNow = true;

    const btn = document.getElementById("btnUcCheckNow");
    const pill = document.getElementById("updatesStatusBtn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Checking..."; }
    if (pill && !latestBundle) pill.textContent = "⏳ Updates...";

    try {
      const wowDir = (typeof state === "object" && state && state.wowForeverDir) || "";
      const trackedSources = (typeof window.glGetTrackedSourcesForCheck === "function")
        ? window.glGetTrackedSourcesForCheck()
        : [];
      const res = await window.wowHub.checkAllUpdates({ wowDir, trackedSources });
      if (res && res.ok) {
        latestBundle = res;

        if (res.bis && res.bis.ok && res.bis.stamp && typeof state === "object" && state && !state.lastSeenBisStamp) {
          state.lastSeenBisStamp = res.bis.stamp;
          persistState();
        }

        if (typeof window.setLatestHotfixResult === "function" && res.hotfixes) {
          window.setLatestHotfixResult(res.hotfixes);
        }

        if (typeof window.glApplyTrackedBisCheckResults === "function" && Array.isArray(res.trackedBis)) {
          window.glApplyTrackedBisCheckResults(res.trackedBis);
        }

        if (res.hotfixes && res.hotfixes.cacheInvalidated) {
          window.refreshAllTrackedItemsAfterHotfix(res.hotfixes.latestDate);
        }

        renderTopUpdatesPill(res);
        renderUpdateCenterModal(res);

        const flags = evaluateUpdateFlags(res);
        const modalAlreadyOpen = !!document.querySelector(".modal-backdrop.open");
        if (forceShowModal || (isLaunchAuto && flags.totalUndismissed > 0 && !modalAlreadyOpen)) {
          if (typeof openModal === "function") openModal("updateCenterModal");
        }
      }
      return res;
    } catch (_) {
      return null;
    } finally {
      isCheckingNow = false;
      if (btn) { btn.disabled = false; btn.textContent = "↻ Check Now"; }
    }
  };

  function isWowheadTooltipVisible() {
    const tips = document.querySelectorAll(".wowhead-tooltip");
    for (const el of tips) {
      const st = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (st.display !== "none" && st.visibility !== "hidden" && Number(st.opacity) > 0.1 && rect.width > 40 && rect.height > 20) {
        return true;
      }
    }
    return false;
  }

  function extractItemFromLinkEl(el) {
    if (!el || !el.getAttribute) return null;
    const raw = (el.getAttribute("data-wowhead") || "") + " " + (el.getAttribute("href") || "");
    const idM = raw.match(/item=(\d{2,7})/i);
    if (!idM) return null;
    const enchM = raw.match(/ench=(\d{1,6})/i);
    return { itemId: Number(idM[1]), enchId: enchM ? enchM[1] : "" };
  }

  function positionTooltip(x, y) {
    const tip = document.getElementById("whFallbackTooltip");
    if (!tip) return;
    const pad = 16;
    const w = tip.offsetWidth || 260;
    const h = tip.offsetHeight || 160;
    let left = x + pad;
    let top = y + pad;
    if (left + w > window.innerWidth - 12) left = Math.max(12, x - w - pad);
    if (top + h > window.innerHeight - 12) top = Math.max(12, y - h - pad);
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function hideFallbackTooltip() {
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
    activeHoverAnchor = null;
    const tip = document.getElementById("whFallbackTooltip");
    if (tip) tip.classList.remove("show");
  }

  async function showFallbackTooltipFor(anchorEl, itemId, enchId) {
    if (!anchorEl || activeHoverAnchor !== anchorEl) return;
    if (isWowheadTooltipVisible()) return;
    if (!window.wowHub || typeof window.wowHub.getCachedItem !== "function") return;

    const tip = document.getElementById("whFallbackTooltip");
    if (!tip) return;

    const res = await window.wowHub.getCachedItem(itemId, enchId || "", true);
    if (activeHoverAnchor !== anchorEl || isWowheadTooltipVisible()) return;
    if (!res || !res.ok || !res.item || !res.item.name) return;

    const it = res.item;
    const q = it.quality != null ? Number(it.quality) : 1;
    const lines = Array.isArray(it.tooltipLines) && it.tooltipLines.length > 0
      ? it.tooltipLines
      : [
          it.ilvl ? { text: `Item Level ${it.ilvl}`, kind: "ilvl" } : null,
          it.slot ? { text: it.slot, kind: "slot" } : null,
          ...(Array.isArray(it.stats) ? it.stats.map(s => ({ text: s, kind: /^(Equip:|Use:)/i.test(s) ? "effect" : "stat" })) : [])
        ].filter(Boolean);

    const enchHtml = it.enchantText && !/^Enchant\s*#\d+$/i.test(it.enchantText)
      ? `<div class="wht-line enchant">✦ ${escHtml(it.enchantText)}</div>`
      : "";
    const ageLabel = it.fetchedAt ? (it.stale ? `Stale · ${formatAge(it.fetchedAt)}` : `Cached ${formatAge(it.fetchedAt)}`) : "Live Forever DB";

    tip.innerHTML = `
      <div class="wht-name q-${q}">${escHtml(it.name)}</div>
      ${lines.map(l => `<div class="wht-line ${escHtml(l.kind || "meta")}">${escHtml(l.text)}</div>`).join("")}
      ${enchHtml}
      <div class="wht-foot">
        <span>Forever DB (${escHtml(ageLabel)})</span>
        <span>ID ${it.id}</span>
      </div>
    `;
    tip.classList.add("show");
    positionTooltip(lastMouseX, lastMouseY);
  }

  function wireFallbackTooltips() {
    document.addEventListener("mouseover", ev => {
      const target = ev.target && ev.target.closest ? ev.target.closest('a[data-wowhead*="item="], a[href*="/item="]') : null;
      if (!target) return;
      const parsed = extractItemFromLinkEl(target);
      if (!parsed) return;
      if (target === activeHoverAnchor) return;
      hideFallbackTooltip();
      activeHoverAnchor = target;
      lastMouseX = ev.clientX;
      lastMouseY = ev.clientY;
      tooltipTimer = setTimeout(() => {
        showFallbackTooltipFor(target, parsed.itemId, parsed.enchId);
      }, 260);
    });

    document.addEventListener("mousemove", ev => {
      lastMouseX = ev.clientX;
      lastMouseY = ev.clientY;
      const tip = document.getElementById("whFallbackTooltip");
      if (tip && tip.classList.contains("show")) {
        if (isWowheadTooltipVisible()) {
          hideFallbackTooltip();
        } else {
          positionTooltip(ev.clientX, ev.clientY);
        }
      }
    });

    document.addEventListener("mouseout", ev => {
      if (!activeHoverAnchor) return;
      const related = ev.relatedTarget;
      if (!related || !activeHoverAnchor.contains(related)) {
        hideFallbackTooltip();
      }
    });

    document.addEventListener("scroll", hideFallbackTooltip, true);
    document.addEventListener("mousedown", hideFallbackTooltip);
  }

  function bootUpdatesHub() {
    ensureUpdatesDom();
    wireFallbackTooltips();
    setTimeout(() => {
      window.runFullUpdateCheckUI(true, false);
    }, 2600);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootUpdatesHub);
  } else {
    bootUpdatesHub();
  }
})();
