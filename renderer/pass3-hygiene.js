// ==============================================================================
// WoW: Forever Companion Hub — Pass 3 Alt Hygiene, Macro Editor & Themes (v1.26.0)
// • Full Macro Editor (inline Edit + spec filter pills + live 255-char counter
//   on cards & modal + class-aware Macro Library header) + Waypoint Edit
// • Class-aware Professions tab (shows actual synced professions on non-Alchemist
//   alts & collapses 0/68 Alchemy tracker behind a 1-click reference toggle)
// • Class-aware Raid Prep Hub boss card labels (Priest vs non-Priest alts)
// • Top-bar Theme Preset Switcher (Obsidian | Carbon High-Contrast | Azeroth Gold)
// ==============================================================================
(function () {
  const MAX_WOW_MACRO_CHARS = 255;
  const THEMES = [
    { id: "obsidian", label: "Obsidian" },
    { id: "carbon", label: "Carbon HC" },
    { id: "azeroth", label: "Azeroth Gold" }
  ];

  let activeTheme = "obsidian";
  let macroSpecFilter = "all"; // all | primary | offspec | shared
  let editingMacroId = null;
  let editingWayId = null;
  let showAlchemyOnAltByChar = {};

  try {
    const savedTheme = localStorage.getItem("wowhub_theme_preset");
    if (THEMES.some(t => t.id === savedTheme)) activeTheme = savedTheme;
  } catch (_) {}

  function escP3(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getActiveClassTitle() {
    const am = (typeof state === "object" && state && state.altMeta) || {};
    if (am.className && String(am.className).trim()) return String(am.className).trim();
    const rc = String((typeof state === "object" && state && state.character && state.character.raceClass) || "");
    const m = rc.match(/\b(Priest|Warrior|Rogue|Mage|Warlock|Hunter|Paladin|Shaman|Druid)\b/i);
    return m ? (m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase()) : "Priest";
  }

  function getActiveCharKeyP3() {
    if (typeof state !== "object" || !state) return "default";
    return String(state.activeCharKey || (state.character && state.character.name) || "default");
  }

  function isPriestActive() {
    return getActiveClassTitle().toLowerCase() === "priest";
  }

  // ---------------------------------------------------------------------------
  // 1. Theme Preset Switcher (Obsidian | Carbon HC | Azeroth Gold)
  // ---------------------------------------------------------------------------
  function applyThemePreset(themeId) {
    const valid = THEMES.find(t => t.id === themeId) || THEMES[0];
    activeTheme = valid.id;
    document.body.classList.remove("theme-carbon", "theme-azeroth");
    if (activeTheme === "carbon") document.body.classList.add("theme-carbon");
    else if (activeTheme === "azeroth") document.body.classList.add("theme-azeroth");

    try { localStorage.setItem("wowhub_theme_preset", activeTheme); } catch (_) {}

    const lbl = document.getElementById("p3ThemeLabel");
    if (lbl) lbl.textContent = valid.label;
  }

  function mountThemeSwitcher() {
    if (document.getElementById("p3ThemeBtn")) return;
    const statusRight = document.querySelector(".status-right");
    if (!statusRight) return;
    const folderBtn = statusRight.querySelector("button[onclick*='openAppFolder']");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "p3ThemeBtn";
    btn.className = "p3-theme-btn";
    btn.title = "Cycle visual theme preset (Obsidian / Carbon High-Contrast / Azeroth Gold)";
    btn.innerHTML = `<span class="p3-theme-dot"></span><span id="p3ThemeLabel">Obsidian</span>`;
    btn.onclick = () => {
      const idx = THEMES.findIndex(t => t.id === activeTheme);
      const next = THEMES[(idx + 1) % THEMES.length];
      applyThemePreset(next.id);
      if (typeof showToast === "function") showToast(`🎨 Theme switched to ${next.label}`);
    };
    if (folderBtn && folderBtn.parentNode === statusRight) {
      statusRight.insertBefore(btn, folderBtn);
    } else {
      statusRight.appendChild(btn);
    }
    applyThemePreset(activeTheme);
  }

  // ---------------------------------------------------------------------------
  // 2. Macro Editor, Spec Filters, 255-Char Counter & Waypoint Editor
  // ---------------------------------------------------------------------------
  function charCountClass(len) {
    if (len > MAX_WOW_MACRO_CHARS) return "over";
    if (len >= 220) return "near";
    return "ok";
  }

  function updateModalMacroCounter() {
    const ta = document.getElementById("mCode");
    if (!ta) return;
    let row = document.getElementById("p3MacroModalCounterRow");
    if (!row) {
      row = document.createElement("div");
      row.id = "p3MacroModalCounterRow";
      row.className = "p3-modal-counter-row";
      row.innerHTML = `<span>WoW macro cap: 255 characters</span><span id="p3MacroModalCounterPill" class="p3-macro-char-pill ok">0 / 255</span>`;
      ta.insertAdjacentElement("afterend", row);
    }
    const len = (ta.value || "").length;
    const pill = document.getElementById("p3MacroModalCounterPill");
    if (pill) {
      pill.className = `p3-macro-char-pill ${charCountClass(len)}`;
      pill.textContent = len > MAX_WOW_MACRO_CHARS ? `${len} / 255 OVER LIMIT` : `${len} / 255`;
    }
  }

  function ensureMacroModalCounterWired() {
    const ta = document.getElementById("mCode");
    if (ta && ta.dataset.p3CounterWired !== "1") {
      ta.dataset.p3CounterWired = "1";
      ta.addEventListener("input", updateModalMacroCounter);
    }
  }

  function normalizeSpecBucket(specStr) {
    const s = String(specStr || "").toLowerCase();
    if (s === "shared" || s === "utility" || s === "all") return "shared";
    if (s === "shadow" || s === "off-spec" || s === "offspec" || s === "fury" || s === "assassination") return "offspec";
    return "primary";
  }

  function ensureMacroSpecDropdownOptions() {
    const sel = document.getElementById("mSpec");
    if (!sel) return;
    const isPriest = isPriestActive();
    const curVal = sel.value || (isPriest ? "Holy" : "Primary");
    const opts = isPriest
      ? ["Holy", "Shadow", "Shared"]
      : ["Primary", "Off-Spec", "Shared", "Holy", "Shadow"];
    sel.innerHTML = opts.map(o => `<option value="${escP3(o)}">${escP3(o)}</option>`).join("");
    if (opts.includes(curVal)) sel.value = curVal;
  }

  window.p3SetMacroSpecFilter = function (f) {
    macroSpecFilter = f || "all";
    if (typeof window.renderMacrosTab === "function") window.renderMacrosTab();
  };

  window.p3OpenEditMacroModal = function (id) {
    if (typeof state !== "object" || !state || !Array.isArray(state.macros)) return;
    const m = state.macros.find(x => x && x.id === id);
    if (!m) return;
    editingMacroId = id;
    ensureMacroSpecDropdownOptions();
    ensureMacroModalCounterWired();
    const hdr = document.querySelector("#macroModal .modal-head h3");
    if (hdr) hdr.textContent = "✏️ Edit Macro";
    const subBtn = document.querySelector("#macroModal button[type='submit']");
    if (subBtn) subBtn.textContent = "Save Changes";
    const titleEl = document.getElementById("mTitle");
    const specEl = document.getElementById("mSpec");
    const codeEl = document.getElementById("mCode");
    if (titleEl) titleEl.value = m.title || "";
    if (specEl) {
      if (![...specEl.options].some(o => o.value === m.spec) && m.spec) {
        const opt = document.createElement("option");
        opt.value = m.spec;
        opt.textContent = m.spec;
        specEl.appendChild(opt);
      }
      specEl.value = m.spec || "Shared";
    }
    if (codeEl) codeEl.value = m.code || "";
    updateModalMacroCounter();
    if (typeof openModal === "function") openModal("macroModal");
  };

  window.p3OpenEditWayModal = function (id) {
    if (typeof state !== "object" || !state || !Array.isArray(state.waypoints)) return;
    const w = state.waypoints.find(x => x && x.id === id);
    if (!w) return;
    editingWayId = id;
    const hdr = document.querySelector("#wayModal .modal-head h3");
    if (hdr) hdr.textContent = "✏️ Edit TomTom Waypoint";
    const subBtn = document.querySelector("#wayModal button[type='submit']");
    if (subBtn) subBtn.textContent = "Save Changes";
    const lblEl = document.getElementById("wayLabelInput");
    const cmdEl = document.getElementById("wayCmdInput");
    if (lblEl) lblEl.value = w.label || "";
    if (cmdEl) cmdEl.value = w.cmd || "";
    if (typeof openModal === "function") openModal("wayModal");
  };

  function installMacroAndWayOverrides() {
    if (window._p3MacrosInstalled) return;
    window._p3MacrosInstalled = true;

    window.openAddMacroModal = function () {
      editingMacroId = null;
      ensureMacroSpecDropdownOptions();
      ensureMacroModalCounterWired();
      const hdr = document.querySelector("#macroModal .modal-head h3");
      if (hdr) hdr.textContent = "⚡ Add Custom Macro";
      const subBtn = document.querySelector("#macroModal button[type='submit']");
      if (subBtn) subBtn.textContent = "Save Macro";
      const t = document.getElementById("mTitle");
      const c = document.getElementById("mCode");
      if (t) t.value = "";
      if (c) c.value = "";
      updateModalMacroCounter();
      if (typeof openModal === "function") openModal("macroModal");
    };

    window.saveNewMacro = function (e) {
      e.preventDefault();
      if (typeof state !== "object" || !state) return;
      if (!Array.isArray(state.macros)) state.macros = [];
      const title = (document.getElementById("mTitle")?.value || "").trim();
      const spec = document.getElementById("mSpec")?.value || "Shared";
      const code = (document.getElementById("mCode")?.value || "").trim();
      if (!title || !code) return;

      if (editingMacroId) {
        const existing = state.macros.find(m => m && m.id === editingMacroId);
        if (existing) {
          existing.title = title;
          existing.spec = spec;
          existing.code = code;
        }
        editingMacroId = null;
        if (typeof closeAllModals === "function") closeAllModals();
        window.renderMacrosTab();
        if (typeof scheduleSave === "function") scheduleSave();
        if (typeof showToast === "function") showToast(`✅ Updated "${title}"!`);
      } else {
        state.macros.unshift({ id: "m_" + Date.now(), title, spec, code });
        e.target.reset();
        if (typeof closeAllModals === "function") closeAllModals();
        window.renderMacrosTab();
        if (typeof scheduleSave === "function") scheduleSave();
        if (typeof showToast === "function") showToast("Macro saved!");
      }
    };

    window.openAddWayModal = function () {
      editingWayId = null;
      const hdr = document.querySelector("#wayModal .modal-head h3");
      if (hdr) hdr.textContent = "📍 Add TomTom Waypoint";
      const subBtn = document.querySelector("#wayModal button[type='submit']");
      if (subBtn) subBtn.textContent = "Save Waypoint";
      const l = document.getElementById("wayLabelInput");
      const c = document.getElementById("wayCmdInput");
      if (l) l.value = "";
      if (c) c.value = "";
      if (typeof openModal === "function") openModal("wayModal");
    };

    window.saveNewWay = function (e) {
      e.preventDefault();
      if (typeof state !== "object" || !state) return;
      if (!Array.isArray(state.waypoints)) state.waypoints = [];
      const label = (document.getElementById("wayLabelInput")?.value || "").trim();
      const cmd = (document.getElementById("wayCmdInput")?.value || "").trim();
      if (!label || !cmd) return;

      if (editingWayId) {
        const existing = state.waypoints.find(w => w && w.id === editingWayId);
        if (existing) {
          existing.label = label;
          existing.cmd = cmd;
        }
        editingWayId = null;
        if (typeof closeAllModals === "function") closeAllModals();
        window.renderMacrosTab();
        if (typeof scheduleSave === "function") scheduleSave();
        if (typeof showToast === "function") showToast(`✅ Updated "${label}"!`);
      } else {
        state.waypoints.push({ id: "w_" + Date.now(), label, cmd });
        e.target.reset();
        if (typeof closeAllModals === "function") closeAllModals();
        window.renderMacrosTab();
        if (typeof scheduleSave === "function") scheduleSave();
        if (typeof showToast === "function") showToast("Waypoint saved!");
      }
    };

    window.renderMacrosTab = function () {
      if (typeof state !== "object" || !state) return;
      const cls = getActiveClassTitle();
      const isPriest = cls.toLowerCase() === "priest";
      const macros = Array.isArray(state.macros) ? state.macros : [];

      // Class-aware card header + spec filter pills
      const macroCard = document.getElementById("macroGrid")?.closest(".card");
      const head = macroCard?.querySelector(".card-head");
      if (head) {
        const h2 = head.querySelector("h2");
        if (h2) {
          h2.innerHTML = `⚡ ${escP3(cls)} Macro Library <span class="tag muted">${macros.length} saved</span>`;
        }
        let bar = document.getElementById("p3MacroToolbar");
        const addBtn = head.querySelector("button[onclick*='openAddMacroModal']");
        if (!bar) {
          bar = document.createElement("div");
          bar.id = "p3MacroToolbar";
          bar.className = "p3-macro-toolbar";
          if (addBtn) {
            head.insertBefore(bar, addBtn);
            bar.appendChild(addBtn);
          } else {
            head.appendChild(bar);
          }
        }
        let filterWrap = document.getElementById("p3MacroSpecFilters");
        if (!filterWrap) {
          filterWrap = document.createElement("div");
          filterWrap.id = "p3MacroSpecFilters";
          filterWrap.className = "pill-tabs compact";
          bar.insertBefore(filterWrap, bar.firstChild);
        }
        filterWrap.innerHTML = `
          <button type="button" class="pill-tab ${macroSpecFilter === "all" ? "active" : ""}" onclick="p3SetMacroSpecFilter('all')">All</button>
          <button type="button" class="pill-tab ${macroSpecFilter === "primary" ? "active holy" : ""}" onclick="p3SetMacroSpecFilter('primary')">${isPriest ? "Holy" : "Primary"}</button>
          <button type="button" class="pill-tab ${macroSpecFilter === "offspec" ? "active shadow" : ""}" onclick="p3SetMacroSpecFilter('offspec')">${isPriest ? "Shadow" : "Off-Spec"}</button>
          <button type="button" class="pill-tab ${macroSpecFilter === "shared" ? "active accent" : ""}" onclick="p3SetMacroSpecFilter('shared')">Shared</button>
        `;
      }

      const filtered = macros.filter(m => {
        if (!m) return false;
        if (macroSpecFilter === "all") return true;
        return normalizeSpecBucket(m.spec) === macroSpecFilter;
      });

      const grid = document.getElementById("macroGrid");
      if (grid) {
        if (!filtered.length) {
          grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:20px;color:var(--muted);font-size:12px;">No macros match this spec filter — switch to <strong>All</strong> or click <strong>+ Add Macro</strong>.</div>`;
        } else {
          grid.innerHTML = filtered.map(m => {
            const bkt = normalizeSpecBucket(m.spec);
            const sTag = bkt === "primary" ? "holy" : (bkt === "offspec" ? "shadow" : "accent");
            const len = String(m.code || "").length;
            const lenCls = charCountClass(len);
            const lenText = len > MAX_WOW_MACRO_CHARS ? `${len}/255 OVER` : `${len}/255`;
            return `
              <div class="macro-box">
                <div class="macro-head">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
                    <span class="tag ${sTag}">${escP3(m.spec || "Shared")}</span>
                    <strong style="color:#fff;">${escP3(m.title)}</strong>
                    <span class="p3-macro-char-pill ${lenCls}" title="WoW in-game macro character limit is 255">${lenText}</span>
                  </div>
                  <div style="display:flex;gap:4px;flex-shrink:0;">
                    <button type="button" class="mini-btn" onclick="p3OpenEditMacroModal('${escP3(m.id)}')" title="Edit macro">Edit</button>
                    <button type="button" class="mini-btn accent" onclick="copyMacroById('${escP3(m.id)}')">Copy</button>
                    <button type="button" class="mini-btn danger" onclick="deleteMacro('${escP3(m.id)}')" title="Delete macro">×</button>
                  </div>
                </div>
                <pre class="macro-code">${escP3(m.code)}</pre>
              </div>
            `;
          }).join("");
        }
      }

      const wayBody = document.getElementById("wayBody");
      if (wayBody) {
        wayBody.innerHTML = (state.waypoints || []).map(w => `
          <tr>
            <td style="font-weight:600;color:#fff;">${escP3(w.label)}</td>
            <td style="font-family:monospace;font-size:11.5px;color:var(--muted);">${escP3(w.cmd)}</td>
            <td style="text-align:right;white-space:nowrap;">
              <button type="button" class="mini-btn" onclick="p3OpenEditWayModal('${escP3(w.id)}')" title="Edit waypoint">Edit</button>
              <button type="button" class="mini-btn accent" onclick="copyWayById('${escP3(w.id)}')">Copy</button>
              <button type="button" class="mini-btn danger" onclick="deleteWay('${escP3(w.id)}')">×</button>
            </td>
          </tr>
        `).join("");
      }

      const spEl = document.getElementById("scratchpadInput");
      if (spEl) spEl.value = state.scratchpad || "";
    };
  }

  // ---------------------------------------------------------------------------
  // 3. Class-Aware Professions Tab (Clean View on Non-Alchemist Alts)
  // ---------------------------------------------------------------------------
  function activeCharHasAlchemy() {
    if (typeof state !== "object" || !state) return true;
    const ranks = (state.altMeta && Array.isArray(state.altMeta.professionRanks)) ? state.altMeta.professionRanks : [];
    if (ranks.length > 0) {
      return ranks.some(p => p && /alchem/i.test(String(p.name || "")));
    }
    const profStr = String((state.character && state.character.profs) || "").toLowerCase();
    if (profStr.trim()) {
      return profStr.includes("alchem");
    }
    const knownCnt = state.professions && state.professions.known ? Object.keys(state.professions.known).length : 0;
    if (knownCnt > 0) return true;
    const lvl = Number((state.altMeta && state.altMeta.level) || 60);
    return lvl >= 60 && isPriestActive();
  }

  window.p3ToggleAltAlchemyView = function () {
    const k = getActiveCharKeyP3();
    showAlchemyOnAltByChar[k] = !showAlchemyOnAltByChar[k];
    enhanceProfessionsForActiveChar();
  };

  function enhanceProfessionsForActiveChar() {
    const panel = document.getElementById("panel-professions");
    const inner = panel ? panel.querySelector(".panel-inner") : null;
    if (!inner) return;

    const hasAlch = activeCharHasAlchemy();
    const charKey = getActiveCharKeyP3();
    const charName = (typeof state === "object" && state && state.character && state.character.name) || "Character";
    const cls = getActiveClassTitle();
    const lvl = Number((typeof state === "object" && state && state.altMeta && state.altMeta.level) || 60);

    let altCard = document.getElementById("p3AltProfCard");
    const alchemySections = [...inner.children].filter(el => el.id !== "p3AltProfCard");

    if (hasAlch) {
      if (altCard) altCard.style.display = "none";
      alchemySections.forEach(el => el.classList.remove("p3-alchemy-collapsed"));
      return;
    }

    if (!altCard) {
      altCard = document.createElement("div");
      altCard.id = "p3AltProfCard";
      altCard.className = "card p3-alt-prof-card";
      inner.insertBefore(altCard, inner.firstChild);
    }
    altCard.style.display = "block";

    const ranks = (state && state.altMeta && Array.isArray(state.altMeta.professionRanks)) ? state.altMeta.professionRanks : [];
    const profStr = String((state && state.character && state.character.profs) || "").trim();
    const showAlch = !!showAlchemyOnAltByChar[charKey];

    let pillsHtml = "";
    if (ranks.length > 0) {
      pillsHtml = ranks.map(p => {
        const rk = Number(p.rank) || 0;
        const mx = Number(p.maxRank) || 300;
        const badge = p.primary === false ? `<span class="tag muted">Secondary</span>` : `<span class="tag accent">Primary</span>`;
        return `<div class="p3-prof-pill"><strong>${escP3(p.name)}</strong><span class="p3-rank">${rk} / ${mx}</span>${badge}</div>`;
      }).join("");
    } else if (profStr) {
      pillsHtml = profStr.split("/").map(part => part.trim()).filter(Boolean).map(part =>
        `<div class="p3-prof-pill"><strong>${escP3(part)}</strong></div>`
      ).join("");
    } else {
      pillsHtml = `<span style="font-size:12px;color:var(--muted);">No professions synced for ${escP3(charName)} yet — log in with <code>WoWForeverHubSync v2.5.1</code> and run <code>/reload</code>.</span>`;
    }

    altCard.innerHTML = `
      <div class="card-head">
        <h2>🧪 ${escP3(charName)}'s Professions <span class="tag muted">Lv ${lvl} ${escP3(cls)} · Non-Alchemist</span></h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="mini-btn green" onclick="if(typeof syncFromWowNowUI==='function') syncFromWowNowUI()">🔄 Sync WoW</button>
          <button type="button" class="mini-btn accent" onclick="p3ToggleAltAlchemyView()">${showAlch ? "▾ Hide Alchemy Reference" : "▸ Show Alchemy Tracker (Main Ref)"}</button>
        </div>
      </div>
      <div class="card-body">
        <div class="p3-prof-pills">${pillsHtml}</div>
        <div style="font-size:11.5px;color:var(--muted);margin-top:9px;">
          The Alchemy Recipe Tracker &amp; Raid Herb Calculator are collapsed automatically while viewing non-Alchemist characters.
        </div>
      </div>
    `;

    alchemySections.forEach(el => el.classList.toggle("p3-alchemy-collapsed", !showAlch));

    // Keep sidebar badge tidy for non-Alchemist alts
    const badge = document.getElementById("badge-prof");
    if (badge) {
      const primCount = ranks.filter(p => p && p.primary !== false).length;
      badge.textContent = primCount > 0 ? `${primCount} prof${primCount === 1 ? "" : "s"}` : "Alt";
    }
  }

  function installProfessionsHook() {
    if (typeof window.renderProfessionsTab === "function" && !window.renderProfessionsTab._p3Hooked) {
      const orig = window.renderProfessionsTab;
      const wrapped = function () {
        const out = orig.apply(this, arguments);
        try { enhanceProfessionsForActiveChar(); } catch (_) {}
        return out;
      };
      wrapped._p3Hooked = true;
      window.renderProfessionsTab = wrapped;
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Class-Aware Raid Prep Hub Boss Cards
  // ---------------------------------------------------------------------------
  function adaptRaidBossCardsForClass() {
    const grid = document.getElementById("bossGrid");
    if (!grid) return;
    const priest = isPriestActive();
    grid.querySelectorAll(".boss-card .boss-line:not(.danger-line)").forEach(lineEl => {
      const strong = lineEl.querySelector("strong");
      if (!strong) return;
      const txt = strong.textContent.trim();
      if (txt === "Holy Priest:" || txt === "Healer Note:") {
        strong.textContent = priest ? "Holy Priest:" : "Healer Note:";
        lineEl.classList.toggle("p3-healer-muted", !priest);
      }
    });
  }

  function installRaidClassHook() {
    if (typeof window.renderRaidBosses === "function" && !window.renderRaidBosses._p3ClassHooked) {
      const orig = window.renderRaidBosses;
      const wrapped = function () {
        const out = orig.apply(this, arguments);
        try { adaptRaidBossCardsForClass(); } catch (_) {}
        return out;
      };
      wrapped._p3ClassHooked = true;
      window.renderRaidBosses = wrapped;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. React to Character & Mode Changes + Boot
  // ---------------------------------------------------------------------------
  window.addEventListener("wowhub:character-changed", () => {
    try {
      enhanceProfessionsForActiveChar();
      adaptRaidBossCardsForClass();
      if (typeof window.renderMacrosTab === "function") window.renderMacrosTab();
    } catch (_) {}
  });

  window.addEventListener("wowhub:mode-changed", ev => {
    const mode = ev && ev.detail && ev.detail.mode;
    if (mode === "macros" && typeof window.renderMacrosTab === "function") window.renderMacrosTab();
    if (mode === "professions") enhanceProfessionsForActiveChar();
    if (mode === "raid") adaptRaidBossCardsForClass();
  });

  function bootPass3() {
    mountThemeSwitcher();
    applyThemePreset(activeTheme);
    installMacroAndWayOverrides();
    installProfessionsHook();
    installRaidClassHook();

    setTimeout(() => {
      mountThemeSwitcher();
      installMacroAndWayOverrides();
      installProfessionsHook();
      installRaidClassHook();
      if (typeof window.renderMacrosTab === "function") window.renderMacrosTab();
      enhanceProfessionsForActiveChar();
      adaptRaidBossCardsForClass();
    }, 520);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootPass3);
  } else {
    bootPass3();
  }
})();
