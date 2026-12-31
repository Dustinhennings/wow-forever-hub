// ==============================================================================
// Modular Raid Prep Hub & Patchless Delta Guide Engine (v1.27.1)
// • Live Hotfix Digest Viewer + boss-ID delta merges (raid-guides-custom.json)
// • Multi-source Hotfix Watcher (ForeverChanges + Blizzard #24315281)
// • Automatic US Tuesday 7:00 AM PST (15:00 UTC) reset for bossKills & weeklyQuests
// • Live auto-synced Watchers reputation bar, Phase 1 factions & Brooch/Shards check
// • v1.24.0: Filters contextless "Developers' notes: This hotfix did not work..."
//   lines from both Live Hotfix Digest and loaded raid banner descriptions
// ==============================================================================
(function () {
  const REF_TUESDAY_UTC_MS = Date.UTC(2026, 0, 6, 15, 0, 0); // Tue Jan 6 2026 15:00 UTC (7:00 AM PST)
  const WEEK_MS = 7 * 86400 * 1000;

  const ORPHAN_DEV_NOTE_RE = /\s*(?:\[\d{4}-\d{2}-\d{2}\]\s*)?Developers?'?\s+notes?:\s*(?:This\s+hotfix\s+did\s+not\s+work[^.\n]*\.?|We'?ve\s+removed\s+it[^.\n]*\.?)/gi;
  const NOISE_DIGEST_LINE_RE = /^(?:\[\d{4}-\d{2}-\d{2}\]\s*)?developers?'?\s+notes?:\s*(?:this\s+hotfix\s+did\s+not\s+work|we'?ve\s+removed\s+it|reverted)/i;

  let loadedGuideMeta = {
    hotfixDate: "2026-12-17",
    hotfixLabel: "Dec 16–17, 2026 Hotfixes",
    updatedAt: 0,
    isCustom: false,
    sourceNote: ""
  };
  let lastHotfixCheck = null;
  let pendingGuideCodeBlocks = [];

  function scrubOrphanDevNotes(str) {
    if (typeof str !== "string" || !str) return str;
    return str.replace(ORPHAN_DEV_NOTE_RE, "").replace(/\s{2,}/g, " ").trim();
  }

  function isNoiseDigestEntry(entry) {
    if (!entry || !entry.text) return true;
    return NOISE_DIGEST_LINE_RE.test(String(entry.text).trim());
  }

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
  // 5. Patchless Delta Raid Guides, Live Hotfix Digest Viewer & Boss Badges
  // ---------------------------------------------------------------------------
  let rgmActiveTab = "digest";
  let rgmDigestCat = "all";
  let rgmDigestBossFilter = "";
  let rgmSelectedDigestKeys = new Set();
  let rgmHasBackup = false;
  let rgmMergeHistory = [];

  function normTipKey(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9%]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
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

  function getCleanStructuredDigest() {
    if (!lastHotfixCheck || !Array.isArray(lastHotfixCheck.structuredDigest)) return [];
    return lastHotfixCheck.structuredDigest.filter(e => !isNoiseDigestEntry(e));
  }

  function isEntryAlreadyInGuide(entry) {
    if (!entry || !entry.text || typeof RAIDS !== "object") return false;
    const tk = normTipKey(entry.text);
    if (!tk || tk.length < 10) return false;
    const checkText = hay => {
      const hk = normTipKey(hay);
      if (!hk) return false;
      return hk.includes(tk) || (hk.length >= 25 && tk.includes(hk));
    };
    if (entry.raidKey && RAIDS[entry.raidKey]) {
      const r = RAIDS[entry.raidKey];
      if (entry.bossId) {
        const b = (r.bosses || []).find(x => x.id === entry.bossId);
        if (b && Array.isArray(b.raidTips)) {
          return b.raidTips.some(t => checkText(t));
        }
      }
      return checkText(r.desc || "");
    }
    return false;
  }

  function getUnappliedHotfixCountForBoss(bossId) {
    if (!bossId) return 0;
    return getCleanStructuredDigest().filter(e =>
      e && e.bossId === bossId && !isEntryAlreadyInGuide(e)
    ).length;
  }

  window.raidHubCountUnappliedHotfixes = function (hfBundle) {
    const src = hfBundle || lastHotfixCheck;
    const rawList = (src && Array.isArray(src.structuredDigest)) ? src.structuredDigest : [];
    const clean = rawList.filter(e => !isNoiseDigestEntry(e));
    const raidEntries = clean.filter(e => e && e.raidKey);
    const unappliedEntries = raidEntries.filter(e => !isEntryAlreadyInGuide(e));
    return {
      totalCleanCount: clean.length,
      totalRaidCount: raidEntries.length,
      unappliedCount: unappliedEntries.length,
      unappliedEntries
    };
  };

  window.raidHubIsEntryInGuide = isEntryAlreadyInGuide;

  function applyLoadedGuidesToGlobal(guidesObj, isCustom, hasBackupFlag) {
    if (!guidesObj || !guidesObj.raids || typeof RAIDS !== "object") return false;
    ["barrow", "hyjal", "onyxia"].forEach(k => {
      const srcRaid = guidesObj.raids[k];
      if (srcRaid && Array.isArray(srcRaid.bosses)) {
        const cleaned = JSON.parse(JSON.stringify(srcRaid));
        if (cleaned.desc) cleaned.desc = scrubOrphanDevNotes(cleaned.desc);
        cleaned.bosses.forEach(b => {
          if (Array.isArray(b.raidTips)) {
            b.raidTips = b.raidTips.filter(t => !NOISE_DIGEST_LINE_RE.test(String(t || "").trim()));
          }
        });
        RAIDS[k] = cleaned;
      }
    });
    loadedGuideMeta = {
      hotfixDate: guidesObj.hotfixDate || "2026-12-17",
      hotfixLabel: guidesObj.hotfixLabel || "Dec 16–17, 2026 Hotfixes",
      updatedAt: Number(guidesObj.updatedAt) || 0,
      isCustom: !!isCustom,
      sourceNote: guidesObj.sourceNote || ""
    };
    if (typeof hasBackupFlag === "boolean") rgmHasBackup = hasBackupFlag;
    if (Array.isArray(guidesObj.mergeHistory)) rgmMergeHistory = guidesObj.mergeHistory;
    updateHotfixStatusUI();
    if (typeof renderRaidBosses === "function") renderRaidBosses();
    return true;
  }

  function decorateBossCardsWithHotfixBadges() {
    const grid = document.getElementById("bossGrid");
    if (!grid) return;
    const cards = grid.querySelectorAll(".boss-card");
    cards.forEach(card => {
      const cb = card.querySelector('input[type="checkbox"][onchange*="toggleBossKill"]');
      const metaBar = card.querySelector(".boss-meta-bar");
      if (!cb || !metaBar) return;
      const m = (cb.getAttribute("onchange") || "").match(/toggleBossKill\('([^']+)'/);
      if (!m) return;
      const bossId = m[1];
      const existing = metaBar.querySelector(".boss-hotfix-pill");
      if (existing) existing.remove();
      const cnt = getUnappliedHotfixCountForBoss(bossId);
      if (cnt > 0) {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "boss-hotfix-pill";
        pill.textContent = `🔥 +${cnt} Hotfix${cnt === 1 ? "" : "es"}`;
        pill.title = "Unapplied live hotfix note(s) found for this boss — click to review & merge!";
        pill.onclick = ev => {
          ev.stopPropagation();
          window.openRaidGuidesModal({ tab: "digest", bossId });
        };
        metaBar.insertBefore(pill, metaBar.firstChild);
      }
    });
  }

  function installBossRenderDecorator() {
    if (typeof window.renderRaidBosses === "function" && !window.renderRaidBosses._v120HotfixHook) {
      const origRender = window.renderRaidBosses;
      const wrapped = function () {
        const out = origRender.apply(this, arguments);
        decorateBossCardsWithHotfixBadges();
        return out;
      };
      wrapped._v120HotfixHook = true;
      window.renderRaidBosses = wrapped;
    }
  }

  function updateHotfixStatusUI() {
    const pill = document.getElementById("raidHotfixStatusPill");
    if (!pill) return;
    const unappliedBossHits = getCleanStructuredDigest().filter(e => e.raidKey && !isEntryAlreadyInGuide(e)).length;
    if (lastHotfixCheck && lastHotfixCheck.ok && unappliedBossHits > 0) {
      pill.className = "tag holy";
      pill.textContent = `🔥 ${unappliedBossHits} Unapplied Raid Match${unappliedBossHits === 1 ? "" : "es"}`;
      pill.title = `${lastHotfixCheck.latestLabel || lastHotfixCheck.latestDate} — click Update Guides to merge into raid guides!`;
    } else if (lastHotfixCheck && !lastHotfixCheck.ok) {
      pill.className = "tag muted";
      pill.textContent = `⚠ Guides: ${loadedGuideMeta.hotfixLabel || loadedGuideMeta.hotfixDate}`;
      pill.title = lastHotfixCheck.error || "Could not reach hotfix sources";
    } else if (lastHotfixCheck && lastHotfixCheck.ok && lastHotfixCheck.hasUpdate) {
      pill.className = "tag green";
      pill.textContent = `✓ Guides Current (${loadedGuideMeta.hotfixDate})`;
      pill.title = `All raid boss matches covered · Latest non-raid hotfix: ${lastHotfixCheck.latestDate}`;
    } else {
      pill.className = "tag green";
      pill.textContent = `✓ Guides: ${loadedGuideMeta.hotfixLabel || loadedGuideMeta.hotfixDate}`;
      pill.title = loadedGuideMeta.sourceNote || "Raid Prep Hub guides are up to date";
    }
    decorateBossCardsWithHotfixBadges();
  }

  window.setLatestHotfixResult = function (res) {
    if (!res) return;
    lastHotfixCheck = res;
    updateHotfixStatusUI();
    renderRaidGuidesModalStatus();
    if (document.getElementById("raidGuidesModal")?.classList.contains("open")) {
      renderDigestTab();
    }
  };

  window.checkRaidHotfixesUI = async function (silent = false) {
    if (!window.wowHub || typeof window.wowHub.checkRaidHotfixes !== "function") return null;
    const btn = document.getElementById("btnCheckRaidHotfixes");
    const modalBtn = document.getElementById("btnRgmRecheck");
    if (btn && !silent) { btn.disabled = true; btn.textContent = "⏳ Checking..."; }
    if (modalBtn && !silent) { modalBtn.disabled = true; modalBtn.textContent = "⏳ Pulling..."; }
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
        renderDigestTab();
        if (res.cacheInvalidated && typeof window.refreshAllTrackedItemsAfterHotfix === "function") {
          window.refreshAllTrackedItemsAfterHotfix(res.latestDate);
        }
        if (!silent && typeof showToast === "function") {
          const cnt = getCleanStructuredDigest().filter(e => e.raidKey && !isEntryAlreadyInGuide(e)).length;
          if (cnt > 0) {
            showToast(`🔥 Found ${cnt} unapplied raid hotfix line(s) through ${res.latestDate}!`);
          } else if (res.hasUpdate) {
            showToast(`🔔 New hotfix (${res.latestDate}) pulled — review Live Hotfix Digest!`);
          } else {
            showToast(`✅ Raid guides are current through ${res.latestDate}!`);
          }
        }
      } else {
        lastHotfixCheck = res || { ok: false, error: "Could not check hotfixes right now." };
        updateHotfixStatusUI();
        renderRaidGuidesModalStatus();
        renderDigestTab();
        if (!silent && typeof showToast === "function") {
          showToast(lastHotfixCheck.error || "Could not check hotfixes right now.");
        }
      }
      return res;
    } finally {
      if (btn && !silent) { btn.disabled = false; btn.textContent = "🔍 Check Hotfixes"; }
      if (modalBtn && !silent) { modalBtn.disabled = false; modalBtn.textContent = "↻ Pull Latest Feed"; }
    }
  };

  function enhanceRaidGuidesModalUi() {
    const modal = document.getElementById("raidGuidesModal");
    if (!modal || modal.dataset.v120Enhanced === "1") return;
    modal.dataset.v120Enhanced = "1";

    const headTitle = modal.querySelector(".modal-head h3");
    if (headTitle) headTitle.textContent = "🔥 Patchless Raid Guides & Hotfix Digest";

    const body = modal.querySelector(".modal-body");
    if (!body) return;

    body.innerHTML = `
      <div class="addon-modal-banner" id="rgmStatusBanner">Loading active guide status...</div>
      <div class="rgm-tab-bar">
        <button type="button" class="rgm-tab active" id="rgmTab-digest" onclick="rgmSwitchTab('digest')">🔥 Live Hotfix Digest</button>
        <button type="button" class="rgm-tab" id="rgmTab-delta" onclick="rgmSwitchTab('delta')">⚡ Delta JSON (AI / Manual)</button>
        <button type="button" class="rgm-tab" id="rgmTab-history" onclick="rgmSwitchTab('history')">📜 History &amp; Restore</button>
      </div>

      <div class="rgm-pane active" id="rgmPane-digest"></div>

      <div class="rgm-pane" id="rgmPane-delta">
        <div class="rgm-steps-grid">
          <div class="rgm-step-card">
            <div class="rgm-step-head"><span class="rgm-step-badge">STEP 1</span><span class="rgm-step-title">Ask Gemini for Delta</span></div>
            <div class="rgm-step-desc">Requests a tiny <code>wowhub-raid-delta</code> JSON for <strong>only affected bosses</strong> — no 34KB full-file rewrite!</div>
            <button type="button" class="bar-btn purple" onclick="askGeminiForRaidGuideUpdate()">✨ Ask Gemini for Delta JSON</button>
          </div>
          <div class="rgm-step-card">
            <div class="rgm-step-head"><span class="rgm-step-badge gold">STEP 2</span><span class="rgm-step-title">Capture Reply</span></div>
            <div class="rgm-step-desc">Accepts both compact <code>wowhub-raid-delta</code> and legacy full <code>wowhub-raid-guides</code> JSON blocks.</div>
            <button type="button" class="bar-btn gold" onclick="captureRaidGuidesFromGemini()">📥 Capture from Gemini</button>
          </div>
          <div class="rgm-step-card">
            <div class="rgm-step-head"><span class="rgm-step-badge green">STEP 3</span><span class="rgm-step-title">Preview &amp; Merge</span></div>
            <div class="rgm-step-desc">Safely merges into <code>raid-guides-custom.json</code>. Personal guild notes &amp; kill checks stay untouched.</div>
            <button type="button" class="mini-btn accent" onclick="rgmPasteSampleDelta()">📋 Load Sample Delta</button>
          </div>
        </div>
        <div class="field" style="margin-top:8px;">
          <label>Delta or Full Raid Guides JSON</label>
          <textarea id="rgmJsonInput" rows="7" placeholder='{"hotfixDate":"2026-12-23","hotfixLabel":"Dec 23 Hotfix Delta","raids":{"barrow":{"bosses":[{"id":"bd_sonya","appendTips":["[Dec 18] Seat of the Raven combat bug fixed."]}]}}}'></textarea>
          <div id="rgmJsonStatusLine" class="rgm-json-status">Paste or capture a wowhub-raid-delta (or full wowhub-raid-guides) JSON block above.</div>
        </div>
        <div id="rgmDiffPreviewMount"></div>
      </div>

      <div class="rgm-pane" id="rgmPane-history"></div>
    `;

    const foot = modal.querySelector(".modal-foot");
    if (foot) {
      foot.innerHTML = `
        <button type="button" class="bar-btn" style="margin-right:auto;" id="btnRgmUndoFoot" onclick="rgmUndoLastMergeUI()" disabled>↩ Undo Last Merge</button>
        <button type="button" class="bar-btn" onclick="resetRaidGuidesToBundled()">↺ Reset Bundled</button>
        <button type="button" class="bar-btn" onclick="closeAllModals()">Close</button>
        <button type="button" class="bar-btn green" id="btnRgmSaveFoot" onclick="saveRaidGuidesFromModal()">💾 Merge Delta Live</button>
      `;
    }

    const ta = document.getElementById("rgmJsonInput");
    if (ta) ta.addEventListener("input", updateRgmJsonValidationUI);
  }

  window.rgmSwitchTab = function (tab) {
    rgmActiveTab = ["digest", "delta", "history"].includes(tab) ? tab : "digest";
    ["digest", "delta", "history"].forEach(k => {
      document.getElementById(`rgmTab-${k}`)?.classList.toggle("active", k === rgmActiveTab);
      document.getElementById(`rgmPane-${k}`)?.classList.toggle("active", k === rgmActiveTab);
    });
    const saveBtn = document.getElementById("btnRgmSaveFoot");
    if (saveBtn) {
      saveBtn.style.display = rgmActiveTab === "delta" ? "inline-flex" : "none";
    }
    if (rgmActiveTab === "digest") renderDigestTab();
    if (rgmActiveTab === "history") renderHistoryTab();
  };

  function renderRaidGuidesModalStatus() {
    const banner = document.getElementById("rgmStatusBanner");
    if (!banner) return;
    const customBadge = loadedGuideMeta.isCustom ? " (Custom Delta Saved)" : " (Bundled)";
    const srcRow = (lastHotfixCheck && Array.isArray(lastHotfixCheck.sources) && lastHotfixCheck.sources.length)
      ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">${lastHotfixCheck.sources.map(s =>
          s.ok
            ? `<span class="tag green">✓ ${esc(s.name)}: ${esc(s.latestDate)}</span>`
            : `<span class="tag muted" title="${esc(s.error || "")}">⚠ ${esc(s.name)}: Offline</span>`
        ).join("")}</div>`
      : "";
    banner.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;">
        <div><strong>Active Guides:</strong> <span style="color:var(--accent);">${esc(loadedGuideMeta.hotfixLabel)}</span>${customBadge} · Date: <code>${esc(loadedGuideMeta.hotfixDate)}</code></div>
        <button type="button" class="mini-btn accent" id="btnRgmRecheck" onclick="checkRaidHotfixesUI(false)">↻ Pull Latest Feed</button>
      </div>
      <div style="font-size:11.2px;color:var(--muted);margin-top:3px;">🔒 Personal guild notes (<code>save.json</code>) &amp; weekly kill checkboxes are never touched by delta merges or Patch ZIPs.</div>
      ${srcRow}
    `;
    const undoBtn = document.getElementById("btnRgmUndoFoot");
    if (undoBtn) undoBtn.disabled = !rgmHasBackup;
  }

  function renderDigestTab() {
    const mount = document.getElementById("rgmPane-digest");
    if (!mount) return;

    const allEntries = getCleanStructuredDigest();

    if (!allEntries.length) {
      mount.innerHTML = `
        <div class="rgm-empty">
          <strong>${lastHotfixCheck && !lastHotfixCheck.ok ? "Could not reach hotfix feeds right now." : "No live hotfix feed pulled yet this session."}</strong>
          <div style="color:var(--muted);margin:6px 0 10px;font-size:12px;">Click <strong>↻ Pull Latest Feed</strong> to fetch categorized changes from ForeverChanges &amp; Blizzard News and match them straight to your 24 boss entries.</div>
          <button type="button" class="bar-btn green" onclick="checkRaidHotfixesUI(false)">↻ Pull Live Hotfix Digest</button>
        </div>
      `;
      return;
    }

    const bossOptsMap = new Map();
    allEntries.forEach(e => {
      if (e.bossId && e.bossLabel) bossOptsMap.set(e.bossId, e.bossLabel);
    });
    const bossOptsHtml = [...bossOptsMap.entries()]
      .map(([id, lbl]) => `<option value="${esc(id)}" ${rgmDigestBossFilter === id ? "selected" : ""}>${esc(lbl)}</option>`)
      .join("");

    const filtered = allEntries.filter(e => {
      if (rgmDigestBossFilter && e.bossId !== rgmDigestBossFilter) return false;
      if (rgmDigestCat === "raid") return e.category === "raid" || !!e.raidKey;
      if (rgmDigestCat === "matched") return !!e.bossId;
      if (rgmDigestCat === "class") return e.category === "class";
      if (rgmDigestCat === "item_prof") return e.category === "item" || e.category === "profession";
      return true;
    });

    const raidUnapplied = allEntries.filter(e => e.raidKey && !isEntryAlreadyInGuide(e));
    const selectedCount = [...rgmSelectedDigestKeys].filter(k => raidUnapplied.some(e => normTipKey(e.text) === k)).length;

    const rowsHtml = filtered.map(e => {
      const k = normTipKey(e.text);
      const isRaidLine = !!e.raidKey;
      const alreadyIn = isRaidLine && isEntryAlreadyInGuide(e);
      const checked = rgmSelectedDigestKeys.has(k) && isRaidLine && !alreadyIn;
      const catCls = e.category === "raid" ? "fire" : (e.category === "class" ? "shadow" : (e.category === "profession" ? "green" : "accent"));
      const catLbl = e.category === "profession" ? "Prof" : (e.category.charAt(0).toUpperCase() + e.category.slice(1));
      return `
        <div class="rgm-digest-row ${alreadyIn ? "applied" : (e.bossId ? "matched" : "")}">
          <div class="rgm-digest-left">
            ${isRaidLine && !alreadyIn
              ? `<input type="checkbox" ${checked ? "checked" : ""} onchange="rgmToggleDigestEntry('${esc(k)}', this.checked)" title="Select to merge into ${esc(e.bossLabel || e.raidKey)}" />`
              : `<span class="rgm-check-spacer">${alreadyIn ? "✓" : "·"}</span>`}
          </div>
          <div class="rgm-digest-main">
            <div class="rgm-digest-badges">
              <span class="tag ${catCls}">${esc(catLbl)}</span>
              ${e.date ? `<span class="tag muted">${esc(e.date)}</span>` : ""}
              <span class="tag muted">${esc(e.source || "Feed")}</span>
              ${e.bossLabel ? `<span class="tag gold">→ ${esc(e.bossLabel)}</span>` : ""}
              ${alreadyIn ? `<span class="tag green">✓ Already in Guide</span>` : ""}
            </div>
            <div class="rgm-digest-text">${esc(decodeEntitiesSafe(e.text))}</div>
          </div>
        </div>
      `;
    }).join("");

    mount.innerHTML = `
      <div class="rgm-digest-toolbar">
        <div class="pill-tabs compact">
          <button type="button" class="pill-tab ${rgmDigestCat === "all" ? "active" : ""}" onclick="rgmSetDigestCat('all')">All (${allEntries.length})</button>
          <button type="button" class="pill-tab ${rgmDigestCat === "raid" ? "active fire" : ""}" onclick="rgmSetDigestCat('raid')">Raid</button>
          <button type="button" class="pill-tab ${rgmDigestCat === "matched" ? "active holy" : ""}" onclick="rgmSetDigestCat('matched')">Boss Matches</button>
          <button type="button" class="pill-tab ${rgmDigestCat === "class" ? "active shadow" : ""}" onclick="rgmSetDigestCat('class')">Classes</button>
          <button type="button" class="pill-tab ${rgmDigestCat === "item_prof" ? "active accent" : ""}" onclick="rgmSetDigestCat('item_prof')">Items / Profs</button>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          ${bossOptsHtml ? `<select onchange="rgmSetBossFilter(this.value)" class="rgm-boss-select"><option value="">All Bosses</option>${bossOptsHtml}</select>` : ""}
          ${raidUnapplied.length > 0 ? `<button type="button" class="mini-btn" onclick="rgmSelectAllUnapplied()">Select Unapplied (${raidUnapplied.length})</button>` : ""}
        </div>
      </div>
      <div class="rgm-digest-list">${rowsHtml || `<div class="rgm-empty">No entries match this filter.</div>`}</div>
      <div class="rgm-digest-actionbar">
        <span style="font-size:11.6px;color:var(--muted);">
          ${raidUnapplied.length > 0
            ? `Check raid/boss lines above to merge directly into <code>raid-guides-custom.json</code> — zero Gemini needed!`
            : (lastHotfixCheck && lastHotfixCheck.latestDate && lastHotfixCheck.latestDate > (loadedGuideMeta.hotfixDate || "")
              ? `✓ All raid matches are already covered (${esc(lastHotfixCheck.latestDate)} feed has non-raid changes only).`
              : `✓ All matched raid/boss lines in this feed are already covered in your active guides.`)}
        </span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${raidUnapplied.length === 0 && lastHotfixCheck && lastHotfixCheck.latestDate && lastHotfixCheck.latestDate > (loadedGuideMeta.hotfixDate || "")
            ? `<button type="button" class="mini-btn green" onclick="rgmStampGuidesCurrentUI()">✓ Stamp Current (${esc(lastHotfixCheck.latestDate)})</button>`
            : ""}
          <button type="button" class="mini-btn purple" onclick="rgmSwitchTab('delta')">Need Rewording? Delta JSON →</button>
          <button type="button" class="bar-btn green" ${selectedCount === 0 ? "disabled" : ""} onclick="rgmApplySelectedDigestEntries()">⚡ Apply Selected (${selectedCount}) Live</button>
        </div>
      </div>
    `;
  }

  function renderHistoryTab() {
    const mount = document.getElementById("rgmPane-history");
    if (!mount) return;
    const updStr = loadedGuideMeta.updatedAt
      ? new Date(loadedGuideMeta.updatedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
      : "Bundled";
    const histHtml = rgmMergeHistory.length
      ? rgmMergeHistory.map(h => {
          const dt = h.at ? new Date(h.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
          const details = Array.isArray(h.changes) && h.changes.length
            ? `<ul class="rgm-hist-details">${h.changes.slice(0, 6).map(c => `<li><strong>${esc(c.bossName || c.raidKey)}</strong> · <code>${esc(c.field)}</code>: ${esc((c.after || c.detail || "").slice(0, 110))}</li>`).join("")}</ul>`
            : "";
          return `
            <div class="rgm-hist-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <div>
                  <span class="tag ${h.kind === "delta" ? "green" : "accent"}">${esc((h.kind || "delta").toUpperCase())}</span>
                  <strong style="color:#fff;margin-left:5px;">${esc(h.hotfixLabel || h.hotfixDate)}</strong>
                  ${h.changeCount ? `<span class="tag muted" style="margin-left:4px;">${h.changeCount} change${h.changeCount === 1 ? "" : "s"}</span>` : ""}
                </div>
                <span style="font-size:11px;color:var(--muted);">${esc(dt)}</span>
              </div>
              ${h.summary ? `<div style="font-size:11.5px;color:#cbd5e1;margin-top:3px;">${esc(h.summary)}</div>` : ""}
              ${details}
            </div>
          `;
        }).join("")
      : `<div class="rgm-empty">No custom delta merges saved yet. Merges you apply from Live Hotfix Digest or Delta JSON will appear here with 1-click Undo.</div>`;

    mount.innerHTML = `
      <div class="rgm-hist-summary">
        <div><strong>Current Source:</strong> ${loadedGuideMeta.isCustom ? "<code>raid-guides-custom.json</code>" : "Bundled <code>renderer/raid-guides.json</code>"} · Date: <code>${esc(loadedGuideMeta.hotfixDate)}</code> · Updated: ${esc(updStr)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="mini-btn gold" onclick="rgmUndoLastMergeUI()" ${rgmHasBackup ? "" : "disabled"}>↩ Undo Last Merge</button>
          <button type="button" class="mini-btn" onclick="resetRaidGuidesToBundled()">↺ Reset to Bundled</button>
        </div>
      </div>
      <div class="rgm-digest-list">${histHtml}</div>
    `;
  }

  window.rgmSetDigestCat = c => { rgmDigestCat = c; renderDigestTab(); };
  window.rgmSetBossFilter = b => { rgmDigestBossFilter = b; renderDigestTab(); };
  window.rgmToggleDigestEntry = (key, checked) => {
    if (checked) rgmSelectedDigestKeys.add(key);
    else rgmSelectedDigestKeys.delete(key);
    renderDigestTab();
  };
  window.rgmSelectAllUnapplied = () => {
    getCleanStructuredDigest().forEach(e => {
      if (e.raidKey && !isEntryAlreadyInGuide(e)) rgmSelectedDigestKeys.add(normTipKey(e.text));
    });
    renderDigestTab();
  };

  window.rgmApplySelectedDigestEntries = async () => {
    const chosen = getCleanStructuredDigest().filter(e => e.raidKey && !isEntryAlreadyInGuide(e) && rgmSelectedDigestKeys.has(normTipKey(e.text)));
    if (!chosen.length) {
      if (typeof showToast === "function") showToast("Select at least one unapplied raid/boss line first.");
      return;
    }
    const maxDate = chosen.reduce((mx, e) => (e.date && e.date > mx ? e.date : mx), loadedGuideMeta.hotfixDate || "");
    const res = await window.wowHub.mergeRaidGuidesDelta({
      hotfixDate: maxDate || (lastHotfixCheck && lastHotfixCheck.latestDate) || loadedGuideMeta.hotfixDate,
      hotfixLabel: `Live Digest Delta (${maxDate || new Date().toISOString().slice(0, 10)})`,
      sourceNote: "Applied directly from Live Hotfix Digest",
      directEntries: chosen
    });
    if (!res || !res.ok) {
      if (typeof showToast === "function") showToast(`Merge failed: ${(res && res.error) || "Unknown error"}`);
      return;
    }
    rgmSelectedDigestKeys.clear();
    applyLoadedGuidesToGlobal(res.guides, true, !!res.hasBackup);
    updateHotfixStatusUI();
    renderRaidGuidesModalStatus();
    renderDigestTab();
    if (typeof window.ucRefreshHotfixSyncUI === "function") window.ucRefreshHotfixSyncUI();
    if (typeof showToast === "function") {
      showToast(res.noOp
        ? "All selected notes were already in your guide."
        : `⚡ Merged ${res.changeLog.length} hotfix update(s) live into raid-guides-custom.json!`);
    }
  };

  window.rgmStampGuidesCurrentUI = async () => {
    const latestDate = (lastHotfixCheck && lastHotfixCheck.latestDate) || "";
    if (!latestDate || !window.wowHub || typeof window.wowHub.mergeRaidGuidesDelta !== "function") return;
    const res = await window.wowHub.mergeRaidGuidesDelta({
      hotfixDate: latestDate,
      hotfixLabel: `Verified Current (${latestDate})`,
      sourceNote: `All raid boss matches verified through ${latestDate} (non-raid hotfix)`,
      forceStamp: true
    });
    if (!res || !res.ok) {
      if (typeof showToast === "function") showToast(`Stamp failed: ${(res && res.error) || "Unknown error"}`);
      return;
    }
    if (lastHotfixCheck) lastHotfixCheck.hasUpdate = false;
    applyLoadedGuidesToGlobal(res.guides, true, !!res.hasBackup);
    updateHotfixStatusUI();
    renderRaidGuidesModalStatus();
    renderDigestTab();
    if (typeof window.ucRefreshHotfixSyncUI === "function") window.ucRefreshHotfixSyncUI();
    if (typeof showToast === "function") showToast(`✓ Stamped raid guides current through ${latestDate}!`);
  };

  window.rgmUndoLastMergeUI = async () => {
    if (!window.wowHub || typeof window.wowHub.undoRaidGuides !== "function") return;
    const res = await window.wowHub.undoRaidGuides();
    if (!res || !res.ok) {
      if (typeof showToast === "function") showToast((res && res.error) || "Nothing to undo.");
      return;
    }
    applyLoadedGuidesToGlobal(res.guides, true, !!res.hasBackup);
    renderRaidGuidesModalStatus();
    renderHistoryTab();
    renderDigestTab();
    if (typeof showToast === "function") showToast("↩ Restored previous raid-guides snapshot!");
  };

  function extractRaidGuidesJson(rawText, extraBlocks) {
    const text = String(rawText || "").trim();
    const candidates = [];
    const fences = [...text.matchAll(/```(?:wowhub-raid-delta|wowhub-raid-guides|json)?\s*([\s\S]*?)```/gi)];
    for (const m of fences) {
      if (m[1] && (m[1].includes('"raids"') || m[1].includes('"bosses"'))) candidates.push(m[1].trim());
    }
    for (const blk of (extraBlocks || [])) {
      if (blk && (blk.includes('"raids"') || blk.includes('"bosses"'))) candidates.push(blk.trim());
    }
    const fb = text.indexOf("{");
    const lb = text.lastIndexOf("}");
    if (fb !== -1 && lb > fb) {
      const slice = text.slice(fb, lb + 1);
      if (slice.includes('"raids"') || slice.includes('"bosses"')) candidates.push(slice);
    }
    for (const cand of candidates) {
      try {
        const cleaned = cand.replace(/,\s*([}\]])/g, "$1");
        const parsed = JSON.parse(cleaned);
        if (!parsed || typeof parsed !== "object") continue;
        if (parsed.raids && parsed.raids.barrow && Array.isArray(parsed.raids.barrow.bosses) && parsed.raids.hyjal && Array.isArray(parsed.raids.hyjal.bosses) && parsed.raids.onyxia && Array.isArray(parsed.raids.onyxia.bosses) && parsed.raids.hyjal.bosses.length >= 10) {
          return { kind: "full", data: parsed };
        }
        if ((parsed.raids && typeof parsed.raids === "object") || parsed.bosses) {
          return { kind: "delta", data: parsed };
        }
      } catch (_) {}
    }
    return null;
  }

  function buildDeltaPreviewHtml(extracted) {
    if (!extracted) return "";
    if (extracted.kind === "full") {
      const r = extracted.data.raids;
      return `<div class="rgm-diff-box"><strong style="color:var(--accent);">Full Legacy Payload Detected</strong> — ${r.barrow.bosses.length} Barrow, ${r.hyjal.bosses.length} Hyjal, ${r.onyxia.bosses.length} Onyxia entries. Existing <code>guildNote</code> &amp; kill checks will be preserved.</div>`;
    }
    const d = extracted.data;
    const rows = [];
    const scanBoss = (rKey, bp) => {
      const list = (typeof RAIDS === "object" && RAIDS[rKey] && RAIDS[rKey].bosses) || [];
      const cur = list.find(b => b.id === bp.id) || { name: bp.name || bp.id || "?", tag: "", raidTips: [] };
      if (bp.tag && bp.tag !== cur.tag) rows.push(`<li><strong>${esc(cur.name)}</strong> · <code>tag</code>: <span style="color:#fca5a5;">${esc(cur.tag || "—")}</span> → <span style="color:#6ee7b7;">${esc(bp.tag)}</span></li>`);
      if (bp.holy) rows.push(`<li><strong>${esc(cur.name)}</strong> · <code>holy</code>: <span style="color:#6ee7b7;">${esc(bp.holy)}</span></li>`);
      if (bp.danger) rows.push(`<li><strong>${esc(cur.name)}</strong> · <code>danger</code>: <span style="color:#fde68a;">${esc(bp.danger)}</span></li>`);
      const added = [...(bp.appendTips || []), ...(bp.raidTips || [])];
      if (added.length) rows.push(`<li><strong>${esc(cur.name)}</strong> · <code>+${added.length} tip(s)</code>: ${esc(added[0].slice(0, 100))}${added.length > 1 ? "…" : ""}</li>`);
    };
    ["barrow", "hyjal", "onyxia"].forEach(rk => {
      const rp = d.raids && d.raids[rk];
      if (!rp) return;
      if (rp.appendDesc) rows.push(`<li><strong>${esc(rk)}</strong> · <code>desc+</code>: ${esc(String(rp.appendDesc).slice(0, 110))}</li>`);
      if (Array.isArray(rp.bosses)) rp.bosses.forEach(bp => scanBoss(rk, bp));
      else if (rp.bosses && typeof rp.bosses === "object") Object.entries(rp.bosses).forEach(([id, bp]) => scanBoss(rk, { id, ...bp }));
    });
    if (Array.isArray(d.bosses)) d.bosses.forEach(bp => scanBoss(bp.raidKey || (String(bp.id).startsWith("hs_") ? "hyjal" : String(bp.id).startsWith("ony_") ? "onyxia" : "barrow"), bp));
    else if (d.bosses && typeof d.bosses === "object") Object.entries(d.bosses).forEach(([id, bp]) => scanBoss(id.startsWith("hs_") ? "hyjal" : id.startsWith("ony_") ? "onyxia" : "barrow", { id, ...bp }));

    return `
      <div class="rgm-diff-box">
        <div style="font-weight:700;color:#6ee7b7;margin-bottom:4px;">⚡ Targeted Delta Preview (${rows.length} change${rows.length === 1 ? "" : "s"} — untouched bosses preserved!)</div>
        ${rows.length ? `<ul class="rgm-hist-details">${rows.slice(0, 12).join("")}</ul>` : `<div style="font-size:11.5px;color:var(--muted);">Metadata-only stamp or empty boss diff.</div>`}
      </div>
    `;
  }

  function updateRgmJsonValidationUI() {
    const ta = document.getElementById("rgmJsonInput");
    const statusEl = document.getElementById("rgmJsonStatusLine");
    const previewEl = document.getElementById("rgmDiffPreviewMount");
    const saveBtn = document.getElementById("btnRgmSaveFoot");
    if (!ta) return;

    const raw = (ta.value || "").trim();
    const extracted = raw ? extractRaidGuidesJson(raw, pendingGuideCodeBlocks) : null;

    if (extracted) {
      if (statusEl) {
        statusEl.className = "rgm-json-status ok";
        statusEl.textContent = extracted.kind === "delta"
          ? `✓ Valid compact wowhub-raid-delta JSON ready (${extracted.data.hotfixDate || "live merge"})`
          : `✓ Valid full wowhub-raid-guides JSON ready (${extracted.data.hotfixDate || "full replace"})`;
      }
      if (previewEl) previewEl.innerHTML = buildDeltaPreviewHtml(extracted);
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = extracted.kind === "delta" ? "💾 Merge Delta Live" : "💾 Save Full Guides Live";
      }
    } else {
      if (statusEl) {
        statusEl.className = raw ? "rgm-json-status warn" : "rgm-json-status";
        statusEl.textContent = raw
          ? "⚠ JSON not recognized yet — include raids.{barrow|hyjal|onyxia} or a flat bosses map."
          : "Paste or capture a wowhub-raid-delta (or full wowhub-raid-guides) JSON block above.";
      }
      if (previewEl) previewEl.innerHTML = "";
      if (saveBtn) saveBtn.disabled = true;
    }
  }

  window.rgmPasteSampleDelta = () => {
    const ta = document.getElementById("rgmJsonInput");
    if (!ta) return;
    ta.value = JSON.stringify({
      hotfixDate: "2026-12-18",
      hotfixLabel: "Dec 18 Hotfix Delta",
      sourceNote: "Blizzard #24315281 verified fixes",
      raids: {
        barrow: {
          bosses: [
            {
              id: "bd_sonya",
              appendTips: ["Dec 18 Fix: Players no longer get stuck in combat inside Seat of the Raven; Cache of the Wardens spawns unlocked for all participants."]
            },
            {
              id: "bd_well",
              appendTips: ["Dec 17–18 Fix: Casting is no longer blocked when both Power Overwhelming and Clearcasting are active."]
            }
          ]
        },
        hyjal: {
          appendDesc: "Dec 14–18 Fix: Underdusk Frenzies melee power significantly reduced."
        }
      }
    }, null, 2);
    updateRgmJsonValidationUI();
  };

  window.openRaidGuidesModal = async function (opts = {}) {
    enhanceRaidGuidesModalUi();
    if (window.wowHub && typeof window.wowHub.getRaidGuidesStatus === "function") {
      try {
        const st = await window.wowHub.getRaidGuidesStatus();
        if (st && st.ok) {
          rgmHasBackup = !!st.hasBackup;
          rgmMergeHistory = Array.isArray(st.mergeHistory) ? st.mergeHistory : rgmMergeHistory;
        }
      } catch (_) {}
    }
    rgmDigestBossFilter = (opts && opts.bossId) ? String(opts.bossId) : "";
    if (rgmDigestBossFilter) rgmDigestCat = "matched";
    renderRaidGuidesModalStatus();
    const ta = document.getElementById("rgmJsonInput");
    if (ta) ta.value = "";
    updateRgmJsonValidationUI();
    window.rgmSwitchTab((opts && opts.tab) || "digest");
    if (typeof openModal === "function") openModal("raidGuidesModal");
  };

  window.askGeminiForRaidGuideUpdate = function () {
    const latestUrl = (lastHotfixCheck && lastHotfixCheck.latestUrl)
      || "https://foreverchanges.pro/patch-notes";
    const bossIds = [
      "Barrow Deeps: bd_chillhowl, bd_tangleclaw, bd_khalith, bd_well, bd_amethrax, bd_ravus, bd_dellynar, bd_sonya",
      "Hyjal Summit: hs_bandalar, hs_gloomlurker, hs_gharalis, hs_kathris, hs_anara, hs_minderel, hs_stillwind, hs_decay, hs_battalion, hs_sylvestris, hs_council, hs_nythus, hs_wildking",
      "Onyxia's Lair: ony_p1, ony_p2, ony_p3"
    ].join(" | ");
    const prompt = [
      `Check WoW: Forever hotfixes and raid tuning changes (especially ${latestUrl} and Blizzard's running hotfix post #24315281) strictly since ${loadedGuideMeta.hotfixDate}.`,
      `Return ONLY a compact DELTA JSON block labeled \`wowhub-raid-delta\` containing ONLY bosses/raids that actually changed (do NOT repeat unchanged bosses!):`,
      "```wowhub-raid-delta",
      JSON.stringify({
        hotfixDate: new Date().toISOString().slice(0, 10),
        hotfixLabel: "Short Date Label",
        sourceNote: "Source citation",
        raids: {
          barrow: {
            appendDesc: "Optional new raid-wide / trash / loot note",
            bosses: [
              {
                id: "bd_sonya",
                tag: "Optional short updated badge",
                appendTips: ["New verified hotfix tip to prepend to boss card"],
                holy: "Optional updated healer note (omit if unchanged)"
              }
            ]
          }
        }
      }, null, 2),
      "```",
      `Valid boss IDs: ${bossIds}. Omit any unchanged field or unchanged boss. Output valid JSON with no comments or trailing commas.`
    ].join("\n\n");

    if (typeof closeAllModals === "function") closeAllModals();
    if (typeof sendContextToGemini === "function") {
      sendContextToGemini(prompt, "Raid Guide Delta Request");
    }
  };

  window.captureRaidGuidesFromGemini = async function () {
    if (!window.wowHub || typeof window.wowHub.captureGeminiResponse !== "function") return;
    const res = await window.wowHub.captureGeminiResponse();
    if (!res || !res.ok) {
      if (typeof showToast === "function") showToast((res && res.error) || "No Gemini response captured yet.");
      return;
    }
    pendingGuideCodeBlocks = [...(res.routeCodeBlocks || []), ...(res.codeBlocks || [])];
    const extracted = extractRaidGuidesJson(res.rawText || "", pendingGuideCodeBlocks);
    const ta = document.getElementById("rgmJsonInput");
    if (ta) {
      ta.value = extracted ? JSON.stringify(extracted.data, null, 2) : (res.rawText || "");
    }
    updateRgmJsonValidationUI();
    if (typeof showToast === "function") {
      showToast(extracted
        ? `✅ Captured valid ${extracted.kind === "delta" ? "wowhub-raid-delta" : "full wowhub-raid-guides"} JSON — check the diff preview & click Merge Live!`
        : "Captured Gemini text — verify valid JSON before merging.");
    }
  };

  window.saveRaidGuidesFromModal = async function () {
    const raw = (document.getElementById("rgmJsonInput")?.value || "").trim();
    const extracted = extractRaidGuidesJson(raw, pendingGuideCodeBlocks);
    if (!extracted) {
      if (typeof showToast === "function") showToast("Could not parse valid delta or full raid guides JSON.");
      return;
    }

    let res;
    if (extracted.kind === "delta" && typeof window.wowHub.mergeRaidGuidesDelta === "function") {
      res = await window.wowHub.mergeRaidGuidesDelta(extracted.data);
    } else {
      res = await window.wowHub.saveRaidGuides(extracted.data);
    }

    if (!res || !res.ok) {
      if (typeof showToast === "function") showToast(`Merge failed: ${(res && res.error) || "Unknown error"}`);
      return;
    }
    applyLoadedGuidesToGlobal(res.guides, true, !!res.hasBackup);
    if (lastHotfixCheck && res.guides.hotfixDate >= (lastHotfixCheck.latestDate || "")) {
      lastHotfixCheck.hasUpdate = false;
    }
    updateHotfixStatusUI();
    pendingGuideCodeBlocks = [];
    if (typeof closeAllModals === "function") closeAllModals();
    if (typeof showToast === "function") {
      showToast(res.noOp
        ? "No new changes to merge (all items already present)."
        : `✅ Merged live into raid-guides-custom.json (${res.guides.hotfixLabel})!`);
    }
  };

  window.resetRaidGuidesToBundled = async function () {
    const res = await window.wowHub.resetRaidGuides();
    if (res && res.ok && res.guides) {
      rgmHasBackup = false;
      rgmMergeHistory = [];
      applyLoadedGuidesToGlobal(res.guides, false, false);
      renderRaidGuidesModalStatus();
      renderHistoryTab();
      renderDigestTab();
      if (typeof showToast === "function") showToast("Restored bundled Raid Prep Hub guides.");
    }
  };

  // ---------------------------------------------------------------------------
  // 6. Bootstrap on DOM Ready
  // ---------------------------------------------------------------------------
  window.addEventListener("DOMContentLoaded", () => {
    installBossRenderDecorator();
    setTimeout(async () => {
      installBossRenderDecorator();
      try {
        if (window.wowHub && typeof window.wowHub.loadRaidGuides === "function") {
          const res = await window.wowHub.loadRaidGuides();
          if (res && res.ok && res.guides) {
            applyLoadedGuidesToGlobal(res.guides, res.isCustom, !!res.hasBackup);
            if (typeof window.ucRefreshHotfixSyncUI === "function") window.ucRefreshHotfixSyncUI();
          }
        }
      } catch (_) {}

      enforceTuesdayWeeklyReset(true);

      const resetHintEl = document.getElementById("raidAutoResetHint");
      if (resetHintEl) {
        const curReset = getCurrentWeeklyResetMs(Date.now());
        resetHintEl.textContent = `Week of ${formatResetDateShort(curReset)} · Auto-resets Tue 7 AM PST`;
      }
      decorateBossCardsWithHotfixBadges();
    }, 500);
  });
})();
