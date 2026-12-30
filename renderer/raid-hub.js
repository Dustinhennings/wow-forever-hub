// ==============================================================================
// Modular Raid Prep Hub (v1.17.1)
// • Externalizes raid boss guides into renderer/raid-guides.json + custom overrides
// • Upgraded multi-source Hotfix Watcher (ForeverChanges + Blizzard #24315281)
// • Surfaces Hotfix Digest headlines & per-source diagnostics inside modal
// • Automatic US Tuesday 7:00 AM PST (15:00 UTC) reset for bossKills & weeklyQuests
// • Live auto-synced Watchers reputation bar, Phase 1 factions & Brooch/Shards check
// • Merges both raidLockouts (with resetAt validation) & ENCOUNTER_END boss kills
// ==============================================================================
(function () {
  const REF_TUESDAY_UTC_MS = Date.UTC(2026, 0, 6, 15, 0, 0); // Tue Jan 6 2026 15:00 UTC (7:00 AM PST)
  const WEEK_MS = 7 * 86400 * 1000;

  let loadedGuideMeta = {
    hotfixDate: "2026-12-17",
    hotfixLabel: "Dec 16–17, 2026 Hotfixes",
    updatedAt: 0,
    isCustom: false,
    sourceNote: ""
  };
  let lastHotfixCheck = null;
  let pendingGuideCodeBlocks = [];

  // ---------------------------------------------------------------------------
  // 1. US Tuesday 7:00 AM PST (15:00 UTC) Automatic Weekly Reset Engine
  // ---------------------------------------------------------------------------
  function getCurrentWeeklyResetMs(nowMs) {
    const t = typeof nowMs === "number" ? nowMs : Date.now();
    const weeks = Math.floor((t - REF_TUESDAY_UTC_MS) / WEEK_MS);
    return REF_TUESDAY_UTC_MS + weeks * WEEK_MS;
  }

  function formatResetDateShort(ms) {
    try {
      return new Date(ms).toLocaleDateString("en-US", {
        timeZone: "America/Los_Angeles",
        weekday: "short",
        month: "short",
        day: "numeric"
      });
    } catch (_) {
      return "Tue";
    }
  }

  function enforceTuesdayWeeklyReset(silent = true) {
    if (typeof state !== "object" || !state) return false;
    const currentResetMs = getCurrentWeeklyResetMs(Date.now());
    let changed = false;

    if (!state.weeklyQuests) {
      state.weeklyQuests = { inDemandRotation: "elven", inDemand: false, pvp: false, resetWeekMs: currentResetMs };
    }
    const prevWqReset = Number(state.weeklyQuests.resetWeekMs) || 0;
    if (prevWqReset > 0 && prevWqReset < currentResetMs) {
      if (state.weeklyQuests.inDemand || state.weeklyQuests.pvp) {
        state.weeklyQuests.inDemand = false;
        state.weeklyQuests.pvp = false;
        changed = true;
      }
      state.weeklyQuests.resetWeekMs = currentResetMs;
      changed = true;
    } else if (prevWqReset === 0) {
      state.weeklyQuests.resetWeekMs = currentResetMs;
      changed = true;
    }

    if (!state.altMeta) state.altMeta = {};
    const activePrevReset = Number(state.altMeta.lastWeeklyResetMs) || 0;
    if (activePrevReset > 0 && activePrevReset < currentResetMs) {
      if (state.bossKills && Object.keys(state.bossKills).length > 0) {
        state.bossKills = {};
        changed = true;
      }
      state.altMeta.lastWeeklyResetMs = currentResetMs;
      changed = true;
    } else if (activePrevReset === 0) {
      state.altMeta.lastWeeklyResetMs = currentResetMs;
      changed = true;
    }

    if (state.characters && typeof state.characters === "object") {
      Object.values(state.characters).forEach(rec => {
        if (!rec || typeof rec !== "object") return;
        if (!rec.altMeta) rec.altMeta = {};
        const prev = Number(rec.altMeta.lastWeeklyResetMs) || 0;
        if (prev > 0 && prev < currentResetMs) {
          if (rec.bossKills && Object.keys(rec.bossKills).length > 0) {
            rec.bossKills = {};
            changed = true;
          }
          rec.altMeta.lastWeeklyResetMs = currentResetMs;
          changed = true;
        } else if (prev === 0) {
          rec.altMeta.lastWeeklyResetMs = currentResetMs;
          changed = true;
        }
      });
    }

    if (changed) {
      if (typeof renderRaidBosses === "function") renderRaidBosses();
      if (typeof scheduleSave === "function") scheduleSave();
      if (!silent && typeof showToast === "function") {
        showToast("🗓 Weekly Tuesday raid reset reached — cleared boss kills & weekly quests!");
      }
    }
    return changed;
  }

  window.getCurrentWeeklyResetMs = getCurrentWeeklyResetMs;
  window.enforceTuesdayWeeklyReset = enforceTuesdayWeeklyReset;

  // ---------------------------------------------------------------------------
  // 2. Synchronous Overrides (run BEFORE app.js init() completes!)
  // ---------------------------------------------------------------------------
  window.renderRaidPrepSubtab = function () {};
  window.askGeminiRaidAudit = function () {};

  window.switchRaidTab = function (tabKey) {
    const safeKey = (tabKey === "barrow" || tabKey === "hyjal" || tabKey === "onyxia") ? tabKey : "barrow";
    if (typeof state === "object" && state) state.activeRaidTab = safeKey;
    ["barrow", "hyjal", "onyxia"].forEach(k => {
      const el = document.getElementById(`raidTab-${k}`);
      if (el) el.classList.toggle("active", k === safeKey);
    });
    const bv = document.getElementById("raidBossesView");
    if (bv) bv.style.display = "block";
    if (typeof renderRaidBosses === "function") renderRaidBosses();
    if (typeof scheduleSave === "function") scheduleSave();
  };

  const origUpdateResetTimers = window.updateResetTimers;
  if (typeof origUpdateResetTimers === "function" && !origUpdateResetTimers._raidHubWrapped) {
    const wrappedTimers = function () {
      enforceTuesdayWeeklyReset(false);
      return origUpdateResetTimers.apply(this, arguments);
    };
    wrappedTimers._raidHubWrapped = true;
    window.updateResetTimers = wrappedTimers;
  }

  // ---------------------------------------------------------------------------
  // 3. Watchers Auto-Rep Tracker + Phase 1 Factions Strip
  // ---------------------------------------------------------------------------
  const STANDING_MAX = {
    Hated: 36000,
    Hostile: 3000,
    Unfriendly: 3000,
    Neutral: 3000,
    Friendly: 6000,
    Honored: 12000,
    Revered: 21000,
    Exalted: 999
  };

  const STANDING_COLOR = {
    Neutral: "var(--gold)",
    Friendly: "var(--green)",
    Honored: "var(--accent)",
    Revered: "var(--shadow)",
    Exalted: "var(--gold)"
  };

  window.buildWatchersTrackerHtml = function () {
    const wr = (typeof ensureWatchersState === "function")
      ? ensureWatchersState()
      : { standing: "Neutral", currentRep: 0, shards: {}, filigree: false, brooch: false };
    const shardsDef = (typeof WATCHERS_SHARDS !== "undefined") ? WATCHERS_SHARDS : [];
    const shardCount = shardsDef.filter(s => wr.shards && wr.shards[s.id]).length;
    const cap = Number(wr.maxRep) || STANDING_MAX[wr.standing] || 3000;
    const cur = Math.max(0, Math.min(cap, Number(wr.currentRep) || 0));
    const pct = cap > 0 ? Math.min(100, Math.round((cur / cap) * 100)) : 0;
    const isHonoredPlus = ["Honored", "Revered", "Exalted"].includes(wr.standing);
    const doorReady = wr.brooch || (isHonoredPlus && shardCount >= 5 && wr.filigree);
    const barColor = STANDING_COLOR[wr.standing] || "var(--accent)";

    const allReps = (state && state.altMeta && state.altMeta.reputations) || {};
    const otherFactions = Object.entries(allReps).filter(([name]) => name !== "The Watchers");
    const otherRepsHtml = otherFactions.length
      ? `<div class="p1-reps-strip">
          <span style="font-size:10.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.04em;">Other P1 Reps:</span>
          ${otherFactions.map(([fname, r]) => {
            const st = (r && r.standing) || "Neutral";
            const c = Number(r && r.current) || 0;
            const m = Number(r && r.max) || STANDING_MAX[st] || 3000;
            return `<span class="tag muted" title="${esc(fname)}: ${esc(st)} (${c.toLocaleString()}/${m.toLocaleString()})">${esc(fname)}: <strong style="color:${STANDING_COLOR[st] || "#fff"};">${esc(st)}</strong> ${c.toLocaleString()}/${m.toLocaleString()}</span>`;
          }).join("")}
        </div>`
      : "";

    const syncTag = wr.autoSynced
      ? `<span class="tag green" title="Pulled automatically from in-game WoWForeverHubSync">Auto-Synced ✓</span>`
      : `<span class="tag muted" title="Update WoWForeverHubSync via 🧩 Addon to pull rep automatically">Manual (Update Addon for Auto)</span>`;

    return `
      <div class="watchers-card">
        <div class="watchers-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="color:#fff;font-size:13.5px;">🦉 The Watchers Rep &amp; Vord'anaar Prison Unlock</strong>
            <span class="tag ${doorReady ? "green" : isHonoredPlus ? "accent" : "shadow"}">${doorReady ? "Prison Door Ready ✓" : `${esc(wr.standing)} · ${shardCount}/5 Shards`}</span>
            ${syncTag}
          </div>
          <div class="watchers-controls">
            <select onchange="setWatchersStanding(this.value)" style="padding:4px 7px;border-radius:6px;border:1px solid var(--border);background:#0a0d15;color:var(--gold);font-size:11.5px;font-weight:700;">
              ${["Neutral", "Friendly", "Honored", "Revered", "Exalted"].map(st => `<option value="${st}" ${wr.standing === st ? "selected" : ""}>${st}</option>`).join("")}
            </select>
            <input type="number" min="0" max="${cap}" value="${cur}" oninput="setWatchersRepNum(this.value)" title="Current numeric reputation" style="width:78px;padding:4px 6px;border-radius:6px;border:1px solid var(--border);background:#0a0d15;color:#fff;font-size:11.5px;" />
            <span style="font-size:11px;color:var(--muted);">/ ${cap.toLocaleString()}</span>
            <button class="mini-btn gold" onclick="copySimple('/way #1452 52.89 40.38 Nelanna Keeneye', 'Copied Nelanna Keeneye (Watchers QM) /way!')">📍 Nelanna Keeneye /way</button>
          </div>
        </div>
        <div class="rep-progress-wrap" title="The Watchers: ${esc(wr.standing)} ${cur.toLocaleString()} / ${cap.toLocaleString()} (${pct}%)">
          <div class="rep-progress-track">
            <div class="rep-progress-fill" style="width:${pct}%;background:${barColor};"></div>
          </div>
          <span class="rep-progress-pct">${pct}%</span>
        </div>
        <div class="watchers-shards-row">
          ${shardsDef.map(s => `
            <button type="button" class="shard-chip ${wr.shards && wr.shards[s.id] ? "have" : ""}" onclick="toggleWatchersShard('${s.id}')">
              ${wr.shards && wr.shards[s.id] ? "✓" : "○"} ${esc(s.label)}
            </button>
          `).join("")}
          <button type="button" class="shard-chip gold-chip ${wr.filigree ? "have" : ""}" onclick="toggleWatchersFlag('filigree')" title="Sold by Nelanna Keeneye at Honored">
            ${wr.filigree ? "✓" : "○"} Intricate Filigree (Honored)
          </button>
          <button type="button" class="shard-chip gold-chip ${wr.brooch ? "have" : ""}" onclick="toggleWatchersFlag('brooch')" title="Unlocks Ravus & Darlissa, Del'lynar Songwood & Sonya Darkhallow">
            ${wr.brooch ? "✓" : "○"} Brooch of the Wardens
          </button>
        </div>
        ${otherRepsHtml}
        <div style="font-size:11.2px;color:var(--muted);">
          <strong style="color:#cbd5e1;">Rep Tips:</strong> Trash gives rep up to <strong>Friendly</strong>; bosses &amp; <strong>Unsullied Owl Statuette</strong> (+1,500 rep) push you to <strong>Honored</strong> (Prison Door) → <strong>Exalted</strong> (Watchers Ring BiS).
        </div>
      </div>
    `;
  };

  // ---------------------------------------------------------------------------
  // 4. Sync Data Merger (Reputations, Brooch/Shards, ENCOUNTER_END & Lockouts)
  // ---------------------------------------------------------------------------
  function matchBossIdByName(rawName, zoneHint) {
    const clean = String(rawName || "").toLowerCase().replace(/[^a-z0-9\s']/g, " ").replace(/\s+/g, " ").trim();
    if (!clean || clean.length < 3) return [];
    const zoneLow = String(zoneHint || "").toLowerCase();

    if (clean.includes("onyxia") || zoneLow.includes("onyxia")) {
      return ["ony_p1", "ony_p2", "ony_p3"];
    }

    const candidates = [];
    ["barrow", "hyjal"].forEach(rk => {
      const raid = (typeof RAIDS === "object" && RAIDS && RAIDS[rk]) || null;
      if (!raid || !Array.isArray(raid.bosses)) return;
      raid.bosses.forEach(b => {
        const bClean = b.name.replace(/^\d+\.\s*/, "").toLowerCase().replace(/[^a-z0-9\s']/g, " ").replace(/\s+/g, " ").trim();
        if (!bClean) return;
        if (clean === bClean || clean.includes(bClean) || bClean.includes(clean)) {
          candidates.push(b.id);
        } else {
          const aliases = {
            bd_ravus: ["ravus", "darlissa"],
            bd_dellynar: ["del'lynar", "dellynar", "songwood"],
            bd_sonya: ["sonya", "darkhallow"],
            bd_khalith: ["khalith", "arrax", "dreadspinner"],
            bd_tangleclaw: ["tangleclaw"],
            bd_chillhowl: ["chillhowl"],
            bd_amethrax: ["amethrax"],
            bd_well: ["well of sorrow"],
            hs_wildking: ["wild king", "valdrus", "blackthorne"],
            hs_battalion: ["time-lost", "time lost", "battalion", "basaltus", "astraea"],
            hs_council: ["council of thorns", "sendariel", "starsong", "baelin"],
            hs_decay: ["ancient of decay"],
            hs_gloomlurker: ["gloomlurker"],
            hs_gharalis: ["gharalis"],
            hs_kathris: ["kathris"],
            hs_anara: ["anara", "chillwind"],
            hs_minderel: ["minderel"],
            hs_stillwind: ["stillwind"],
            hs_sylvestris: ["sylvestris", "stormwraith"],
            hs_nythus: ["nythus", "dreambound"],
            hs_bandalar: ["bandalar"]
          };
          const al = aliases[b.id];
          if (al && al.some(tok => clean.includes(tok))) {
            candidates.push(b.id);
          }
        }
      });
    });
    return candidates;
  }

  window.raidHubProcessSyncData = function (rec, data) {
    if (!rec || !data) return { raidHits: 0, repSynced: false };
    const nowMs = Date.now();
    const currentResetMs = getCurrentWeeklyResetMs(nowMs);
    let raidHits = 0;
    let repSynced = false;

    if (!rec.altMeta) rec.altMeta = {};
    const prevReset = Number(rec.altMeta.lastWeeklyResetMs) || 0;
    if (prevReset > 0 && prevReset < currentResetMs) {
      rec.bossKills = {};
    }
    rec.altMeta.lastWeeklyResetMs = currentResetMs;

    if (!rec.bossKills) rec.bossKills = {};
    if (Array.isArray(data.raidLockouts) && data.raidLockouts.length > 0) {
      data.raidLockouts.forEach(lk => {
        if (!lk) return;
        const resetAtMs = Number(lk.resetAt) ? Number(lk.resetAt) * 1000 : 0;
        if (resetAtMs > 0 && resetAtMs <= nowMs) return;
        const rName = String(lk.name || "").toLowerCase();
        const killedList = Array.isArray(lk.bosses) ? lk.bosses : [];
        if (rName.includes("onyxia") && ((Number(lk.killed) || 0) > 0 || killedList.length > 0)) {
          ["ony_p1", "ony_p2", "ony_p3"].forEach(id => {
            if (!rec.bossKills[id]) raidHits++;
            rec.bossKills[id] = true;
          });
          return;
        }
        killedList.forEach(bName => {
          matchBossIdByName(bName, lk.name).forEach(bid => {
            if (!rec.bossKills[bid]) raidHits++;
            rec.bossKills[bid] = true;
          });
        });
      });
    }

    if (Array.isArray(data.encounterKills) && data.encounterKills.length > 0) {
      data.encounterKills.forEach(ek => {
        if (!ek || !ek.name) return;
        const ekResetMs = Number(ek.resetKey) ? Number(ek.resetKey) * 1000 : 0;
        const ekTimeMs = Number(ek.killedAt) ? Number(ek.killedAt) * 1000 : 0;
        if (ekResetMs > 0 && ekResetMs < currentResetMs) return;
        if (ekResetMs === 0 && ekTimeMs > 0 && ekTimeMs < currentResetMs) return;
        matchBossIdByName(ek.name, ek.zone).forEach(bid => {
          if (!rec.bossKills[bid]) raidHits++;
          rec.bossKills[bid] = true;
        });
      });
    }

    if (data.reputations && typeof data.reputations === "object" && Object.keys(data.reputations).length > 0) {
      rec.altMeta.reputations = data.reputations;
      const wRep = data.reputations["The Watchers"];
      if (wRep && typeof wRep === "object") {
        if (!rec.watchersRep) rec.watchersRep = { standing: "Neutral", currentRep: 0, shards: {}, filigree: false, brooch: false };
        rec.watchersRep.standing = wRep.standing || rec.watchersRep.standing || "Neutral";
        rec.watchersRep.currentRep = Number(wRep.current) || 0;
        rec.watchersRep.maxRep = Number(wRep.max) || STANDING_MAX[rec.watchersRep.standing] || 3000;
        rec.watchersRep.autoSynced = true;
        repSynced = true;
      }
    }

    if (data.watchersItems && typeof data.watchersItems === "object") {
      if (!rec.watchersRep) rec.watchersRep = { standing: "Neutral", currentRep: 0, shards: {}, filigree: false, brooch: false };
      if (!rec.watchersRep.shards) rec.watchersRep.shards = {};
      if (data.watchersItems.brooch) rec.watchersRep.brooch = true;
      if (data.watchersItems.filigree) rec.watchersRep.filigree = true;
      if (Array.isArray(data.watchersItems.shards)) {
        data.watchersItems.shards.forEach(sk => {
          if (sk) rec.watchersRep.shards[sk] = true;
        });
      }
    }

    return { raidHits, repSynced };
  };

  // ---------------------------------------------------------------------------
  // 5. Patchless Raid Guide Loading & Hotfix Watcher UI
  // ---------------------------------------------------------------------------
  function applyLoadedGuidesToGlobal(guidesObj, isCustom) {
    if (!guidesObj || !guidesObj.raids || typeof RAIDS !== "object") return false;
    ["barrow", "hyjal", "onyxia"].forEach(k => {
      if (guidesObj.raids[k] && Array.isArray(guidesObj.raids[k].bosses)) {
        RAIDS[k] = guidesObj.raids[k];
      }
    });
    loadedGuideMeta = {
      hotfixDate: guidesObj.hotfixDate || "2026-12-17",
      hotfixLabel: guidesObj.hotfixLabel || "Dec 16–17, 2026 Hotfixes",
      updatedAt: Number(guidesObj.updatedAt) || 0,
      isCustom: !!isCustom,
      sourceNote: guidesObj.sourceNote || ""
    };
    updateHotfixStatusUI();
    if (typeof renderRaidBosses === "function") renderRaidBosses();
    return true;
  }

  function updateHotfixStatusUI() {
    const pill = document.getElementById("raidHotfixStatusPill");
    if (!pill) return;
    if (lastHotfixCheck && lastHotfixCheck.ok && lastHotfixCheck.hasUpdate) {
      pill.className = "tag holy";
      pill.textContent = `🔔 New Hotfix: ${lastHotfixCheck.latestDate}`;
      pill.title = `${lastHotfixCheck.latestLabel} — click Update Guides to refresh without a Patch ZIP!`;
    } else if (lastHotfixCheck && !lastHotfixCheck.ok) {
      pill.className = "tag muted";
      pill.textContent = `⚠ Guides: ${loadedGuideMeta.hotfixLabel || loadedGuideMeta.hotfixDate}`;
      pill.title = lastHotfixCheck.error || "Could not reach hotfix sources";
    } else {
      pill.className = "tag green";
      pill.textContent = `✓ Guides: ${loadedGuideMeta.hotfixLabel || loadedGuideMeta.hotfixDate}`;
      pill.title = loadedGuideMeta.sourceNote || "Raid Prep Hub guides are up to date";
    }
  }

  window.setLatestHotfixResult = function (res) {
    if (!res) return;
    lastHotfixCheck = res;
    updateHotfixStatusUI();
    renderRaidGuidesModalStatus();
  };

  window.checkRaidHotfixesUI = async function (silent = false) {
    if (!window.wowHub || typeof window.wowHub.checkRaidHotfixes !== "function") return null;
    const btn = document.getElementById("btnCheckRaidHotfixes");
    if (btn && !silent) { btn.disabled = true; btn.textContent = "⏳ Checking..."; }
    try {
      const res = await window.wowHub.checkRaidHotfixes();
      if (res && res.ok) {
        lastHotfixCheck = res;
        if (typeof state === "object" && state) {
          state.lastHotfixCheckAt = Date.now();
          if (typeof scheduleSave === "function") scheduleSave();
        }
        updateHotfixStatusUI();
        renderRaidGuidesModalStatus();
        if (res.cacheInvalidated && typeof window.refreshAllTrackedItemsAfterHotfix === "function") {
          window.refreshAllTrackedItemsAfterHotfix(res.latestDate);
        }
        if (!silent && typeof showToast === "function") {
          if (res.hasUpdate) {
            showToast(`🔔 New WoW: Forever hotfix detected (${res.latestDate})! Click Update Guides or open 🔔 Updates.`);
          } else {
            showToast(`✅ Raid guides are current through ${res.latestDate}!`);
          }
        }
      } else {
        lastHotfixCheck = res || { ok: false, error: "Could not check hotfixes right now." };
        updateHotfixStatusUI();
        renderRaidGuidesModalStatus();
        if (!silent && typeof showToast === "function") {
          showToast(lastHotfixCheck.error || "Could not check hotfixes right now.");
        }
      }
      return res;
    } finally {
      if (btn && !silent) { btn.disabled = false; btn.textContent = "🔍 Check Hotfixes"; }
    }
  };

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

  function updateRgmJsonValidationUI() {
    const ta = document.getElementById("rgmJsonInput");
    const statusEl = document.getElementById("rgmJsonStatusLine");
    const saveBtn = document.querySelector('#raidGuidesModal button[onclick*="saveRaidGuidesFromModal"]');
    if (!ta) return;

    const raw = (ta.value || "").trim();
    const parsed = raw ? extractRaidGuidesJson(raw, pendingGuideCodeBlocks) : null;

    if (parsed) {
      const bCnt = (parsed.raids.barrow.bosses || []).length;
      const hCnt = (parsed.raids.hyjal.bosses || []).length;
      const oCnt = (parsed.raids.onyxia.bosses || []).length;
      if (statusEl) {
        statusEl.className = "rgm-json-status ok";
        statusEl.textContent = `✓ Ready to save (${parsed.hotfixDate || "updated"} · ${bCnt} Barrow, ${hCnt} Hyjal, ${oCnt} Onyxia entries)`;
      }
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.title = "Save and apply these updated boss guides live (no restart needed)";
      }
    } else {
      if (statusEl) {
        statusEl.className = raw ? "rgm-json-status warn" : "rgm-json-status";
        statusEl.textContent = raw
          ? "⚠ JSON not recognized yet — make sure it includes raids.barrow, raids.hyjal & raids.onyxia."
          : "Paste or capture a wowhub-raid-guides JSON block in Step 2 to enable Save & Apply Live.";
      }
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.title = "Complete Step 1 & Step 2 first so valid JSON is loaded in the box";
      }
    }
  }

  function enhanceRaidGuidesModalUi() {
    const modal = document.getElementById("raidGuidesModal");
    if (!modal || modal.dataset.v1171Enhanced === "1") return;
    modal.dataset.v1171Enhanced = "1";

    const body = modal.querySelector(".modal-body");
    const banner = document.getElementById("rgmStatusBanner");
    const ta = document.getElementById("rgmJsonInput");
    if (!body || !ta) return;

    // Replace the ambiguous flat 3-button row with a clear 1 → 2 → 3 workflow
    const oldBtnRow = modal.querySelector('button[onclick*="askGeminiForRaidGuideUpdate"]')?.parentElement;
    if (oldBtnRow && oldBtnRow.parentNode === body) {
      const stepsWrap = document.createElement("div");
      stepsWrap.className = "rgm-steps-grid";
      stepsWrap.innerHTML = `
        <div class="rgm-step-card">
          <div class="rgm-step-head">
            <span class="rgm-step-badge">STEP 1</span>
            <span class="rgm-step-title">Ask Gemini for JSON</span>
          </div>
          <div class="rgm-step-desc">Closes this popup and loads a prompt in the Gemini drawer. Press <strong>Enter</strong> and wait for the reply to finish.</div>
          <button type="button" class="bar-btn purple" onclick="askGeminiForRaidGuideUpdate()">✨ Ask Gemini for Updated Guides JSON</button>
        </div>
        <div class="rgm-step-card">
          <div class="rgm-step-head">
            <span class="rgm-step-badge gold">STEP 2</span>
            <span class="rgm-step-title">Capture Reply</span>
          </div>
          <div class="rgm-step-desc">Reopen this window once Gemini finishes, then pull its <code>wowhub-raid-guides</code> JSON straight into the box below.</div>
          <button type="button" class="bar-btn gold" onclick="captureRaidGuidesFromGemini()">📥 Capture from Gemini</button>
        </div>
        <div class="rgm-step-card">
          <div class="rgm-step-head">
            <span class="rgm-step-badge green">STEP 3</span>
            <span class="rgm-step-title">Save &amp; Apply Live</span>
          </div>
          <div class="rgm-step-desc">Click <strong>💾 Save &amp; Apply Live</strong> below. Saves to <code>raid-guides-custom.json</code> without losing kill checks or notes.</div>
          <button type="button" class="mini-btn accent" onclick="checkRaidHotfixesUI(false)" title="Only checks Blizzard &amp; ForeverChanges for a newer date — does not fill the JSON box">↻ Re-Check Dates Only</button>
        </div>
      `;
      body.replaceChild(stepsWrap, oldBtnRow);
    }

    // Add live JSON status chip right below the textarea
    if (!document.getElementById("rgmJsonStatusLine") && ta.parentElement) {
      const statusDiv = document.createElement("div");
      statusDiv.id = "rgmJsonStatusLine";
      statusDiv.className = "rgm-json-status";
      statusDiv.textContent = "Paste or capture a wowhub-raid-guides JSON block in Step 2 to enable Save & Apply Live.";
      ta.parentElement.appendChild(statusDiv);
    }

    ta.addEventListener("input", updateRgmJsonValidationUI);
    // Keep banner tidy before steps
    if (banner && banner.nextSibling) {
      // already placed at top
    }
  }

  function renderRaidGuidesModalStatus() {
    const banner = document.getElementById("rgmStatusBanner");
    if (!banner) return;
    const customBadge = loadedGuideMeta.isCustom ? " (Custom Saved)" : " (Bundled)";
    let extra = "";
    if (lastHotfixCheck && lastHotfixCheck.ok) {
      const srcRow = Array.isArray(lastHotfixCheck.sources) && lastHotfixCheck.sources.length
        ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">${lastHotfixCheck.sources.map(s =>
            s.ok
              ? `<span class="tag green">✓ ${esc(s.name)}: ${esc(s.latestDate)}</span>`
              : `<span class="tag muted" title="${esc(s.error || "")}">⚠ ${esc(s.name)}: Offline</span>`
          ).join("")}</div>`
        : "";
      const digestHtml = Array.isArray(lastHotfixCheck.digest) && lastHotfixCheck.digest.length
        ? `<ul style="margin:6px 0 0;padding-left:18px;font-size:11.5px;color:#cbd5e1;line-height:1.45;">${lastHotfixCheck.digest.map(d => `<li>${esc(decodeEntitiesSafe(d))}</li>`).join("")}</ul>`
        : "";
      if (lastHotfixCheck.hasUpdate) {
        const safeUrl = /^https?:\/\//i.test(lastHotfixCheck.latestUrl || "") ? lastHotfixCheck.latestUrl : "https://foreverchanges.pro/patch-notes";
        extra = `<div style="margin-top:6px;color:var(--gold);font-weight:700;">🔔 Newer hotfix live: ${esc(lastHotfixCheck.latestLabel)} — <a class="wow-link" href="#" onclick="event.preventDefault(); closeAllModals(); openSite('${esc(safeUrl)}')">Open Notes ↗</a></div>${srcRow}${digestHtml}`;
      } else {
        extra = `<div style="margin-top:5px;color:var(--green);">✓ Checked ${esc((lastHotfixCheck.sourcesChecked || []).join(" & "))} — latest hotfix is ${esc(lastHotfixCheck.latestDate)} (up to date).</div>${srcRow}`;
      }
    } else if (lastHotfixCheck && !lastHotfixCheck.ok) {
      extra = `<div style="margin-top:6px;color:#fca5a5;">⚠ ${esc(lastHotfixCheck.error || "Hotfix check failed.")}</div>`;
    }
    banner.innerHTML = `
      <div><strong>Active Raid Guides:</strong> <span style="color:var(--accent);">${esc(loadedGuideMeta.hotfixLabel)}</span>${customBadge} · Date: <code>${esc(loadedGuideMeta.hotfixDate)}</code></div>
      <div style="font-size:11.5px;color:var(--muted);margin-top:3px;">Updates save directly to <code>raid-guides-custom.json</code> (protected from Patch ZIPs) — no app restart needed!</div>
      ${extra}
    `;
  }

  window.openRaidGuidesModal = function () {
    enhanceRaidGuidesModalUi();
    renderRaidGuidesModalStatus();
    const ta = document.getElementById("rgmJsonInput");
    if (ta) ta.value = "";
    updateRgmJsonValidationUI();
    if (typeof openModal === "function") openModal("raidGuidesModal");
  };

  window.askGeminiForRaidGuideUpdate = function () {
    const latestUrl = (lastHotfixCheck && lastHotfixCheck.latestUrl)
      || "https://foreverchanges.pro/patch-notes";
    const prompt = [
      `Check the latest WoW: Forever hotfixes and raid tuning changes (especially ${latestUrl} and Blizzard's running WoW: Forever Hotfixes post #24315281) since ${loadedGuideMeta.hotfixDate}.`,
      `Return an updated JSON block labeled \`wowhub-raid-guides\` matching this exact schema so my WoW Forever Hub app can apply it patchlessly into raid-guides-custom.json:`,
      "```wowhub-raid-guides",
      JSON.stringify({
        hotfixDate: new Date().toISOString().slice(0, 10),
        hotfixLabel: "Updated Hotfixes Label",
        sourceNote: "Short source note",
        raids: {
          barrow: RAIDS.barrow,
          hyjal: RAIDS.hyjal,
          onyxia: RAIDS.onyxia
        }
      }, null, 2).slice(0, 1800) + "\n  // ...keep all 8 Barrow Deeps, 13 Hyjal Summit, and 3 Onyxia phase entries intact with updated numbers/tips",
      "```",
      `Keep every boss id (bd_*, hs_*, ony_*) unchanged so my weekly kill checkboxes and custom guild notes stay intact. Only output valid JSON with no comments or trailing commas.`
    ].join("\n\n");

    if (typeof closeAllModals === "function") closeAllModals();
    if (typeof sendContextToGemini === "function") {
      sendContextToGemini(prompt, "Raid Guide Hotfix Update");
    }
  };

  function extractRaidGuidesJson(rawText, extraBlocks) {
    const text = String(rawText || "").trim();
    const candidates = [];
    const fences = [...text.matchAll(/```(?:wowhub-raid-guides|json)?\s*([\s\S]*?)```/gi)];
    for (const m of fences) {
      if (m[1] && m[1].includes('"raids"')) candidates.push(m[1].trim());
    }
    for (const blk of (extraBlocks || [])) {
      if (blk && blk.includes('"raids"')) candidates.push(blk.trim());
    }
    const fb = text.indexOf("{");
    const lb = text.lastIndexOf("}");
    if (fb !== -1 && lb > fb) {
      const slice = text.slice(fb, lb + 1);
      if (slice.includes('"raids"')) candidates.push(slice);
    }
    for (const cand of candidates) {
      try {
        const cleaned = cand.replace(/,\s*([}\]])/g, "$1");
        const parsed = JSON.parse(cleaned);
        if (parsed && parsed.raids && parsed.raids.barrow && parsed.raids.hyjal && parsed.raids.onyxia) {
          return parsed;
        }
      } catch (_) {}
    }
    return null;
  }

  window.captureRaidGuidesFromGemini = async function () {
    if (!window.wowHub || typeof window.wowHub.captureGeminiResponse !== "function") return;
    const res = await window.wowHub.captureGeminiResponse();
    if (!res || !res.ok) {
      if (typeof showToast === "function") showToast((res && res.error) || "No Gemini response captured yet.");
      return;
    }
    pendingGuideCodeBlocks = [...(res.routeCodeBlocks || []), ...(res.codeBlocks || [])];
    const parsed = extractRaidGuidesJson(res.rawText || "", pendingGuideCodeBlocks);
    const ta = document.getElementById("rgmJsonInput");
    if (ta) {
      ta.value = parsed ? JSON.stringify(parsed, null, 2) : (res.rawText || "");
    }
    updateRgmJsonValidationUI();
    if (typeof showToast === "function") {
      showToast(parsed ? "✅ Captured valid wowhub-raid-guides JSON from Gemini — click Step 3: Save & Apply Live!" : "Captured Gemini text — verify valid JSON before saving.");
    }
  };

  window.saveRaidGuidesFromModal = async function () {
    const raw = (document.getElementById("rgmJsonInput")?.value || "").trim();
    const parsed = extractRaidGuidesJson(raw, pendingGuideCodeBlocks);
    if (!parsed) {
      if (typeof showToast === "function") showToast("Could not parse valid raid guides JSON (needs raids.barrow, raids.hyjal & raids.onyxia).");
      return;
    }
    const res = await window.wowHub.saveRaidGuides(parsed);
    if (!res || !res.ok) {
      if (typeof showToast === "function") showToast(`Save failed: ${(res && res.error) || "Unknown error"}`);
      return;
    }
    applyLoadedGuidesToGlobal(res.guides, true);
    if (lastHotfixCheck && res.guides.hotfixDate >= (lastHotfixCheck.latestDate || "")) {
      lastHotfixCheck.hasUpdate = false;
      updateHotfixStatusUI();
    }
    pendingGuideCodeBlocks = [];
    if (typeof closeAllModals === "function") closeAllModals();
    if (typeof showToast === "function") showToast(`✅ Raid guides updated live (${res.guides.hotfixLabel})!`);
  };

  window.resetRaidGuidesToBundled = async function () {
    const res = await window.wowHub.resetRaidGuides();
    if (res && res.ok && res.guides) {
      applyLoadedGuidesToGlobal(res.guides, false);
      renderRaidGuidesModalStatus();
      if (typeof showToast === "function") showToast("Restored bundled Raid Prep Hub guides.");
    }
  };

  // ---------------------------------------------------------------------------
  // 6. Bootstrap on DOM Ready (auto-check handled centrally by updates-hub.js!)
  // ---------------------------------------------------------------------------
  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(async () => {
      try {
        if (window.wowHub && typeof window.wowHub.loadRaidGuides === "function") {
          const res = await window.wowHub.loadRaidGuides();
          if (res && res.ok && res.guides) {
            applyLoadedGuidesToGlobal(res.guides, res.isCustom);
          }
        }
      } catch (_) {}

      enforceTuesdayWeeklyReset(true);

      const resetHintEl = document.getElementById("raidAutoResetHint");
      if (resetHintEl) {
        const curReset = getCurrentWeeklyResetMs(Date.now());
        resetHintEl.textContent = `Week of ${formatResetDateShort(curReset)} · Auto-resets Tue 7 AM PST`;
      }
    }, 350);
  });
})();
