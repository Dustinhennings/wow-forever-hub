// ==============================================================================
// Warcraft Logs Forever Analyzer (v1.24.0)
// Modular add-on panel for WoWForeverHub — Full Raid Night & Boss-by-Boss Audit
// • v1.24.0: Deduplicated recent report chips, grouped Inner Focus pairings,
//   scheduleSave() persistence, class-gated Priest diagnostics & HubRouter hook
// ==============================================================================
(function () {
  const WCL_VERSION = "1.24.0";
  const ALL_BOSSES_VALUE = "ALL_BOSSES";

  const LITANY_HEAL_SPELLS = new Set([
    "greater heal",
    "flash heal",
    "heal",
    "lesser heal",
    "renew",
    "prayer of mending",
    "prayer of healing",
    "holy nova",
    "penance"
  ]);

  let wclState = {
    report: null,
    selectedFightId: ALL_BOSSES_VALUE,
    selectedPlayerId: null,
    includeTrash: false,
    lastAnalysis: null,
    recentReports: []
  };

  function getWclConfig() {
    if (typeof state === "object" && state) {
      if (!state.wcl) {
        state.wcl = {
          clientId: "",
          clientSecret: "",
          charName: "Stunna Shadez",
          serverSlug: "normal",
          serverRegion: "US",
          recentReports: []
        };
      }
      return state.wcl;
    }
    return {
      clientId: "",
      clientSecret: "",
      charName: "Stunna Shadez",
      serverSlug: "normal",
      serverRegion: "US",
      recentReports: []
    };
  }

  function persistWclConfig() {
    try {
      if (typeof scheduleSave === "function") {
        scheduleSave();
      } else if (typeof persistState === "function") {
        persistState();
      } else if (typeof saveState === "function") {
        saveState();
      } else if (window.wowHub && typeof state === "object" && state) {
        window.wowHub.saveState(state);
      }
    } catch (_) {}
  }

  function notify(msg) {
    if (typeof showToast === "function") showToast(msg);
  }

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtNum(n) {
    const v = Number(n || 0);
    if (v >= 1000000) return (v / 1000000).toFixed(2) + "M";
    if (v >= 1000) return (v / 1000).toFixed(1) + "k";
    return String(Math.round(v));
  }

  function fmtDuration(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(s / 60);
    const r = String(s % 60).padStart(2, "0");
    return `${m}:${r}`;
  }

  function formatGroupedPairings(list) {
    if (!Array.isArray(list) || !list.length) return "";
    const counts = new Map();
    list.forEach(sp => {
      const clean = String(sp || "").trim();
      if (!clean) return;
      counts.set(clean, (counts.get(clean) || 0) + 1);
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4)
      .map(([sp, cnt]) => (cnt > 1 ? `${sp} ×${cnt}` : sp))
      .join(", ");
  }

  function setStatus(msg, kind = "") {
    const el = document.getElementById("wclStatusMsg");
    if (!el) return;
    if (!msg) {
      el.style.display = "none";
      return;
    }
    el.style.display = "block";
    el.className = "wcl-status-msg" + (kind ? " " + kind : "");
    el.textContent = msg;
  }

  function updateVersionBadge() {
    const badge = document.getElementById("appVersionBadge");
    if (!badge) return;
    const cur = (badge.textContent || "").trim().replace(/^v/i, "");
    if (typeof pickHigherVersion === "function") {
      badge.textContent = "v" + pickHigherVersion(cur, WCL_VERSION);
    } else if (!cur) {
      badge.textContent = "v" + WCL_VERSION;
    }
  }

  function hookSwitchMode() {
    if (window.HubRouter && typeof window.HubRouter.register === "function") {
      window.HubRouter.register("logs", {
        navId: "nav-logs",
        panelId: "panel-logs",
        onEnter: () => renderWclPanel()
      });
      return;
    }

    const orig = window.switchMode;
    if (typeof orig !== "function" || orig._wclHooked) return;
    const wrapped = function (mode) {
      const navLogs = document.getElementById("nav-logs");
      const panelLogs = document.getElementById("panel-logs");
      if (mode === "logs") {
        document.querySelectorAll(".side-item").forEach(el => el.classList.remove("active"));
        document.querySelectorAll(".local-panel").forEach(el => el.classList.remove("active"));
        if (navLogs) navLogs.classList.add("active");
        if (panelLogs) panelLogs.classList.add("active");
        const wv = document.getElementById("webViewport");
        if (wv) wv.style.display = "none";
        const tb = document.getElementById("browserTabBar");
        if (tb) tb.style.display = "none";
        if (window.wowHub && window.wowHub.setWebVisible) {
          window.wowHub.setWebVisible(false);
        }
        if (typeof state === "object" && state) state.activeMode = "logs";
        renderWclPanel();
        return;
      }
      if (navLogs) navLogs.classList.remove("active");
      if (panelLogs) panelLogs.classList.remove("active");
      return orig.apply(this, arguments);
    };
    wrapped._wclHooked = true;
    window.switchMode = wrapped;
  }

  function renderWclPanel() {
    const cfg = getWclConfig();
    const idEl = document.getElementById("wclClientIdInput");
    const secEl = document.getElementById("wclClientSecretInput");
    const charEl = document.getElementById("wclCharNameInput");
    const srvEl = document.getElementById("wclServerInput");
    const regEl = document.getElementById("wclRegionSelect");

    if (idEl && !idEl.value) idEl.value = cfg.clientId || "";
    if (secEl && !secEl.value) secEl.value = cfg.clientSecret || "";
    if (charEl && !charEl.value) charEl.value = cfg.charName || "Stunna Shadez";
    if (srvEl && !srvEl.value) srvEl.value = cfg.serverSlug || "normal";
    if (regEl) regEl.value = cfg.serverRegion || "US";

    const badge = document.getElementById("wclAuthBadge");
    if (badge) {
      if (cfg.clientId && cfg.clientSecret) {
        badge.textContent = "API Ready";
        badge.className = "tag green";
      } else {
        badge.textContent = "API Keys Needed";
        badge.className = "tag gold";
      }
    }
    renderRecentReports();
  }

  function renderRecentReports() {
    const mount = document.getElementById("wclRecentReportsMount");
    if (!mount) return;
    const cfg = getWclConfig();
    const list = wclState.recentReports.length ? wclState.recentReports : (cfg.recentReports || []);
    if (!list.length) {
      mount.innerHTML = `<span style="font-size:11.5px;color:var(--muted);">No recent reports fetched yet. Paste a report URL above or click <strong>Fetch My Logs</strong>.</span>`;
      return;
    }
    mount.innerHTML = list.map(r => {
      const dt = r.startTime ? new Date(r.startTime).toLocaleDateString([], { month: "short", day: "numeric" }) : "";
      const zone = String(r.zoneName || "Raid").trim();
      const title = String(r.title || r.code || "").trim();
      const zoneLow = zone.toLowerCase();
      const titleLow = title.toLowerCase();
      const isDuplicateTitle = !title || titleLow === zoneLow || zoneLow.includes(titleLow) || titleLow.includes(zoneLow);
      const primaryLabel = title.length >= zone.length && isDuplicateTitle ? title : zone;
      const secondaryHtml = !isDuplicateTitle ? `<span>${escHtml(title)}</span>` : "";
      return `<button type="button" class="wcl-recent-chip" onclick="wclLoadReportByCode('${escHtml(r.code)}')" title="${escHtml(title)} (${escHtml(r.code)})">
        <strong style="color:var(--gold);">${escHtml(primaryLabel)}</strong>
        ${secondaryHtml}
        <span style="color:var(--muted);">${escHtml(dt)}</span>
      </button>`;
    }).join("");
  }

  window.wclSaveCredentials = function () {
    const cfg = getWclConfig();
    cfg.clientId = (document.getElementById("wclClientIdInput")?.value || "").trim();
    cfg.clientSecret = (document.getElementById("wclClientSecretInput")?.value || "").trim();
    cfg.charName = (document.getElementById("wclCharNameInput")?.value || "Stunna Shadez").trim();
    cfg.serverSlug = (document.getElementById("wclServerInput")?.value || "normal").trim().toLowerCase();
    cfg.serverRegion = (document.getElementById("wclRegionSelect")?.value || "US").trim().toUpperCase();
    persistWclConfig();
    renderWclPanel();
    notify("Saved Warcraft Logs API credentials locally to save.json");
  };

  window.wclTestConnection = async function () {
    window.wclSaveCredentials();
    const cfg = getWclConfig();
    setStatus("Testing Warcraft Logs v2 OAuth connection...", "");
    const res = await window.wowHub.wclTestAuth({
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret
    });
    if (!res || !res.ok) {
      setStatus("Connection failed: " + ((res && res.error) || "Unknown error"), "err");
      return;
    }
    const rl = res.rateLimit;
    const rlTxt = rl ? ` (API quota: ${Math.round(rl.pointsSpentThisHour)} / ${rl.limitPerHour} pts used this hour)` : "";
    setStatus("Connected to forever.warcraftlogs.com API v2!" + rlTxt, "ok");
  };

  window.wclFetchCharacterReports = async function () {
    window.wclSaveCredentials();
    const cfg = getWclConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      setStatus("Enter your WCL Client ID & Client Secret in API Settings first.", "err");
      return;
    }
    setStatus(`Fetching recent Forever logs for ${cfg.charName} (${cfg.serverRegion}-${cfg.serverSlug})...`, "");
    const res = await window.wowHub.wclCharacterReports({
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret,
      name: cfg.charName,
      serverSlug: cfg.serverSlug,
      serverRegion: cfg.serverRegion
    });
    if (!res || !res.ok) {
      setStatus((res && res.error) || "Could not fetch character reports.", "err");
      return;
    }
    wclState.recentReports = res.reports || [];
    cfg.recentReports = wclState.recentReports.slice(0, 8);
    persistWclConfig();
    renderRecentReports();
    setStatus(`Found ${wclState.recentReports.length} recent reports for ${res.character.name}. Click any report below to analyze.`, "ok");
  };

  window.wclLoadReportByCode = function (code) {
    const inp = document.getElementById("wclReportUrlInput");
    if (inp) inp.value = `https://forever.warcraftlogs.com/reports/${code}`;
    window.wclLoadReport();
  };

  window.wclLoadReport = async function () {
    const cfg = getWclConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      setStatus("Enter your WCL Client ID & Client Secret in API Settings first.", "err");
      return;
    }
    const input = (document.getElementById("wclReportUrlInput")?.value || "").trim();
    if (!input) {
      setStatus("Paste a forever.warcraftlogs.com/reports/... URL or report code first.", "err");
      return;
    }
    setStatus("Loading report fights and roster from Warcraft Logs Forever...", "");
    const res = await window.wowHub.wclReportOverview({
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret,
      reportInput: input
    });
    if (!res || !res.ok) {
      setStatus((res && res.error) || "Could not load report.", "err");
      return;
    }

    wclState.report = res.report;
    wclState.lastAnalysis = null;

    // Auto-select player (match saved charName or first Priest)
    const players = res.report.players || [];
    const targetLow = (cfg.charName || "stunna").toLowerCase();
    let pickedPlayer = players.find(p => p.name.toLowerCase() === targetLow)
      || players.find(p => p.name.toLowerCase().includes(targetLow.split(" ")[0]))
      || players.find(p => (p.className || "").toLowerCase() === "priest")
      || players[0];
    wclState.selectedPlayerId = pickedPlayer ? pickedPlayer.id : null;

    // Default to Entire Raid Night (All Boss Pulls: Kills + Wipes) when multiple boss pulls exist
    const bosses = (res.report.fights || []).filter(f => f.isBoss);
    if (bosses.length >= 1) {
      wclState.selectedFightId = ALL_BOSSES_VALUE;
    } else {
      const first = (res.report.fights || [])[0];
      wclState.selectedFightId = first ? String(first.id) : null;
    }

    populateFightAndPlayerSelects();
    document.getElementById("wclReportControls").style.display = "block";
    const kills = bosses.filter(b => b.kill).length;
    const wipes = bosses.length - kills;
    setStatus(`Loaded "${res.report.title}" (${res.report.zoneName}) — ${kills} kills, ${wipes} wipes found.`, "ok");

    if (wclState.selectedFightId && wclState.selectedPlayerId) {
      window.wclRunFightAnalysis();
    }
  };

  function populateFightAndPlayerSelects() {
    const rep = wclState.report;
    if (!rep) return;

    const fightSel = document.getElementById("wclFightSelect");
    const playerSel = document.getElementById("wclPlayerSelect");
    const bosses = (rep.fights || []).filter(f => f.isBoss);
    const fights = (rep.fights || []).filter(f => wclState.includeTrash || f.isBoss);

    if (fightSel) {
      const kills = bosses.filter(b => b.kill).length;
      const wipes = bosses.length - kills;
      const opts = [];
      if (bosses.length > 0) {
        opts.push(
          `<option value="${ALL_BOSSES_VALUE}" ${String(wclState.selectedFightId) === ALL_BOSSES_VALUE ? "selected" : ""}>🏆 Entire Raid Night — All Boss Pulls (${kills} Kills, ${wipes} Wipes)</option>`
        );
      }
      fights.forEach(f => {
        const tag = f.isBoss ? (f.kill ? "KILL" : `Wipe ${Math.round((f.bossPercentage || 0) / 100)}%`) : "Trash";
        opts.push(
          `<option value="${f.id}" ${String(f.id) === String(wclState.selectedFightId) ? "selected" : ""}>${escHtml(f.name)} — ${tag} (${fmtDuration(f.durationSec)})</option>`
        );
      });
      fightSel.innerHTML = opts.join("");
    }

    if (playerSel) {
      const sorted = [...(rep.players || [])].sort((a, b) => a.name.localeCompare(b.name));
      playerSel.innerHTML = sorted.map(p =>
        `<option value="${p.id}" ${p.id === wclState.selectedPlayerId ? "selected" : ""}>${escHtml(p.name)} (${escHtml(p.className || "Player")})</option>`
      ).join("");
    }
  }

  window.wclToggleIncludeTrash = function (checked) {
    wclState.includeTrash = !!checked;
    populateFightAndPlayerSelects();
  };

  window.wclInspectSingleFight = function (fightId) {
    const fightSel = document.getElementById("wclFightSelect");
    if (fightSel) fightSel.value = String(fightId);
    wclState.selectedFightId = String(fightId);
    window.wclRunFightAnalysis();
  };

  window.wclBackToRaidNight = function () {
    const fightSel = document.getElementById("wclFightSelect");
    if (fightSel) fightSel.value = ALL_BOSSES_VALUE;
    wclState.selectedFightId = ALL_BOSSES_VALUE;
    window.wclRunFightAnalysis();
  };

  window.wclRunFightAnalysis = async function () {
    const rep = wclState.report;
    if (!rep) return;
    const cfg = getWclConfig();
    const rawFightVal = String(document.getElementById("wclFightSelect")?.value || wclState.selectedFightId || "");
    const playerId = Number(document.getElementById("wclPlayerSelect")?.value || wclState.selectedPlayerId);
    const player = (rep.players || []).find(p => p.id === playerId);
    if (!player) return;

    wclState.selectedFightId = rawFightVal;
    wclState.selectedPlayerId = playerId;

    // Entire Raid Night Mode
    if (rawFightVal === ALL_BOSSES_VALUE) {
      const bosses = (rep.fights || []).filter(f => f.isBoss);
      if (!bosses.length) {
        setStatus("No boss pulls found in this report.", "err");
        return;
      }
      setStatus(`Analyzing entire raid night for ${player.name} (${bosses.length} boss pulls incl. wipes)...`, "");
      const res = await window.wowHub.wclFightAnalysis({
        mode: "raid-night",
        clientId: cfg.clientId,
        clientSecret: cfg.clientSecret,
        reportCode: rep.code,
        fights: bosses,
        sourceId: player.id
      });
      if (!res || !res.ok) {
        setStatus((res && res.error) || "Failed to analyze raid night.", "err");
        return;
      }
      const nightAnalysis = computeRaidNightAnalysis(rep, bosses, player, res);
      wclState.lastAnalysis = nightAnalysis;
      renderRaidNightResults(nightAnalysis);
      setStatus(`Full raid night analysis ready for ${player.name} (${bosses.length} boss pulls).`, "ok");
      return;
    }

    // Single Fight Mode
    const fightId = Number(rawFightVal);
    const fight = (rep.fights || []).find(f => f.id === fightId);
    if (!fight) return;

    setStatus(`Analyzing ${player.name} on ${fight.name} (${fmtDuration(fight.durationSec)})...`, "");
    const res = await window.wowHub.wclFightAnalysis({
      mode: "single",
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret,
      reportCode: rep.code,
      fightId: fight.id,
      sourceId: player.id,
      startTime: fight.startTime,
      endTime: fight.endTime
    });

    if (!res || !res.ok) {
      setStatus((res && res.error) || "Failed to analyze fight.", "err");
      return;
    }

    const analysis = computeSingleFightMetrics(rep, fight, player, res);
    analysis.mode = "single";
    wclState.lastAnalysis = analysis;
    renderSingleAnalysisResults(analysis);
    setStatus(`Analysis complete for ${player.name} on ${fight.name}.`, "ok");
  };

  function computeCastDiagnostics(castEvents, abilityMap) {
    const castOnly = (castEvents || []).filter(ev => ev.type === "cast");
    let lastHealName = "";
    let litanyEligible = 0;
    let litanyTriggered = 0;
    const repeatCounts = {};
    let innerFocusCasts = 0;
    const innerFocusPaired = [];

    for (let i = 0; i < castOnly.length; i++) {
      const ev = castOnly[i];
      const spName = abilityMap[ev.abilityGameID] || "";
      const low = spName.toLowerCase();

      if (low === "inner focus") {
        innerFocusCasts++;
        const nextEv = castOnly[i + 1];
        if (nextEv && abilityMap[nextEv.abilityGameID]) {
          innerFocusPaired.push(abilityMap[nextEv.abilityGameID]);
        }
        continue;
      }

      if (LITANY_HEAL_SPELLS.has(low)) {
        if (lastHealName) {
          litanyEligible++;
          if (low !== lastHealName) {
            litanyTriggered++;
          } else {
            repeatCounts[spName] = (repeatCounts[spName] || 0) + 1;
          }
        }
        lastHealName = low;
      }
    }

    return {
      litanyEligible,
      litanyTriggered,
      litanyPct: litanyEligible > 0 ? (litanyTriggered / litanyEligible) * 100 : 0,
      repeatCounts,
      innerFocusCasts,
      innerFocusPaired
    };
  }

  function computeSingleFightMetrics(report, fight, player, raw) {
    const durationSec = Math.max(1, (raw.totalTimeMs || (fight.durationSec * 1000)) / 1000);
    const durationMin = durationSec / 60;

    const spells = (raw.playerEntries || []).map(e => {
      const total = Number(e.total || 0);
      const overheal = Number(e.overheal || 0);
      const gross = total + overheal;
      const ohPct = gross > 0 ? (overheal / gross) * 100 : 0;
      const casts = Number(e.uses || 0);
      const hits = Number(e.hitCount || 0) + Number(e.tickCount || 0);
      return {
        name: e.name || "Unknown",
        total,
        overheal,
        ohPct,
        casts,
        cpm: casts / durationMin,
        hits,
        avgCast: casts > 0 ? total / casts : 0,
        hps: total / durationSec
      };
    }).sort((a, b) => b.total - a.total);

    const totalHealing = spells.reduce((s, x) => s + x.total, 0);
    const totalOverheal = spells.reduce((s, x) => s + x.overheal, 0);
    const overallOhPct = (totalHealing + totalOverheal) > 0 ? (totalOverheal / (totalHealing + totalOverheal)) * 100 : 0;
    const hps = totalHealing / durationSec;
    spells.forEach(s => { s.sharePct = totalHealing > 0 ? (s.total / totalHealing) * 100 : 0; });

    const raidHealers = (raw.raidEntries || [])
      .map(e => {
        const tot = Number(e.total || 0);
        const oh = Number(e.overheal || 0);
        const gross = tot + oh;
        return {
          id: e.id,
          name: e.name || "Unknown",
          className: e.type || "",
          total: tot,
          hps: tot / durationSec,
          ohPct: gross > 0 ? (oh / gross) * 100 : 0
        };
      })
      .filter(h => h.hps >= 25 || h.id === player.id)
      .sort((a, b) => b.total - a.total);

    const raidTotal = raidHealers.reduce((s, x) => s + x.total, 0);
    raidHealers.forEach(h => { h.sharePct = raidTotal > 0 ? (h.total / raidTotal) * 100 : 0; });
    const myRank = raidHealers.findIndex(h => h.id === player.id) + 1;

    const deathEntries = raw.deathEntries || [];
    const raidDeaths = deathEntries.length;
    const myDeathEntry = deathEntries.find(d => d.id === player.id || (d.name && d.name.toLowerCase() === player.name.toLowerCase()));
    const playerDied = !!myDeathEntry;
    const deathCause = (myDeathEntry && myDeathEntry.death && myDeathEntry.death.ability && myDeathEntry.death.ability.name) || "";

    const castDiag = computeCastDiagnostics(raw.castEvents || [], raw.abilityMap || {});
    const topRepeat = Object.entries(castDiag.repeatCounts).sort((a, b) => b[1] - a[1])[0] || null;

    const pom = spells.find(s => s.name.toLowerCase() === "prayer of mending");
    const fh = spells.find(s => s.name.toLowerCase() === "flash heal");
    const hb = spells.find(s => s.name.toLowerCase() === "holy binding");
    const healTrap = spells.find(s => s.name.toLowerCase() === "heal");

    return {
      report,
      fight,
      player,
      durationSec,
      durationMin,
      totalHealing,
      hps,
      overallOhPct,
      myRank,
      healerCount: raidHealers.length,
      spells,
      raidHealers,
      raidDeaths,
      playerDied,
      deathCause,
      diagnostics: {
        pomCpm: pom ? pom.cpm : 0,
        pomCasts: pom ? pom.casts : 0,
        pomHits: pom ? pom.hits : 0,
        pomBounces: pom && pom.casts > 0 ? pom.hits / pom.casts : 0,
        litanyPct: castDiag.litanyPct,
        litanyTriggered: castDiag.litanyTriggered,
        litanyEligible: castDiag.litanyEligible,
        repeatCounts: castDiag.repeatCounts,
        topRepeat,
        fhCasts: fh ? fh.casts : 0,
        fhShare: (fh ? fh.sharePct : 0) + (hb ? hb.sharePct : 0),
        hbHealing: hb ? hb.total : 0,
        healTrapCasts: healTrap ? healTrap.casts : 0,
        innerFocusCasts: castDiag.innerFocusCasts,
        innerFocusMax: Math.max(1, Math.floor(durationSec / 180) + 1),
        innerFocusPaired: castDiag.innerFocusPaired
      }
    };
  }

  function computeRaidNightAnalysis(report, bosses, player, raw) {
    const abilityMap = raw.abilityMap || {};
    const fightLookup = new Map(bosses.map(f => [f.id, f]));

    const fightResults = (raw.perFight || []).map(pf => {
      const f = fightLookup.get(pf.fightId);
      if (!f) return null;
      return computeSingleFightMetrics(report, f, player, {
        totalTimeMs: pf.totalTimeMs,
        playerEntries: pf.playerEntries,
        raidEntries: pf.raidEntries,
        deathEntries: pf.deathEntries,
        castEvents: pf.castEvents,
        abilityMap
      });
    }).filter(Boolean);

    const totalDurationSec = Math.max(1, fightResults.reduce((s, r) => s + r.durationSec, 0));
    const totalDurationMin = totalDurationSec / 60;

    const spells = (raw.playerEntries || []).map(e => {
      const total = Number(e.total || 0);
      const overheal = Number(e.overheal || 0);
      const gross = total + overheal;
      const ohPct = gross > 0 ? (overheal / gross) * 100 : 0;
      const casts = Number(e.uses || 0);
      const hits = Number(e.hitCount || 0) + Number(e.tickCount || 0);
      return {
        name: e.name || "Unknown",
        total,
        overheal,
        ohPct,
        casts,
        cpm: casts / totalDurationMin,
        hits,
        avgCast: casts > 0 ? total / casts : 0,
        hps: total / totalDurationSec
      };
    }).sort((a, b) => b.total - a.total);

    const totalHealing = spells.reduce((s, x) => s + x.total, 0);
    const totalOverheal = spells.reduce((s, x) => s + x.overheal, 0);
    const overallOhPct = (totalHealing + totalOverheal) > 0 ? (totalOverheal / (totalHealing + totalOverheal)) * 100 : 0;
    const hps = totalHealing / totalDurationSec;
    spells.forEach(s => { s.sharePct = totalHealing > 0 ? (s.total / totalHealing) * 100 : 0; });

    const raidHealers = (raw.raidEntries || [])
      .map(e => {
        const tot = Number(e.total || 0);
        const oh = Number(e.overheal || 0);
        const gross = tot + oh;
        return {
          id: e.id,
          name: e.name || "Unknown",
          className: e.type || "",
          total: tot,
          hps: tot / totalDurationSec,
          ohPct: gross > 0 ? (oh / gross) * 100 : 0
        };
      })
      .filter(h => h.hps >= 25 || h.id === player.id)
      .sort((a, b) => b.total - a.total);

    const raidTotal = raidHealers.reduce((s, x) => s + x.total, 0);
    raidHealers.forEach(h => { h.sharePct = raidTotal > 0 ? (h.total / raidTotal) * 100 : 0; });
    const myRank = raidHealers.findIndex(h => h.id === player.id) + 1;

    let litanyTriggered = 0;
    let litanyEligible = 0;
    const aggRepeats = {};
    let innerFocusCasts = 0;
    let innerFocusMax = 0;
    const innerFocusPaired = [];

    fightResults.forEach(fr => {
      litanyTriggered += fr.diagnostics.litanyTriggered;
      litanyEligible += fr.diagnostics.litanyEligible;
      innerFocusCasts += fr.diagnostics.innerFocusCasts;
      innerFocusMax += fr.diagnostics.innerFocusMax;
      fr.diagnostics.innerFocusPaired.forEach(p => innerFocusPaired.push(p));
      Object.entries(fr.diagnostics.repeatCounts || {}).forEach(([k, v]) => {
        aggRepeats[k] = (aggRepeats[k] || 0) + v;
      });
    });

    const litanyPct = litanyEligible > 0 ? (litanyTriggered / litanyEligible) * 100 : 0;
    const topRepeat = Object.entries(aggRepeats).sort((a, b) => b[1] - a[1])[0] || null;

    const pom = spells.find(s => s.name.toLowerCase() === "prayer of mending");
    const fh = spells.find(s => s.name.toLowerCase() === "flash heal");
    const hb = spells.find(s => s.name.toLowerCase() === "holy binding");
    const healTrap = spells.find(s => s.name.toLowerCase() === "heal");

    const killCount = fightResults.filter(r => r.fight.kill).length;
    const wipeCount = fightResults.length - killCount;

    return {
      mode: "raid-night",
      report,
      player,
      killCount,
      wipeCount,
      pullCount: fightResults.length,
      durationSec: totalDurationSec,
      durationMin: totalDurationMin,
      totalHealing,
      hps,
      overallOhPct,
      myRank,
      healerCount: raidHealers.length,
      spells,
      raidHealers,
      fightResults,
      diagnostics: {
        pomCpm: pom ? pom.cpm : 0,
        pomCasts: pom ? pom.casts : 0,
        pomBounces: pom && pom.casts > 0 ? pom.hits / pom.casts : 0,
        litanyPct,
        litanyTriggered,
        litanyEligible,
        topRepeat,
        fhCasts: fh ? fh.casts : 0,
        fhShare: (fh ? fh.sharePct : 0) + (hb ? hb.sharePct : 0),
        hbHealing: hb ? hb.total : 0,
        healTrapCasts: healTrap ? healTrap.casts : 0,
        innerFocusCasts,
        innerFocusMax,
        innerFocusPaired
      }
    };
  }

  function isPriestPlayer(player) {
    const cls = String((player && player.className) || "").trim();
    return !cls || /priest/i.test(cls);
  }

  function renderDiagnosticCardsHtml(d, player) {
    if (!isPriestPlayer(player)) {
      const clsName = (player && player.className) || "Non-Priest";
      return `
        <div class="wcl-class-note">
          <span>Inspecting <strong>${escHtml((player && player.name) || "Player")} (${escHtml(clsName)})</strong> — Holy Priest–specific diagnostics (PoM CPM, Litany of Light, Inner Focus) are hidden for non-Priest classes.</span>
          <span class="tag muted">General Healing View</span>
        </div>
      `;
    }

    const pomClass = d.pomCpm >= 4.2 ? "good" : (d.pomCpm >= 3.0 ? "warn" : "bad");
    const litClass = d.litanyPct >= 70 ? "good" : (d.litanyPct >= 50 ? "warn" : "bad");
    const trapClass = d.healTrapCasts === 0 ? "good" : (d.healTrapCasts <= 3 ? "warn" : "bad");
    const ifClass = d.innerFocusCasts >= d.innerFocusMax ? "good" : (d.innerFocusCasts > 0 ? "warn" : "bad");
    const groupedIf = formatGroupedPairings(d.innerFocusPaired);

    return `
      <div class="wcl-diag-grid">
        <div class="wcl-diag-card ${pomClass}">
          <div class="wcl-diag-title"><span>Prayer of Mending CPM</span><span>Target: 4.5+</span></div>
          <div class="wcl-diag-val">${d.pomCpm.toFixed(2)} CPM</div>
          <div class="wcl-diag-sub">${d.pomCasts} casts · ${d.pomBounces.toFixed(1)} avg bounces/cast (10s CD = 6.0 max).</div>
        </div>
        <div class="wcl-diag-card ${litClass}">
          <div class="wcl-diag-title"><span>Litany of Light Alternation</span><span>Target: 70%+</span></div>
          <div class="wcl-diag-val">${d.litanyPct.toFixed(0)}%</div>
          <div class="wcl-diag-sub">${d.litanyTriggered}/${d.litanyEligible} heals alternated.${d.topRepeat ? ` Top repeat: ${escHtml(d.topRepeat[0])} (${d.topRepeat[1]}x).` : ""}</div>
        </div>
        <div class="wcl-diag-card ${trapClass}">
          <div class="wcl-diag-title"><span>Flash Heal / Downrank Check</span><span>Forever Rules</span></div>
          <div class="wcl-diag-val">${d.fhCasts} FH · ${d.healTrapCasts} Heal</div>
          <div class="wcl-diag-sub">Holy Binding: +${fmtNum(d.hbHealing)} free self-heal. ${d.healTrapCasts > 0 ? "Replace penalized Heal casts with Flash Heal or Greater Heal R2–R4." : "Zero penalized Heal casts!"}</div>
        </div>
        <div class="wcl-diag-card ${ifClass}">
          <div class="wcl-diag-title"><span>Inner Focus Uptime</span><span>3 min CD</span></div>
          <div class="wcl-diag-val">${d.innerFocusCasts} / ${d.innerFocusMax}</div>
          <div class="wcl-diag-sub">${groupedIf ? "Paired with: " + escHtml(groupedIf) : "Use on CD with Prayer of Healing or Greater Heal."}</div>
        </div>
      </div>
    `;
  }

  function renderSpellAndRaidTablesHtml(spells, raidHealers, playerId, titleLabel) {
    const spellRows = spells.map(s => `
      <tr>
        <td><strong>${escHtml(s.name)}</strong></td>
        <td>
          <span class="wcl-bar-track"><span class="wcl-bar-fill" style="width:${Math.min(100, s.sharePct).toFixed(1)}%;"></span></span>
          <strong>${s.sharePct.toFixed(1)}%</strong>
        </td>
        <td>${fmtNum(s.total)}</td>
        <td>${s.casts || "—"}</td>
        <td>${s.casts ? s.cpm.toFixed(2) : "—"}</td>
        <td>${s.casts ? fmtNum(s.avgCast) : "—"}</td>
        <td style="color:${s.ohPct > 40 ? "var(--fire)" : "var(--muted)"};">${s.ohPct.toFixed(1)}%</td>
        <td style="color:var(--green);font-weight:700;">${s.hps.toFixed(1)}</td>
      </tr>
    `).join("");

    const raidRows = raidHealers.map((h, idx) => `
      <tr style="${h.id === playerId ? "background:rgba(56,189,248,0.12);" : ""}">
        <td>#${idx + 1}</td>
        <td><strong>${escHtml(h.name)}</strong> <span style="color:var(--muted);font-size:11px;">(${escHtml(h.className)})</span></td>
        <td style="color:var(--green);font-weight:700;">${h.hps.toFixed(1)}</td>
        <td>${h.sharePct.toFixed(1)}%</td>
        <td>${fmtNum(h.total)}</td>
        <td style="color:${h.ohPct > 40 ? "var(--fire)" : "var(--muted)"};">${h.ohPct.toFixed(1)}%</td>
      </tr>
    `).join("");

    return `
      <div class="card">
        <div class="card-head">
          <h2>✨ Spell Breakdown</h2>
          <span style="font-size:11.5px;color:var(--muted);">${escHtml(titleLabel)}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Spell</th>
              <th>Share</th>
              <th>Effective</th>
              <th>Casts</th>
              <th>CPM</th>
              <th>Avg Cast</th>
              <th>Overheal</th>
              <th>HPS</th>
            </tr>
          </thead>
          <tbody>${spellRows}</tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-head">
          <h2>👥 Raid Healer Comparison</h2>
          <span style="font-size:11.5px;color:var(--muted);">${escHtml(titleLabel)}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Healer</th>
              <th>HPS</th>
              <th>Share</th>
              <th>Effective</th>
              <th>Overheal</th>
            </tr>
          </thead>
          <tbody>${raidRows}</tbody>
        </table>
      </div>
    `;
  }

  function renderRaidNightResults(a) {
    const mount = document.getElementById("wclResultsMount");
    if (!mount) return;
    const showPriestCols = isPriestPlayer(a.player);

    const pullRows = a.fightResults.map(fr => {
      const f = fr.fight;
      const d = fr.diagnostics;
      const statusPill = f.kill
        ? `<span class="wcl-pill kill">KILL</span>`
        : `<span class="wcl-pill wipe">WIPE ${Math.round((f.bossPercentage || 0) / 100)}%</span>`;
      const deathTag = fr.playerDied
        ? `<span class="wcl-pill died" title="${escHtml(fr.deathCause || "Died")}">Died</span>`
        : "";
      const pomColor = d.pomCpm >= 4.2 ? "var(--green)" : (d.pomCpm >= 3.0 ? "var(--gold)" : "var(--danger)");
      const litColor = d.litanyPct >= 70 ? "var(--green)" : (d.litanyPct >= 50 ? "var(--gold)" : "var(--danger)");
      const topTwo = fr.spells.slice(0, 2).map(s => `${s.name} ${s.sharePct.toFixed(0)}%`).join(", ");

      return `
        <tr class="${f.kill ? "" : "wcl-row-wipe"}">
          <td><strong>${escHtml(f.name)}</strong> ${statusPill}${deathTag}</td>
          <td>${fmtDuration(fr.durationSec)}</td>
          <td style="color:var(--green);font-weight:700;">${fr.hps.toFixed(1)} <span style="color:var(--muted);font-weight:400;font-size:11px;">(#${fr.myRank}/${fr.healerCount})</span></td>
          <td style="color:${fr.overallOhPct > 40 ? "var(--fire)" : "var(--muted)"};">${fr.overallOhPct.toFixed(1)}%</td>
          ${showPriestCols ? `
            <td style="color:${pomColor};font-weight:700;">${d.pomCpm.toFixed(2)}</td>
            <td style="color:${litColor};font-weight:700;">${d.litanyPct.toFixed(0)}%</td>
            <td>${d.fhCasts} FH / <span style="color:${d.healTrapCasts > 0 ? "var(--danger)" : "var(--muted)"};">${d.healTrapCasts} H</span></td>
          ` : ""}
          <td style="font-size:11.5px;color:var(--muted);">${escHtml(topTwo || "—")}</td>
          <td style="text-align:right;">
            <button type="button" class="mini-btn accent" onclick="wclInspectSingleFight(${f.id})">Inspect</button>
          </td>
        </tr>
      `;
    }).join("");

    mount.innerHTML = `
      <div class="kpi-row">
        <div class="kpi">
          <div class="kpi-label">${escHtml(a.report.zoneName)} — Full Raid Night</div>
          <div class="kpi-val" style="color:var(--green);">${a.hps.toFixed(1)} HPS</div>
          <div class="kpi-sub">${fmtNum(a.totalHealing)} effective across ${a.killCount} kills &amp; ${a.wipeCount} wipes (${fmtDuration(a.durationSec)})</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Overall Healer Rank</div>
          <div class="kpi-val" style="color:var(--gold);">#${a.myRank || "?"} / ${a.healerCount}</div>
          <div class="kpi-sub">Across all boss pulls (kills + wipes)</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Overall Overheal</div>
          <div class="kpi-val" style="color:var(--accent);">${a.overallOhPct.toFixed(1)}%</div>
          <div class="kpi-sub">Boss combat only (trash excluded)</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Full Raid AI Audit</div>
          <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
            <button class="mini-btn purple" onclick="wclSendAnalysisToGemini()">✨ Ask Gemini (Full Raid)</button>
            <button class="mini-btn gold" onclick="wclCopyAnalysisSummary()">📋 Copy Full Summary</button>
          </div>
        </div>
      </div>

      ${renderDiagnosticCardsHtml(a.diagnostics, a.player)}

      <div class="card">
        <div class="card-head">
          <h2>⚔️ Boss-by-Boss &amp; Wipe Breakdown (${a.pullCount} Pulls)</h2>
          <span style="font-size:11.5px;color:var(--muted);">Click Inspect on any kill or wipe for full single-pull details</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Boss &amp; Result</th>
              <th>Dur</th>
              <th>HPS (Rank)</th>
              <th>OH%</th>
              ${showPriestCols ? `<th>PoM CPM</th><th>Litany</th><th>FH / Heal</th>` : ""}
              <th>Top Spells</th>
              <th style="text-align:right;">View</th>
            </tr>
          </thead>
          <tbody>${pullRows}</tbody>
        </table>
      </div>

      ${renderSpellAndRaidTablesHtml(a.spells, a.raidHealers, a.player.id, `${a.report.zoneName} · All ${a.pullCount} Boss Pulls`)}
    `;
  }

  function renderSingleAnalysisResults(a) {
    const mount = document.getElementById("wclResultsMount");
    if (!mount) return;
    const bossCount = ((a.report && a.report.fights) || []).filter(f => f.isBoss).length;
    const backBtn = bossCount > 0
      ? `<button class="mini-btn" onclick="wclBackToRaidNight()" style="margin-top:6px;">← Full Raid Night</button>`
      : "";

    mount.innerHTML = `
      <div class="kpi-row">
        <div class="kpi">
          <div class="kpi-label">${escHtml(a.fight.name)} (${a.fight.kill ? "Kill" : `Wipe ${Math.round((a.fight.bossPercentage || 0) / 100)}%`})</div>
          <div class="kpi-val" style="color:var(--green);">${a.hps.toFixed(1)} HPS</div>
          <div class="kpi-sub">${fmtNum(a.totalHealing)} effective in ${fmtDuration(a.durationSec)} · ${a.raidDeaths} raid deaths${a.playerDied ? " (You died)" : ""}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Raid Healer Rank</div>
          <div class="kpi-val" style="color:var(--gold);">#${a.myRank || "?"} / ${a.healerCount}</div>
          <div class="kpi-sub">Among active healers on this pull</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Overall Overheal</div>
          <div class="kpi-val" style="color:var(--accent);">${a.overallOhPct.toFixed(1)}%</div>
          <div class="kpi-sub">25–35% is healthy for raid triage</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">AI Coaching Export</div>
          <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
            <button class="mini-btn purple" onclick="wclSendAnalysisToGemini()">✨ Ask Gemini</button>
            <button class="mini-btn gold" onclick="wclCopyAnalysisSummary()">📋 Copy Summary</button>
            ${backBtn}
          </div>
        </div>
      </div>

      ${renderDiagnosticCardsHtml(a.diagnostics, a.player)}
      ${renderSpellAndRaidTablesHtml(a.spells, a.raidHealers, a.player.id, `${a.report.zoneName} · ${a.fight.name}`)}
    `;
  }

  function buildAnalysisMarkdown(a) {
    const d = a.diagnostics;
    const priestDiag = isPriestPlayer(a.player);
    const groupedIf = formatGroupedPairings(d.innerFocusPaired);

    if (a.mode === "raid-night") {
      const lines = [
        `WoW: Forever ${a.player.className || "Holy Priest"} FULL RAID NIGHT Audit — ${a.player.name}`,
        `Report Code: ${a.report.code} (already extracted via WCL API — analyze the stats below directly without browsing any URL)`,
        `Instance: ${a.report.zoneName} — ${a.report.title} (${a.killCount} Kills, ${a.wipeCount} Wipes, ${fmtDuration(a.durationSec)} total boss combat)`,
        `Overall Summary: ${a.hps.toFixed(1)} HPS (${fmtNum(a.totalHealing)} effective, ${a.overallOhPct.toFixed(1)}% overheal) · Rank #${a.myRank}/${a.healerCount} healers`
      ];
      if (priestDiag) {
        lines.push(`Overall Diagnostics: PoM ${d.pomCpm.toFixed(2)} CPM (${d.pomCasts} casts, ${d.pomBounces.toFixed(1)} bounces/cast) | Litany Alternation ${d.litanyPct.toFixed(0)}% (${d.litanyTriggered}/${d.litanyEligible}${d.topRepeat ? `, top repeat: ${d.topRepeat[0]} ${d.topRepeat[1]}x` : ""}) | Flash Heal ${d.fhCasts} casts (+${fmtNum(d.hbHealing)} Holy Binding) | Penalized Heal casts: ${d.healTrapCasts} | Inner Focus: ${d.innerFocusCasts}/${d.innerFocusMax}${groupedIf ? ` (${groupedIf})` : ""}`);
      }
      lines.push("", "Overall Spell Breakdown (All Boss Pulls):");
      a.spells.slice(0, 10).forEach(s => {
        lines.push(`- ${s.name}: ${s.sharePct.toFixed(1)}% (${s.hps.toFixed(1)} HPS, ${s.casts} casts, ${s.cpm.toFixed(2)} CPM, ${s.ohPct.toFixed(1)}% OH)`);
      });
      lines.push("", "Overall Raid Healers (All Boss Pulls):");
      a.raidHealers.slice(0, 6).forEach((h, i) => {
        lines.push(`${i + 1}. ${h.name} (${h.className}): ${h.hps.toFixed(1)} HPS (${h.sharePct.toFixed(1)}%, ${h.ohPct.toFixed(1)}% OH)`);
      });
      lines.push("", "Boss-by-Boss & Wipe Breakdown:");
      a.fightResults.forEach((fr, idx) => {
        const f = fr.fight;
        const fd = fr.diagnostics;
        const resTag = f.kill ? "KILL" : `WIPE ${Math.round((f.bossPercentage || 0) / 100)}%`;
        const topTwo = fr.spells.slice(0, 2).map(s => `${s.name} ${s.sharePct.toFixed(0)}%`).join(", ");
        const deathTxt = fr.playerDied
          ? ` | YOU DIED${fr.deathCause ? ` (${fr.deathCause})` : ""}`
          : (fr.raidDeaths > 0 ? ` | ${fr.raidDeaths} raid deaths` : "");
        const diagSeg = priestDiag
          ? ` | PoM ${fd.pomCpm.toFixed(2)} CPM, Litany ${fd.litanyPct.toFixed(0)}%, FH ${fd.fhCasts}, Heal ${fd.healTrapCasts}, IF ${fd.innerFocusCasts}/${fd.innerFocusMax}`
          : "";
        lines.push(
          `${idx + 1}. ${f.name} [${resTag}, ${fmtDuration(fr.durationSec)}]: ${fr.hps.toFixed(1)} HPS (#${fr.myRank}/${fr.healerCount}), ${fr.overallOhPct.toFixed(1)}% OH${diagSeg} | Top: ${topTwo}${deathTxt}`
        );
      });
      lines.push(
        "",
        "Please give me: (1) broad raid-night feedback on my overall spell mix and uptime for WoW: Forever, and (2) specific boss-by-boss feedback—including what stood out on wipes—with actionable adjustments."
      );
      return lines.join("\n");
    }

    const lines = [
      `WoW: Forever ${a.player.className || "Holy Priest"} Log Audit — ${a.player.name}`,
      `Report Code: ${a.report.code} (already extracted via WCL API — analyze the stats below directly without browsing any URL)`,
      `Encounter: ${a.report.zoneName} — ${a.fight.name} (${a.fight.kill ? "Kill" : `Wipe ${Math.round((a.fight.bossPercentage || 0) / 100)}%`}, ${fmtDuration(a.durationSec)})`,
      `Summary: ${a.hps.toFixed(1)} HPS (${fmtNum(a.totalHealing)} effective, ${a.overallOhPct.toFixed(1)}% overheal) · Rank #${a.myRank}/${a.healerCount} healers · ${a.raidDeaths} raid deaths${a.playerDied ? ` (You died${a.deathCause ? `: ${a.deathCause}` : ""})` : ""}`
    ];
    if (priestDiag) {
      lines.push(`Diagnostics: PoM ${d.pomCpm.toFixed(2)} CPM (${d.pomCasts} casts, ${d.pomBounces.toFixed(1)} bounces/cast) | Litany Alternation ${d.litanyPct.toFixed(0)}% (${d.litanyTriggered}/${d.litanyEligible}${d.topRepeat ? `, top repeat: ${d.topRepeat[0]} ${d.topRepeat[1]}x` : ""}) | Flash Heal ${d.fhCasts} casts (+${fmtNum(d.hbHealing)} Holy Binding) | Penalized Heal casts: ${d.healTrapCasts} | Inner Focus: ${d.innerFocusCasts}/${d.innerFocusMax}${groupedIf ? ` (${groupedIf})` : ""}`);
    }
    lines.push("", "Spell Breakdown:");
    a.spells.slice(0, 10).forEach(s => {
      lines.push(`- ${s.name}: ${s.sharePct.toFixed(1)}% (${s.hps.toFixed(1)} HPS, ${s.casts} casts, ${s.cpm.toFixed(2)} CPM, ${s.ohPct.toFixed(1)}% OH)`);
    });
    lines.push("", "Raid Healers:");
    a.raidHealers.slice(0, 6).forEach((h, i) => {
      lines.push(`${i + 1}. ${h.name} (${h.className}): ${h.hps.toFixed(1)} HPS (${h.sharePct.toFixed(1)}%, ${h.ohPct.toFixed(1)}% OH)`);
    });
    lines.push("", "Please review my spell mix and cooldown usage for WoW: Forever and give 2-3 specific adjustments.");
    return lines.join("\n");
  }

  window.wclCopyAnalysisSummary = function () {
    if (!wclState.lastAnalysis) return;
    const txt = buildAnalysisMarkdown(wclState.lastAnalysis);
    window.wowHub.copyText(txt);
    notify(wclState.lastAnalysis.mode === "raid-night" ? "Copied full raid night summary to clipboard!" : "Copied boss log summary to clipboard!");
  };

  window.wclSendAnalysisToGemini = async function () {
    if (!wclState.lastAnalysis) return;
    const txt = buildAnalysisMarkdown(wclState.lastAnalysis);
    const pinned = (typeof state === "object" && state && state.pinnedGeminiUrl) || "";
    await window.wowHub.sendPromptToGemini(txt, pinned);
    notify(wclState.lastAnalysis.mode === "raid-night" ? "Sent full raid night audit to Gemini AI drawer!" : "Sent boss log audit to Gemini AI drawer!");
  };

  window.addEventListener("DOMContentLoaded", () => {
    hookSwitchMode();
    setTimeout(() => {
      hookSwitchMode();
      updateVersionBadge();
      renderWclPanel();
    }, 350);
  });
})();
