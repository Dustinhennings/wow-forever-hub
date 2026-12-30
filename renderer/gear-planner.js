// ==============================================================================
// Unified Gear Planner Shell (v1.19.0)
// • Merges Upgrade Route + Gear Lists into 1 sidebar tab: 🎯 Gear Planner
// • 4 Sub-Tabs: Endgame BiS | Pre-BiS & Route | Leveling | Auto-Sim
// • Smart Auto-Landing: Lv < 55 opens Leveling; Lv 55+ opens last sub-tab / BiS
// • Intercepts switchMode('route' | 'gearlists' | 'leveling' | 'sim' | 'gearplanner')
//   so every legacy button across the app routes seamlessly without editing app.js!
// ==============================================================================
(function () {
  const SUBTABS = ["bis", "route", "leveling", "sim"];
  let activeSubTab = "bis";
  let lastAutoCharKey = "";

  function getActiveCharLevelSafe() {
    const am = (typeof state === "object" && state && state.altMeta) || {};
    if (am.level && Number(am.level) > 0) return Number(am.level);
    const rc = String((state && state.character && state.character.raceClass) || "");
    const m = rc.match(/level\s*(\d+)/i) || rc.match(/\((\d{1,2})\)/);
    return m ? parseInt(m[1], 10) : 60;
  }

  function getActiveCharNameSafe() {
    return (typeof state === "object" && state && state.character && state.character.name) || "Character";
  }

  function getSavedSubTabForChar() {
    if (typeof state !== "object" || !state) return null;
    if (!state.gpSubTabByChar || typeof state.gpSubTabByChar !== "object") state.gpSubTabByChar = {};
    const key = state.activeCharKey || getActiveCharNameSafe();
    return SUBTABS.includes(state.gpSubTabByChar[key]) ? state.gpSubTabByChar[key] : null;
  }

  function saveSubTabForChar(sub) {
    if (typeof state !== "object" || !state) return;
    if (!state.gpSubTabByChar || typeof state.gpSubTabByChar !== "object") state.gpSubTabByChar = {};
    const key = state.activeCharKey || getActiveCharNameSafe();
    state.gpSubTabByChar[key] = sub;
    if (typeof scheduleSave === "function") scheduleSave();
  }

  function ensureGearPlannerMounted() {
    // 1. Mount single unified sidebar item (#nav-gearplanner) right where #nav-route lives
    const navRoute = document.getElementById("nav-route");
    const navGl = document.getElementById("nav-gearlists");
    if (!document.getElementById("nav-gearplanner") && navRoute && navRoute.parentNode) {
      const btn = document.createElement("button");
      btn.className = "side-item";
      btn.id = "nav-gearplanner";
      btn.setAttribute("onclick", "switchMode('gearplanner')");
      btn.innerHTML = `<span class="side-item-left"><span>🎯</span><span class="side-item-label">Gear Planner</span></span><span class="side-badge" id="badge-gearplanner">BiS</span>`;
      navRoute.parentNode.insertBefore(btn, navRoute);
    }
    if (navRoute) navRoute.classList.add("gp-hidden-legacy");
    if (navGl) navGl.classList.add("gp-hidden-legacy");

    // 2. Mount unified panel (#panel-gearplanner)
    let panel = document.getElementById("panel-gearplanner");
    if (!panel) {
      const mainStage = document.querySelector("main.main-stage");
      const panelRoute = document.getElementById("panel-route");
      if (!mainStage) return;
      panel = document.createElement("section");
      panel.className = "local-panel";
      panel.id = "panel-gearplanner";
      panel.innerHTML = `
        <div class="panel-inner">
          <div class="gp-header-strip">
            <div class="gp-title-wrap">
              <span class="gp-title">🎯 Gear Planner</span>
              <span class="tag gold" id="gpCharTag">Lv 60</span>
            </div>
            <div class="gp-subtabs">
              <button type="button" class="gp-subtab bis" id="gpTab-bis" onclick="gpSelectSubTab('bis')">🏆 Endgame BiS</button>
              <button type="button" class="gp-subtab route" id="gpTab-route" onclick="gpSelectSubTab('route')">🗺️ Pre-BiS &amp; Route</button>
              <button type="button" class="gp-subtab leveling" id="gpTab-leveling" onclick="gpSelectSubTab('leveling')">🌱 Leveling</button>
              <button type="button" class="gp-subtab sim" id="gpTab-sim" onclick="gpSelectSubTab('sim')">⚡ Auto-Sim</button>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <button type="button" class="mini-btn accent" onclick="if(typeof openUpdateCenterModal==='function') openUpdateCenterModal(false)" title="Check hotfixes, BiS updates &amp; item cache">↻ Check Updates</button>
            </div>
          </div>
          <div class="gp-pane" id="gp-pane-bis"><div id="gearListsPanelMount"></div></div>
          <div class="gp-pane" id="gp-pane-route"></div>
          <div class="gp-pane" id="gp-pane-sim"></div>
        </div>
      `;
      if (panelRoute && panelRoute.parentNode === mainStage) {
        mainStage.insertBefore(panel, panelRoute);
      } else {
        mainStage.appendChild(panel);
      }
    }

    // 3. Move #gearListsPanelMount cleanly into #gp-pane-bis (removing duplicate if standalone booted first)
    const paneBis = document.getElementById("gp-pane-bis");
    const legacyGlPanel = document.getElementById("panel-gearlists");
    if (legacyGlPanel && paneBis) {
      const existingMount = legacyGlPanel.querySelector("#gearListsPanelMount");
      const gpMount = paneBis.querySelector("#gearListsPanelMount");
      if (existingMount && gpMount && existingMount !== gpMount) {
        paneBis.replaceChild(existingMount, gpMount);
      }
      legacyGlPanel.classList.add("gp-hidden-legacy");
    }

    // 4. Host live #panel-route directly inside #gp-pane-route so ALL route-hub/app.js IDs keep working!
    const paneRoute = document.getElementById("gp-pane-route");
    const panelRoute = document.getElementById("panel-route");
    if (paneRoute && panelRoute && panelRoute.parentNode !== paneRoute) {
      paneRoute.appendChild(panelRoute);
    }

    renderSimPane();
  }

  function renderSimPane() {
    const mount = document.getElementById("gp-pane-sim");
    if (!mount) return;
    if (typeof window.renderSimHubPane === "function") {
      window.renderSimHubPane(mount);
      return;
    }
    const ch = (typeof state === "object" && state && state.character) || {};
    const bagCnt = Array.isArray(ch.bagItems) ? ch.bagItems.length : 0;
    const bankCnt = Array.isArray(ch.bankItems) ? ch.bankItems.length : 0;
    const setCount = Object.keys(ch.setMeta || {}).length || Object.keys(ch.loadouts || {}).length;

    mount.innerHTML = `
      <div class="card">
        <div class="card-head">
          <h2>⚡ Auto-Sim Launchpad <span class="tag shadow">Phase 3 Full Runner Coming Next</span></h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="bar-btn gold" onclick="if(typeof launchMythicSimWithCopy==='function') launchMythicSimWithCopy()">📊 Launch MythicSim (Auto-Copy)</button>
            <button type="button" class="bar-btn green" onclick="if(typeof pullRouteFromMythicSimTab==='function') { gpSelectSubTab('route'); pullRouteFromMythicSimTab(); }">⚡ Pull Open MythicSim Tab</button>
          </div>
        </div>
        <div class="card-body">
          <div class="gp-sim-grid">
            <div class="gp-sim-card">
              <h3>Equipped &amp; Swap Pool</h3>
              <p><strong>${setCount}</strong> gear set(s) · <strong>${bagCnt}</strong> bag swap item(s) · <strong>${bankCnt}</strong> banked equippable item(s) synced via <code>WoWForeverHubSync</code>.</p>
              <button type="button" class="mini-btn accent" onclick="if(typeof syncFromWowNowUI==='function') syncFromWowNowUI()">🔄 Sync Latest Gear</button>
            </div>
            <div class="gp-sim-card">
              <h3>Best Gear (Bag / Bank Check)</h3>
              <p>Use MythicSim's <strong>Best Gear</strong> to test bag/bank drops against your active set with full 10,000-iteration Rust math — Phase 3 automates this silently inside this panel.</p>
              <button type="button" class="mini-btn gold" onclick="openSite('https://mythicsim.com/wow-forever/sim')">Open MythicSim ↗</button>
            </div>
            <div class="gp-sim-card">
              <h3>Droptimizer &amp; Local Stat Check</h3>
              <p>Run Droptimizer for Pre-BiS &amp; Tier 1 upgrades, then pull results directly into <strong>Pre-BiS &amp; Route</strong>. Phase 3 adds automated background Droptimizer + instant local stat-weight deltas.</p>
              <button type="button" class="mini-btn purple" onclick="openSite('https://mythicsim.com/wow-forever/bis')">Browse MythicSim BiS ↗</button>
            </div>
          </div>
          <div style="font-size:12px;color:var(--muted);line-height:1.5;">
            Right now you can already skip Gemini when pulling results: click <strong>Launch MythicSim (Auto-Copy)</strong> → run Droptimizer → click <strong>⚡ Pull Open MythicSim Tab</strong> to drop ranked upgrades straight into <strong>Pre-BiS &amp; Route</strong>.
          </div>
        </div>
      </div>
    `;
  }

  function updateSidebarBadge() {
    const badge = document.getElementById("badge-gearplanner");
    if (!badge) return;
    const lvl = getActiveCharLevelSafe();
    const charTag = document.getElementById("gpCharTag");
    if (charTag) charTag.textContent = `${getActiveCharNameSafe()} · Lv ${lvl}`;

    if (lvl < 55) {
      const routeBadge = document.getElementById("badge-route");
      badge.textContent = (routeBadge && routeBadge.textContent) ? routeBadge.textContent : `Lv ${lvl}`;
      return;
    }
    if (typeof window.glGetProgressSummary === "function") {
      const p = window.glGetProgressSummary();
      badge.textContent = p.total > 0 ? `${p.obtained}/${p.total} BiS` : "BiS";
    }
  }
  window.gpUpdateSidebarBadge = updateSidebarBadge;

  function applySubTabVisuals(sub) {
    activeSubTab = SUBTABS.includes(sub) ? sub : "bis";
    SUBTABS.forEach(k => {
      const btn = document.getElementById(`gpTab-${k}`);
      if (btn) btn.classList.toggle("active", k === activeSubTab);
    });
    const pBis = document.getElementById("gp-pane-bis");
    const pRoute = document.getElementById("gp-pane-route");
    const pSim = document.getElementById("gp-pane-sim");
    if (pBis) pBis.classList.toggle("active", activeSubTab === "bis");
    if (pRoute) pRoute.classList.toggle("active", activeSubTab === "route" || activeSubTab === "leveling");
    if (pSim) pSim.classList.toggle("active", activeSubTab === "sim");

    if (activeSubTab === "bis") {
      if (typeof window.renderGearListsTab === "function") window.renderGearListsTab();
    } else if (activeSubTab === "route") {
      const curOv = state && state.upgradeRoutes && state.upgradeRoutes.modeOverride;
      if (curOv !== "endgame" && typeof window.setRouteModeOverride === "function") window.setRouteModeOverride("endgame");
      else if (typeof window.renderUpgradeRoute === "function") window.renderUpgradeRoute();
    } else if (activeSubTab === "leveling") {
      const curOv = state && state.upgradeRoutes && state.upgradeRoutes.modeOverride;
      if (curOv !== "leveling" && typeof window.setRouteModeOverride === "function") window.setRouteModeOverride("leveling");
      else if (typeof window.renderUpgradeRoute === "function") window.renderUpgradeRoute();
    } else if (activeSubTab === "sim") {
      renderSimPane();
    }
    updateSidebarBadge();
  }

  window.gpSelectSubTab = function (sub) {
    saveSubTabForChar(sub);
    applySubTabVisuals(sub);
  };

  function resolveInitialSubTabForActiveChar() {
    const saved = getSavedSubTabForChar();
    if (saved) return saved;
    return getActiveCharLevelSafe() < 55 ? "leveling" : "bis";
  }

  function installUnifiedNavigation() {
    ensureGearPlannerMounted();

    // Hook switchMode cleanly so "route", "gearlists", "leveling", "sim", and "gearplanner" ALL land inside Gear Planner!
    if (typeof window.switchMode === "function" && !window.switchMode._gpUnified) {
      const origSwitchMode = window.switchMode;
      const wrapped = function (mode) {
        ensureGearPlannerMounted();
        const gpNav = document.getElementById("nav-gearplanner");
        const gpPanel = document.getElementById("panel-gearplanner");
        const isGpRoute = ["gearplanner", "gearlists", "route", "leveling", "sim"].includes(mode);

        if (isGpRoute) {
          document.querySelectorAll(".side-item").forEach(el => el.classList.remove("active"));
          document.querySelectorAll(".local-panel").forEach(el => el.classList.remove("active"));
          if (gpNav) gpNav.classList.add("active");
          if (gpPanel) gpPanel.classList.add("active");

          const wv = document.getElementById("webViewport");
          if (wv) wv.style.display = "none";
          const tb = document.getElementById("browserTabBar");
          if (tb) tb.style.display = "none";
          if (window.wowHub && window.wowHub.setWebVisible) window.wowHub.setWebVisible(false);

          let targetSub = activeSubTab;
          if (mode === "gearlists") targetSub = "bis";
          else if (mode === "route") {
            targetSub = getActiveCharLevelSafe() < 55 && activeSubTab === "leveling" ? "leveling" : "route";
          } else if (mode === "leveling") targetSub = "leveling";
          else if (mode === "sim") targetSub = "sim";
          else targetSub = resolveInitialSubTabForActiveChar();

          if (typeof state === "object" && state) {
            state.activeMode = "gearplanner";
          }
          saveSubTabForChar(targetSub);
          applySubTabVisuals(targetSub);
          return;
        }

        if (gpNav) gpNav.classList.remove("active");
        if (gpPanel) gpPanel.classList.remove("active");
        return origSwitchMode.apply(this, arguments);
      };
      wrapped._gpUnified = true;
      window.switchMode = wrapped;
    }

    // Hook switchCharacter so Lv < 55 alts auto-land on Leveling and Lv 60s land on Endgame BiS / saved tab!
    if (typeof window.switchCharacter === "function" && !window.switchCharacter._gpUnified) {
      const origSwitchChar = window.switchCharacter;
      const wrappedChar = function () {
        const out = origSwitchChar.apply(this, arguments);
        setTimeout(() => {
          const curKey = (state && state.activeCharKey) || getActiveCharNameSafe();
          if (curKey !== lastAutoCharKey) {
            lastAutoCharKey = curKey;
            const nextSub = resolveInitialSubTabForActiveChar();
            if (document.getElementById("panel-gearplanner")?.classList.contains("active")) {
              applySubTabVisuals(nextSub);
            } else {
              activeSubTab = nextSub;
              updateSidebarBadge();
            }
          }
        }, 60);
        return out;
      };
      wrappedChar._gpUnified = true;
      window.switchCharacter = wrappedChar;
    }

    // Sync sub-tab highlight if user clicks route-hub's inner Leveling / Endgame toggle
    if (typeof window.setRouteModeOverride === "function" && !window.setRouteModeOverride._gpSynced) {
      const origOverride = window.setRouteModeOverride;
      const wrappedOv = function (modeVal) {
        const out = origOverride.apply(this, arguments);
        if (activeSubTab === "route" || activeSubTab === "leveling") {
          const effective = modeVal === "leveling" ? "leveling" : (modeVal === "endgame" ? "route" : (getActiveCharLevelSafe() < 55 ? "leveling" : "route"));
          activeSubTab = effective;
          SUBTABS.forEach(k => {
            const btn = document.getElementById(`gpTab-${k}`);
            if (btn) btn.classList.toggle("active", k === activeSubTab);
          });
        }
        return out;
      };
      wrappedOv._gpSynced = true;
      window.setRouteModeOverride = wrappedOv;
    }
  }

  function bootGearPlanner() {
    installUnifiedNavigation();
    activeSubTab = resolveInitialSubTabForActiveChar();
    updateSidebarBadge();
    setTimeout(() => {
      installUnifiedNavigation();
      activeSubTab = resolveInitialSubTabForActiveChar();
      lastAutoCharKey = (state && state.activeCharKey) || getActiveCharNameSafe();
      updateSidebarBadge();
      if (typeof state === "object" && state && ["gearplanner", "gearlists", "route"].includes(state.activeMode)) {
        if (typeof window.switchMode === "function") window.switchMode(state.activeMode === "route" ? "route" : "gearplanner");
      }
    }, 620);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootGearPlanner);
  else bootGearPlanner();
})();
