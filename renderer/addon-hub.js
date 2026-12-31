// ==============================================================================
// Centralized WoW Sync, Addon Manager, HubRouter & Data Hygiene (v1.26.1)
// • Single source of truth for #appVersionBadge (reads from main.js + module ver)
// • Dynamically loads modular CSS/JS assets including pass1-fixes.css
// • Centralized window.HubRouter eliminates 4-deep switchMode monkey-patching
//   and permanently fixes the Bags & Bank viewport-split bug
// • Zero-clone updateAccountCooldownChip() kills 30s JSON.parse/stringify churn
// • Reconciles Roster & Alts gold/names with BagBrother + auto-collapses Lv 60
//   Alt Leveling Prep Checklist
// • Preserves all live profession skill-rank sync, bank gear snapshots, enchant
//   learning, Phase 1 prompt anchors, and save.json hygiene migrations
// ==============================================================================
(function () {
  const HUB_MODULE_VERSION = "1.26.1";
  let lastAddonStatus = null;
  let lastSyncTimestampMs = 0;
  let rosterPrepForceOpenByChar = {};

  const ROSTER_CLASS_COLORS = {
    priest: "#f8fafc",
    warrior: "#c79c6e",
    rogue: "#fff569",
    mage: "#69ccf0",
    warlock: "#9482c9",
    druid: "#ff7d0a",
    paladin: "#f58cba",
    hunter: "#abd473",
    shaman: "#0070de"
  };

  // ---------------------------------------------------------------------------
  // 0. Dynamic Loader for Modular Assets (CSS + JS)
  // ---------------------------------------------------------------------------
  (function loadModularAssets() {
    try {
      const head = document.head || document.documentElement;
      if (!head) return;
      const styles = [
        { id: "routeHubStylesheet", href: "route-hub.css" },
        { id: "gearListsStylesheet", href: "gear-lists.css" },
        { id: "gearPlannerStylesheet", href: "gear-planner.css" },
        { id: "simHubStylesheet", href: "sim-hub.css" },
        { id: "updatesHubStylesheet", href: "updates-hub.css" },
        { id: "bagsHubStylesheet", href: "bags-hub.css" },
        { id: "pass1FixesStylesheet", href: "pass1-fixes.css" },
        { id: "themeV2Stylesheet", href: "theme-v2.css" },
        { id: "pass3HygieneStylesheet", href: "pass3-hygiene.css" }
      ];
      styles.forEach(s => {
        if (!document.getElementById(s.id)) {
          const link = document.createElement("link");
          link.id = s.id;
          link.rel = "stylesheet";
          link.href = s.href;
          head.appendChild(link);
        }
      });
      const scripts = [
        { id: "routeHubScript", src: "route-hub.js" },
        { id: "gearListsScript", src: "gear-lists.js" },
        { id: "gearPlannerScript", src: "gear-planner.js" },
        { id: "simHubScript", src: "sim-hub.js" },
        { id: "updatesHubScript", src: "updates-hub.js" },
        { id: "bagsHubScript", src: "bags-hub.js" },
        { id: "uiPolishScript", src: "ui-polish.js" },
        { id: "pass3HygieneScript", src: "pass3-hygiene.js" }
      ];
      scripts.forEach(s => {
        if (!document.getElementById(s.id)) {
          const sc = document.createElement("script");
          sc.id = s.id;
          sc.src = s.src;
          sc.async = false;
          head.appendChild(sc);
        }
      });
    } catch (_) {}
  })();

  // ---------------------------------------------------------------------------
  // 0B. Centralized HubRouter (Replaces 4-deep switchMode Monkey-Patching)
  // ---------------------------------------------------------------------------
  (function installCentralHubRouter() {
    if (window.HubRouter && window.HubRouter._installed) return;
    const baseSwitchMode = typeof window.switchMode === "function" ? window.switchMode : null;
    const routes = new Map();
    let pendingRouteMode = "";

    function sweepAllPanelsAndNav() {
      document.querySelectorAll(".local-panel.active").forEach(el => el.classList.remove("active"));
      document.querySelectorAll(".side-item.active").forEach(el => el.classList.remove("active"));
    }

    function hideWebViews() {
      const tabBar = document.getElementById("browserTabBar");
      if (tabBar) tabBar.style.display = "none";
      const webVp = document.getElementById("webViewport");
      if (webVp) webVp.style.display = "none";
      if (window.wowHub && typeof window.wowHub.setWebVisible === "function") {
        window.wowHub.setWebVisible(false);
      }
    }

    function emitModeChanged(modeName) {
      try {
        window.dispatchEvent(new CustomEvent("wowhub:mode-changed", { detail: { mode: modeName } }));
      } catch (_) {}
    }

    function dispatchSwitchMode(mode) {
      const targetMode = String(mode || "web");
      sweepAllPanelsAndNav();

      const custom = routes.get(targetMode);
      if (custom) {
        pendingRouteMode = "";
        hideWebViews();
        if (custom.navId) {
          const navEl = document.getElementById(custom.navId);
          if (navEl) navEl.classList.add("active");
        }
        if (custom.panelId) {
          const panelEl = document.getElementById(custom.panelId);
          if (panelEl) panelEl.classList.add("active");
        }
        if (typeof state === "object" && state) {
          state.activeMode = custom.persistMode || targetMode;
        }
        if (typeof custom.onEnter === "function") {
          try { custom.onEnter(targetMode); } catch (_) {}
        }
        if (typeof renderPinnedSites === "function") {
          try { renderPinnedSites(); } catch (_) {}
        }
        if (typeof pushLayoutBounds === "function") {
          setTimeout(pushLayoutBounds, 20);
        }
        emitModeChanged(custom.persistMode || targetMode);
        if (typeof scheduleSave === "function") {
          scheduleSave();
        }
        return;
      }

      // If a modular route is requested before its script registers, remember it
      if (["bags", "logs", "gearplanner", "gearlists", "leveling", "sim"].includes(targetMode)) {
        pendingRouteMode = targetMode;
        hideWebViews();
        return;
      }

      pendingRouteMode = "";
      if (typeof baseSwitchMode === "function") {
        const res = baseSwitchMode.apply(this, arguments);
        emitModeChanged(targetMode);
        return res;
      }
    }
    dispatchSwitchMode._hubRouter = true;

    const router = {
      _installed: true,
      register(modeName, def) {
        if (!modeName || !def) return;
        routes.set(String(modeName), def);
        // Re-assert HubRouter as the single top-level switchMode in case a legacy module wrapped it
        if (window.switchMode !== dispatchSwitchMode) {
          window.switchMode = dispatchSwitchMode;
        }
        if (pendingRouteMode && pendingRouteMode === String(modeName)) {
          const toRun = pendingRouteMode;
          pendingRouteMode = "";
          dispatchSwitchMode(toRun);
        }
      },
      ensurePrimary() {
        if (window.switchMode !== dispatchSwitchMode) {
          window.switchMode = dispatchSwitchMode;
        }
      },
      switchMode: dispatchSwitchMode,
      has(modeName) {
        return routes.has(String(modeName));
      }
    };

    window.HubRouter = router;
    window.switchMode = dispatchSwitchMode;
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
  // Zero-clone Account Cooldown Chip (eliminates 30s JSON.parse/stringify churn!)
  window.updateAccountCooldownChip = function () {
    const chipBtn = document.getElementById("xmuteChipBtn");
    const chipTxt = document.getElementById("xmuteChipText");
    if (!chipBtn || !chipTxt || typeof state !== "object" || !state) return;
    if (typeof getCharCooldownSummary !== "function") return;

    let readyCount = 0;
    let soonestMs = Infinity;
    const readyLabels = [];
    const activeKey = state.activeCharKey || "";
    const chars = state.characters || {};
    const seenKeys = new Set();

    function scanRecord(key, rec) {
      if (!rec) return;
      const nm = (rec.character && rec.character.name) || key || "Character";
      getCharCooldownSummary(rec).forEach(cd => {
        if (cd.ready) {
          readyCount++;
          readyLabels.push(`${nm}: ${cd.label}`);
        } else if (cd.remMs > 0 && cd.remMs < soonestMs) {
          soonestMs = cd.remMs;
        }
      });
    }

    // Active character read directly from live state without deep-cloning
    if (activeKey) seenKeys.add(activeKey);
    scanRecord(activeKey || "Active", {
      character: state.character,
      transmutes: state.transmutes,
      professions: state.professions,
      altMeta: state.altMeta
    });

    Object.entries(chars).forEach(([k, rec]) => {
      if (seenKeys.has(k)) return;
      scanRecord(k, rec);
    });

    if (readyCount > 0) {
      chipBtn.classList.add("live");
      chipBtn.classList.remove("gold");
      chipTxt.textContent = readyCount === 1 ? "Ready" : `${readyCount} Ready`;
      chipBtn.title = `Ready Now: ${readyLabels.join(" · ")} (click to open)`;
    } else if (soonestMs < Infinity && typeof formatDiff === "function") {
      chipBtn.classList.remove("live");
      chipBtn.classList.add("gold");
      chipTxt.textContent = formatDiff(soonestMs);
      chipBtn.title = "Next profession cooldown ready across your roster";
    } else {
      chipBtn.classList.remove("live", "gold");
      chipTxt.textContent = "None";
    }
  };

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

  function resolveLiveLoadoutMapForSpec(specHint, c) {
    const ch = c || (typeof state === "object" && state && state.character) || {};
    const loadouts = ch.loadouts || {};
    const sp = specHint === "shadow" ? "shadow" : "holy";

    if (typeof getLoadoutKeyForRouteRole === "function") {
      const roleKey = getLoadoutKeyForRouteRole(sp, ch);
      if (roleKey && loadouts[roleKey] && Object.keys(loadouts[roleKey]).length > 0) {
        return loadouts[roleKey];
      }
    }
    if (ch.activeLoadout && loadouts[ch.activeLoadout] && Object.keys(loadouts[ch.activeLoadout]).length > 0) {
      return loadouts[ch.activeLoadout];
    }
    if (loadouts[sp] && Object.keys(loadouts[sp]).length > 0) {
      return loadouts[sp];
    }
    return loadouts.holy || {};
  }

  function formatSyncedProfessions(profList) {
    if (!Array.isArray(profList) || !profList.length) return "";
    const primaries = profList.filter(p => p && p.name && p.primary !== false);
    const chosen = primaries.length ? primaries : profList.filter(p => p && p.name);
    if (!chosen.length) return "";
    return chosen.map(p => {
      const rk = Number(p.rank) || 0;
      const mx = Number(p.maxRank) || 0;
      if (rk > 0) return `${rk} ${p.name}`;
      if (mx > 0) return `${p.name} (/${mx})`;
      return String(p.name);
    }).join(" / ");
  }

  // Verified WoW: Forever Phase 1 Caster/Healer Enchants ONLY
  const VERIFIED_P1_CASTER_ENCHANTS = {
    holy: {
      head: { name: "Lesser Arcanum of Rumination (+150 Mana) / Voracity (+8 Stat)", gain: "+150 Mana / +8 Stat", notes: "Apply on keeper helm (or Arcanum of Focus +8 Heal/SP)" },
      neck: { name: "Enchant Necklace - Healing Power (+11 Heal / +4 SP)", gain: "+11 Healing", notes: "WoW: Forever exclusive — apply on keeper neck" },
      back: { name: "Enchant Cloak - Greater Resistance (+5 All Resist)", gain: "+5 All Resist", notes: "Phase 1 raid survival (or Superior Defense +70 Armor / +15 FR swap)" },
      chest: { name: "Enchant Chest - Greater Stats (+4 All Stats)", gain: "+4 All Stats", notes: "Phase 1 BiS chest enchant (or Major Intellect +10 Int)" },
      wrist: { name: "Enchant Bracer - Healing Power (+24 Healing)", gain: "+24 Healing", notes: "Or Mana Regen (+4 MP5) for long endurance fights" },
      hands: { name: "Enchant Gloves - Minor Haste (+1% Haste)", gain: "+1% Haste", notes: "Phase 1 BiS gloves enchant (or Mystic Rugged Armor Kit +6 SP / +40 Armor)" },
      legs: { name: "Lesser Arcanum of Rumination (+150 Mana) / Voracity (+8 Stat)", gain: "+150 Mana / +8 Stat", notes: "Apply on keeper legs (or Mystic Rugged Armor Kit +6 SP / +40 Armor)" },
      feet: { name: "Enchant Boots - Speed (+8% Move Speed)", gain: "+8% Run Speed", notes: "Mandatory cheap raid survival enchant — apply now" },
      mainhand: { name: "Enchant Weapon - Insight (or +55 Healing)", gain: "Forever BiS", notes: "Apply on keeper weapon; +55 Healing is pure throughput alternative" },
      offhand: { name: "Enchant Off-Hand - Wisdom", gain: "Forever BiS", notes: "WoW: Forever exclusive off-hand enchant" }
    },
    shadow: {
      head: { name: "Arcanum of Focus (+8 Spell Power)", gain: "+8 SP", notes: "Hold if upgrading Head soon (or Lesser Arcanum of Voracity)" },
      neck: { name: "Enchant Necklace - Spell Power (+6 SP)", gain: "+6 SP", notes: "WoW: Forever exclusive — apply on keeper neck" },
      back: { name: "Enchant Cloak - Greater Resistance (+5 All Resist)", gain: "+5 All Resist", notes: "Phase 1 raid survival (Cloak Subtlety is AQ-locked)" },
      chest: { name: "Enchant Chest - Greater Stats (+4 All Stats)", gain: "+4 All Stats", notes: "Phase 1 BiS chest enchant (or Major Intellect +10 Int)" },
      wrist: { name: "Enchant Bracer - Mana Regeneration (+4 MP5)", gain: "+4 MP5", notes: "Or +7 Intellect" },
      hands: { name: "Enchant Gloves - Minor Haste (+1% Haste)", gain: "+1% Haste", notes: "Phase 1 BiS caster gloves (Shadow Power +20 is AQ-locked; or Mystic Rugged Armor Kit)" },
      legs: { name: "Arcanum of Focus (+8 Spell Power)", gain: "+8 SP", notes: "Hold if upgrading Legs soon (or Mystic Rugged Armor Kit +6 SP / +40 Armor)" },
      feet: { name: "Enchant Boots - Speed (+8% Move Speed)", gain: "+8% Run Speed", notes: "Mandatory cheap raid survival enchant — apply now" },
      mainhand: { name: "Enchant Weapon - Spell Power (+30 SP)", gain: "+30 SP", notes: "Apply on keeper Shadow weapon" },
      offhand: { name: "Enchant Off-Hand - Wisdom", gain: "Forever BiS", notes: "WoW: Forever exclusive off-hand enchant" }
    }
  };

  window.buildAutoEnchantStepsForSpec = function (spec) {
    const sp = spec === "shadow" ? "shadow" : "holy";
    const recs = VERIFIED_P1_CASTER_ENCHANTS[sp];
    const c = (typeof state === "object" && state && state.character) || {};
    const gearMap = resolveLiveLoadoutMapForSpec(sp, c);
    const has2H = (typeof isTwoHandMainHand === "function") && isTwoHandMainHand(gearMap);
    const out = [];
    let idx = 0;

    (typeof GEAR_SLOTS !== "undefined" ? GEAR_SLOTS : []).filter(s => s.enchantable && recs[s.id]).forEach(slotDef => {
      if (slotDef.id === "offhand" && has2H) return;
      const eq = gearMap[slotDef.id];
      if (!eq || (!eq.name && !eq.id)) return;
      if (eq.enchant && String(eq.enchant).trim()) return;
      const rec = recs[slotDef.id];
      out.push({
        id: "rs_ench_" + Date.now() + "_" + (idx++),
        priority: 90 + idx,
        item: rec.name,
        slot: slotDef.label,
        source: `Enchanter / AH (for ${eq.name || slotDef.label})`,
        category: "Enchant",
        gain: rec.gain,
        gainNum: 0,
        notes: rec.notes,
        classicData: false,
        done: false,
        ownedStatus: ""
      });
    });
    return out;
  };

  window.buildForeverRulesAnchor = function () {
    const { ownedIds, ownedLowerNames, orderedNames } = window.collectOwnedCharacterItems();

    function pixLabel(itemId, fallbackName, role) {
      const isOwned = ownedIds.has(itemId) || ownedLowerNames.has(fallbackName.toLowerCase());
      return `${fallbackName} (${role}${isOwned ? " — ALREADY OWNED" : ""})`;
    }

    const lines = [
      `=== WOW: FOREVER PHASE 1 GROUND-TRUTH RULES (DO NOT HALLUCINATE CLASSIC/SoD/AQ ITEMS) ===`,
      `- Current Phase (Dec 2026): Phase 1 raids ONLY — Barrow Deeps (10p, 8 bosses; 3 behind Watchers rep), Hyjal Summit (20p, 13 bosses), and Onyxia's Lair (40p). Molten Core, ZG, AQ, and AV Exalted (e.g., Lei of the Lifegiver) are NOT available unless explicitly verified in Forever Phase 1.`,
      `- Pix Xizzix (Booty Bay, 250 Real Cap) DOES NOT sell SoD Tier 1 or T0.5 tokens. Exact caster/healer items:`,
      `  • Trinkets (125 Reals, ilvl 65, Unique-Equipped 1): ${pixLabel(272439, "Serenity Field", "Holy BiS")} | ${pixLabel(272438, "Weakness Analyzer", "Shadow/Dual")}`,
      `  • Rings (75 Reals, ilvl 65): ${pixLabel(272407, "Blessed Band of Light", "Holy BiS")} | ${pixLabel(272406, "Channeler's Ring", "Shadow")}`,
      `  • Cloaks (75 Reals, ilvl 65): ${pixLabel(272413, "Drape of Recovery", "Holy")} | ${pixLabel(272411, "Arcanoweave Cloak", "Shadow")}`,
      `  • Belts (100 Reals, ilvl 60): ${pixLabel(272394, "Penitent's Cinch", "Holy BiS")} | ${pixLabel(272393, "Magician's Cord", "Shadow")}`,
      `  • Post-Gear Real Sink (Dec 11 Hotfix): Damaged Undermine Supply Crates now drop Dark Runes, Death Lotus, and boosted raiding herbs.`,
      `- Unified Ratings: 10 Hit = 1%, 14 Crit = 1%, 10 Haste = 1%. +Healing converts ~35% to Spell Damage. Shadow Hit cap = 70 Hit Rating on gear (+5/5 Shadow Focus).`,
      `- Verified WoW: Forever Phase 1 Caster/Healer Enchants (DO NOT recommend AQ-locked Gloves Healing Power, Gloves Shadow Power, Cloak Subtlety, or Chest Major Mana): Neck (Healing Power +11 Heal/+4 SP | Spell Power +6 SP), Weapon (Insight | Recovery | Revelation | Healing Power +55 | Spell Power +30), Off-Hand (Wisdom), Chest (Greater Stats +4 All | Major Intellect +10 Int), Bracer (Healing Power +24 | Mana Regen +4 MP5), Gloves (Minor Haste +1% | Mystic Rugged Armor Kit +6 SP/+40 Armor), Boots (Minor Speed / Speed +8%), Back (Greater Resistance +5 All | Superior Defense +70 Armor | Greater Fire Resistance +15 FR), Head/Legs (Arcanum of Focus +8 Heal/SP | Lesser Arcanum of Voracity +8 Stat | Lesser Arcanum of Rumination +150 Mana | Mystic Rugged Armor Kit).`,
      `- World buffs & Darkmoon Faire buffs drop on raid entry. Drakefire Amulet only needs to be in bags for Onyxia.`
    ];

    if (orderedNames.length) {
      lines.push(`- ALREADY OWNED / EQUIPPED / BANKED (DO NOT RECOMMEND): ${orderedNames.join(", ")}.`);
    }
    lines.push(`- DUPLICATE GUARDRAIL: Never recommend any Pix Xizzix item or drop listed in ALREADY OWNED. If a vendor item does not appear as a positive upgrade in the Droptimizer, assume I already own it or it is not an upgrade.`);
    lines.push(`=======================================================================================`);
    return lines.join("\n");
  };

  window.buildCurrentEnchantsAuditBlock = function (specHint) {
    const sp = specHint === "shadow" ? "shadow" : "holy";
    const c = (typeof state === "object" && state && state.character) || {};
    const map = resolveLiveLoadoutMapForSpec(sp, c);
    const has2H = (typeof isTwoHandMainHand === "function") && isTwoHandMainHand(map);

    const lines = [];
    let missingCount = 0;
    let filledSlots = 0;

    (typeof GEAR_SLOTS !== "undefined" ? GEAR_SLOTS : []).filter(s => s.enchantable).forEach(s => {
      const it = map[s.id];
      if (!it || (!it.name && !it.id)) {
        if (s.id === "offhand" && has2H) {
          lines.push(`- ${s.label}: (empty slot — 2H weapon equipped)`);
        } else {
          lines.push(`- ${s.label}: (empty slot)`);
        }
        return;
      }
      filledSlots++;
      const nm = it.name || `Item #${it.id}`;
      const ilvl = it.ilvl ? ` (ilvl ${it.ilvl})` : "";
      if (it.enchant && String(it.enchant).trim()) {
        lines.push(`- ${s.label}: ${nm}${ilvl} [Current Enchant: ${it.enchant}]`);
      } else {
        missingCount++;
        lines.push(`- ${s.label}: ${nm}${ilvl} [NO ENCHANT]`);
      }
    });

    if (!filledSlots) return "";
    return [
      `=== CURRENT EQUIPPED ENCHANTS AUDIT (${sp.toUpperCase()} — ${missingCount} SLOT${missingCount === 1 ? "" : "S"} MISSING ENCHANT) ===`,
      ...lines,
      `Note: MythicSim Droptimizer evaluates item drops, NOT enchants. Review the slots above alongside the Droptimizer upgrades—recommend immediate WoW: Forever Phase 1 enchants for keeper/long-term slots and flag slots where I should hold off until a top Droptimizer upgrade drops.`,
      `=======================================================================================`
    ].join("\n");
  };

  window.collectOwnedCharacterItems = function () {
    const c = (typeof state === "object" && state && state.character) || {};
    const loadouts = c.loadouts || {};
    const ownedIds = new Set();
    const ownedLowerNames = new Set();
    const orderedNames = [];
    const pixList = (typeof PIX_XIZZIX_CASTER_ITEMS !== "undefined" && Array.isArray(PIX_XIZZIX_CASTER_ITEMS))
      ? PIX_XIZZIX_CASTER_ITEMS
      : [];

    function addItem(it) {
      if (!it) return;
      if (it.id) ownedIds.add(Number(it.id));
      const nm = (it.name || "").trim();
      if (nm && !/^Item #\d+$/i.test(nm)) {
        const low = nm.toLowerCase();
        if (!ownedLowerNames.has(low)) {
          ownedLowerNames.add(low);
          orderedNames.push(nm);
        }
      } else if (it.id) {
        const pix = pixList.find(p => p.id === Number(it.id));
        if (pix && !ownedLowerNames.has(pix.name.toLowerCase())) {
          ownedLowerNames.add(pix.name.toLowerCase());
          orderedNames.push(pix.name);
        }
      }
    }

    const allKeys = window.getAllLoadoutKeysForCharacter(c);
    const activeKey = c.activeLoadout || allKeys[0] || "holy";
    const order = [activeKey, ...allKeys.filter(k => k !== activeKey)];
    order.forEach(lk => {
      const map = loadouts[lk] || {};
      (typeof GEAR_SLOTS !== "undefined" ? GEAR_SLOTS : []).forEach(s => addItem(map[s.id]));
    });
    (c.bagItems || []).forEach(addItem);
    (c.bankItems || []).forEach(addItem);

    return { ownedIds, ownedLowerNames, orderedNames };
  };

  window.submitGearReviewPrompt = async function () {
    if (typeof closeAllModals === "function") closeAllModals();

    const c = (typeof state === "object" && state && state.character) || {};
    const allKeys = window.getAllLoadoutKeysForCharacter(c);
    const needsResolve = allKeys.some(lk =>
      Object.values((c.loadouts && c.loadouts[lk]) || {}).some(it =>
        it && it.id && (!it.name || /^Item #\d+$/i.test(it.name) || !it.stats || !it.stats.length)
      )
    );
    if (needsResolve && typeof resolveAllCharacterItems === "function") {
      await resolveAllCharacterItems(true);
    }

    const holyMap = resolveLiveLoadoutMapForSpec("holy", c);
    const shadowKey = (typeof getLoadoutKeyForRouteRole === "function") ? getLoadoutKeyForRouteRole("shadow", c) : "shadow";
    const shadowMap = (shadowKey && c.loadouts && c.loadouts[shadowKey]) || (c.loadouts && c.loadouts.shadow) || {};
    const uniqueBags = (typeof getDeduplicatedBagItems === "function" ? getDeduplicatedBagItems() : []).map(b => {
      const nm = b.name || `Item #${b.id}`;
      return b.ilvl ? `${nm} (ilvl ${b.ilvl})` : nm;
    });

    const syncedProfs = (state && state.altMeta && formatSyncedProfessions(state.altMeta.professionRanks)) || c.profs || "Professions not synced yet";

    const customEl = document.getElementById("reviewCustomQuestion");
    const customQ = customEl ? customEl.value.trim() : "";
    const preset = (typeof selectedReviewPreset !== "undefined" && selectedReviewPreset) ? selectedReviewPreset : "roadmap";

    const presetInstructions = {
      roadmap: `Give me a prioritized upgrade roadmap: (1) my top 5 highest-impact Holy upgrades right now across dungeons, quests, Pix Xizzix, and Phase 1 raids, (2) what to spend my Undermine Reals on next, and (3) any missing enchants or profession fixes.`,
      reals: `Focus strictly on my Tarnished Undermine Reals (${c.reals || 0} held, 250 cap). Based on my exact current Holy gear, what should I buy from Pix Xizzix next—or should I hold Reals—and why?`,
      enchants: `Audit every slot marked [NO ENCHANT] or weak enchant on my Holy set using ONLY WoW: Forever Phase 1 available enchants (Neck Healing Power, Weapon Insight, Off-Hand Wisdom, Boots Speed, Gloves Minor Haste/Mystic Rugged Kit, Bracer Healing, Chest Greater Stats/Major Intellect, Cloak Greater Resistance, Arcanum of Rumination/Voracity). Flag any quick profession or raid-prep fixes too.`,
      shadow: `Review my Shadow off-spec loadout specifically: calculate my current Spell Hit Rating toward the 70 Hit Rating (7%) gear cap, highlight the easiest/cheapest Shadow upgrades, and note crossover pieces I can share with Holy.`
    };

    const activeRole = (c.setMeta && c.setMeta[c.activeLoadout] && c.setMeta[c.activeLoadout].role) || c.activeLoadout;
    const routeSpec = preset === "shadow" ? "shadow" : (activeRole === "shadow" ? "shadow" : "holy");

    const prompt = [
      typeof buildForeverRulesAnchor === "function" ? buildForeverRulesAnchor() : "",
      ``,
      `**Character:** ${c.name || "Alliance Priest"} | ${c.raceClass || "Gnome Priest (Level 60)"}`,
      `**Professions:** ${syncedProfs}`,
      `**Currencies:** ${c.reals || 0} Tarnished Undermine Reals | ${c.gold || 0}g available`,
      `**Talents / Spec:** ${c.talents || "Holy Main Spec / Shadow Off-Spec"}`,
      ``,
      typeof formatLoadoutRich === "function" ? formatLoadoutRich("Holy (Main Spec)", holyMap) : "",
      (preset === "shadow" || Object.keys(shadowMap).length > 0) && typeof formatLoadoutRich === "function"
        ? `\n${formatLoadoutRich("Shadow (Off-Spec)", shadowMap)}`
        : "",
      uniqueBags.length ? `\n**Unique Bag Swaps (excluding Shadow set):** ${uniqueBags.join(", ")}` : "",
      ``,
      `**Task:** ${presetInstructions[preset] || presetInstructions.roadmap}`,
      customQ ? `**Extra Constraint / Question:** ${customQ}` : "",
      typeof buildRouteJsonInstruction === "function" ? buildRouteJsonInstruction(routeSpec) : ""
    ].filter(Boolean).join("\n");

    if (typeof sendContextToGemini === "function") {
      sendContextToGemini(prompt, "Resolved Gear Review");
    }
  };

  // Wrap mergeSingleSyncCharIntoRecord to ingest live enchantName, profession skill ranks,
  // banked equippable gear, real alt spec labels, per-char recipes, reputations & boss kills
  const origMerge = window.mergeSingleSyncCharIntoRecord;
  if (typeof origMerge === "function" && !origMerge._addonHubV114Wrapped) {
    const wrappedMerge = function (rec, data) {
      const baseRes = origMerge.apply(this, arguments) || { recipeHits: 0, raidHits: 0 };
      if (!rec || !data) return baseRes;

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

      if (Array.isArray(data.professions) && data.professions.length > 0) {
        if (!rec.altMeta) rec.altMeta = {};
        rec.altMeta.professionRanks = data.professions;
        const formatted = formatSyncedProfessions(data.professions);
        if (formatted && rec.character) {
          rec.character.profs = formatted;
          if (typeof state === "object" && state && state.character && state.character.name === rec.character.name) {
            const profEl = document.getElementById("charProfs");
            if (profEl) profEl.value = formatted;
          }
        }
      }

      if (Array.isArray(data.bankItems) && rec.character) {
        const prevById = new Map();
        (rec.character.bankItems || []).forEach(b => {
          if (b && b.id) prevById.set(Number(b.id), b);
        });
        rec.character.bankItems = data.bankItems
          .filter(b => b && b.id)
          .map(b => {
            const idNum = Number(b.id);
            const prev = prevById.get(idNum);
            const incomingName = typeof b.name === "string" ? b.name.trim() : "";
            return {
              id: idNum,
              name: incomingName || (prev && prev.name) || "",
              ilvl: (prev && prev.ilvl) || null,
              stats: (prev && prev.stats) || [],
              equipLoc: b.equipLoc || (prev && prev.equipLoc) || "",
              enchantId: b.enchant ? String(b.enchant) : ""
            };
          });
        rec.character.bankScannedAt = Number(data.bankScannedAt) || Date.now();
        const unresolvedBank = rec.character.bankItems.filter(b => !b.name || !b.ilvl);
        if (unresolvedBank.length > 0 && window.wowHub && typeof window.wowHub.resolveItems === "function") {
          const targetCharName = String(rec.character.name || "").toLowerCase();
          window.wowHub.resolveItems(unresolvedBank.map(b => ({ id: b.id, enchantId: b.enchantId || "" }))).then(r => {
            if (!r || !r.ok || !r.results) return;
            const applyTo = (arr) => {
              if (!Array.isArray(arr)) return;
              arr.forEach(b => {
                if (!b || !b.id) return;
                const info = r.results[`${b.id}:${b.enchantId || ""}`] || r.results[String(b.id)];
                if (info && info.name) {
                  b.name = info.name;
                  b.ilvl = info.ilvl || b.ilvl;
                  b.stats = info.stats || b.stats;
                }
              });
            };
            applyTo(rec.character && rec.character.bankItems);
            if (typeof state === "object" && state && state.character && String(state.character.name || "").toLowerCase() === targetCharName) {
              applyTo(state.character.bankItems);
            }
            if (typeof renderCharacter === "function") renderCharacter();
            if (typeof renderGearListsTab === "function") renderGearListsTab();
            if (typeof scheduleSave === "function") scheduleSave();
          }).catch(() => {});
        }
      }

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

      if (Array.isArray(data.knownRecipes) && data.knownRecipes.length === 0) {
        const profsLow = String((rec.character && rec.character.profs) || "").toLowerCase();
        if (!profsLow.includes("alchem") && rec.professions && rec.professions.known) {
          rec.professions.known = {};
        }
      }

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
  // 2B. Roster & Alts Polish (BagBrother Exact Gold + Full Names + Lv60 Collapse)
  // ---------------------------------------------------------------------------
  function formatCopperShort(copper) {
    const tot = Math.max(0, Math.floor(Number(copper) || 0));
    const g = Math.floor(tot / 10000);
    const s = Math.floor((tot % 10000) / 100);
    return `${g.toLocaleString()}g ${String(s).padStart(2, "0")}s`;
  }

  function formatCopperFull(copper) {
    const tot = Math.max(0, Math.floor(Number(copper) || 0));
    const g = Math.floor(tot / 10000);
    const s = Math.floor((tot % 10000) / 100);
    const c = tot % 100;
    return `${g.toLocaleString()}g ${String(s).padStart(2, "0")}s ${String(c).padStart(2, "0")}c`;
  }

  function enhanceRosterDom() {
    const bbInfo = (typeof window.bbGetAccountTotals === "function") ? window.bbGetAccountTotals() : null;

    // 1. Reconcile Account Gold KPI & Per-Character Row Names/Gold/Class Colors
    if (bbInfo && bbInfo.totalCopper > 0) {
      const gEl = document.getElementById("rosterTotalGold");
      if (gEl) {
        const rosterWhole = parseInt(String(gEl.textContent || "").replace(/[^\d]/g, ""), 10) || 0;
        const bbWhole = Math.floor(bbInfo.totalCopper / 10000);
        if (bbWhole >= rosterWhole) {
          gEl.textContent = formatCopperShort(bbInfo.totalCopper);
          gEl.title = `Exact BagBrother total: ${formatCopperFull(bbInfo.totalCopper)} across ${bbInfo.charCount} character(s)`;
        }
      }

      const tbody = document.getElementById("rosterTableBody");
      if (tbody) {
        tbody.querySelectorAll("tr").forEach(tr => {
          const tds = tr.querySelectorAll("td");
          if (tds.length < 4) return;
          const nameStrong = tds[0].querySelector("strong");
          if (!nameStrong) return;
          const curNm = nameStrong.textContent.trim();
          const low = curNm.toLowerCase();
          const first = low.split(/\s+/)[0];
          const bbChar = (bbInfo.byName && (bbInfo.byName[low] || bbInfo.byName[first])) || null;
          if (bbChar) {
            if (bbChar.name && bbChar.name.length > curNm.length) {
              nameStrong.textContent = bbChar.name;
            }
            const cColor = ROSTER_CLASS_COLORS[String(bbChar.className || "").toLowerCase()];
            if (cColor) nameStrong.style.color = cColor;
            if (bbChar.money > 0) {
              const goldStrong = tds[3].querySelector("strong");
              if (goldStrong) {
                goldStrong.textContent = formatCopperShort(bbChar.money);
                goldStrong.title = formatCopperFull(bbChar.money);
              }
            }
          } else {
            // Still apply class color from row subtext if available
            const subTxt = (tds[0].querySelector("div")?.textContent || "").toLowerCase();
            for (const [cls, col] of Object.entries(ROSTER_CLASS_COLORS)) {
              if (subTxt.includes(cls)) { nameStrong.style.color = col; break; }
            }
          }
        });
      }
    }

    // 2. Auto-collapse Alt Leveling Prep Checklist when viewing a Level 60 character
    const prepMount = document.getElementById("altPrepChecklistMount");
    const prepCard = prepMount ? prepMount.closest(".card") : null;
    if (prepCard) {
      const charKey = (typeof state === "object" && state && (state.activeCharKey || (state.character && state.character.name))) || "default";
      const curLvl = Number((typeof state === "object" && state && state.altMeta && state.altMeta.level) || 60);
      const isMax = curLvl >= 60;
      const expanded = isMax ? !!rosterPrepForceOpenByChar[charKey] : (rosterPrepForceOpenByChar[charKey] !== false);
      prepCard.classList.toggle("roster-prep-collapsed", !expanded);

      const head = prepCard.querySelector(".card-head");
      const ctrlWrap = head ? head.querySelector("div") : null;
      if (ctrlWrap) {
        let toggleBtn = document.getElementById("rosterPrepToggleBtn");
        if (!toggleBtn) {
          toggleBtn = document.createElement("button");
          toggleBtn.type = "button";
          toggleBtn.id = "rosterPrepToggleBtn";
          toggleBtn.className = "mini-btn roster-prep-toggle-btn";
          toggleBtn.onclick = () => {
            const k = (typeof state === "object" && state && (state.activeCharKey || (state.character && state.character.name))) || "default";
            const lv = Number((typeof state === "object" && state && state.altMeta && state.altMeta.level) || 60);
            const curOpen = lv >= 60 ? !!rosterPrepForceOpenByChar[k] : (rosterPrepForceOpenByChar[k] !== false);
            rosterPrepForceOpenByChar[k] = !curOpen;
            enhanceRosterDom();
          };
          ctrlWrap.appendChild(toggleBtn);
        }
        toggleBtn.textContent = expanded ? "▾ Hide" : (isMax ? "▸ Show (Max Lv 60)" : "▸ Show");
      }
    }
  }

  function installRosterHook() {
    if (typeof window.renderRosterTab === "function" && !window.renderRosterTab._pass1Hooked) {
      const origRoster = window.renderRosterTab;
      const wrappedRoster = function () {
        const out = origRoster.apply(this, arguments);
        try { enhanceRosterDom(); } catch (_) {}
        return out;
      };
      wrappedRoster._pass1Hooked = true;
      window.renderRosterTab = wrappedRoster;
    }
  }

  window.addEventListener("wowhub:bagbrother-updated", () => {
    try { enhanceRosterDom(); } catch (_) {}
  });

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
        bannerEl.innerHTML = `A newer bundled addon (<strong style="color:var(--gold);">${bundledVer}</strong>) is ready to replace your installed <strong style="color:#fff;">${installedVer}</strong>. Includes live <strong>profession skill-rank sync</strong> (fixes 299 Alchemy) + <strong>bank gear snapshots</strong>! Click <strong>Update Sync Addon</strong> below, then <code>/reload</code>.`;
      } else {
        bannerEl.innerHTML = `<strong style="color:var(--green);">All set!</strong> <code>WoWForeverHubSync ${bundledVer}</code> is active — syncing live professions, bank gear, tooltip enchant names, Watchers rep, boss kills &amp; logout snapshots. Type <code>/hubext</code> in-game to verify!`;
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
      if (typeof window.glRefreshTooltipsFromCache === "function") {
        await window.glRefreshTooltipsFromCache(true);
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
          showToast(`✅ Installed WoWForeverHubSync${verTag}! Reload WoW (/reload) once — try /hubext in chat.`);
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
        if (typeof renderGearListsTab === "function") renderGearListsTab();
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
        if (typeof renderGearListsTab === "function") renderGearListsTab();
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
  // 5. One-Time Silent save.json Hygiene Migration
  // ---------------------------------------------------------------------------
  function scrubInvalidPhase1RouteEnchants(upgradeRoutesObj) {
    if (!upgradeRoutesObj || typeof upgradeRoutesObj !== "object") return false;
    let changed = false;

    ["holy", "shadow"].forEach(sp => {
      const bucket = upgradeRoutesObj[sp];
      if (!bucket || !Array.isArray(bucket.steps)) return;
      const seenSlots = new Set();
      const nextSteps = [];

      bucket.steps.forEach(step => {
        if (!step || typeof step !== "object") return;
        if (step.category === "Enchant") {
          const nm = String(step.item || "");
          if (/gloves?\s*[-—:]\s*(healing|shadow)\s+power/i.test(nm)) {
            step.item = "Enchant Gloves - Minor Haste (+1% Haste)";
            step.gain = "+1% Haste";
            step.notes = "Replaced AQ-locked gloves enchant — Minor Haste is Phase 1 BiS";
            changed = true;
          } else if (/cloak\s*[-—:]\s*subtlety/i.test(nm)) {
            step.item = "Enchant Cloak - Greater Resistance (+5 All Resist)";
            step.gain = "+5 All Resist";
            step.notes = "Replaced AQ-locked Cloak Subtlety — hold for Hide of the Wild / Shroud of Vitality";
            changed = true;
          } else if (/chest\s*[-—:]\s*major\s+mana/i.test(nm)) {
            step.item = "Enchant Chest - Greater Stats (+4 All Stats)";
            step.gain = "+4 All Stats";
            step.notes = "Phase 1 BiS chest enchant (or Major Intellect +10 Int)";
            changed = true;
          }

          const dedupeKey = `${String(step.slot || "").toLowerCase()}::${String(step.item || "").toLowerCase()}`;
          if (seenSlots.has(dedupeKey)) {
            changed = true;
            return;
          }
          seenSlots.add(dedupeKey);
        }
        nextSteps.push(step);
      });

      if (nextSteps.length !== bucket.steps.length) {
        bucket.steps = nextSteps;
        changed = true;
      }
    });

    return changed;
  }

  function runSaveHygienePass() {
    if (typeof state !== "object" || !state) return;
    let dirty = false;

    if (scrubSitesIcons(state.pinnedSites)) {
      dirty = true;
      if (typeof renderPinnedSites === "function") renderPinnedSites();
    }

    if (scrubInvalidPhase1RouteEnchants(state.upgradeRoutes)) {
      dirty = true;
    }

    if (state.characters && typeof state.characters === "object") {
      Object.entries(state.characters).forEach(([_k, rec]) => {
        if (!rec || typeof rec !== "object") return;
        if (scrubInvalidPhase1RouteEnchants(rec.upgradeRoutes)) {
          dirty = true;
        }
        const cls = String((rec.altMeta && rec.altMeta.className) || "").toLowerCase();
        if (cls && cls !== "priest" && cls !== "paladin" && rec.character && Array.isArray(rec.character.talentSpecs)) {
          rec.character.talentSpecs.forEach((sp, idx) => {
            if (sp && sp.label === "Holy") {
              sp.label = cls === "warrior" ? "Arms" : `Spec ${idx + 1}`;
              dirty = true;
            }
          });
        }
        const lvl = Number(rec.altMeta && rec.altMeta.level) || 60;
        const profs = String((rec.character && rec.character.profs) || "").toLowerCase();
        const knownCount = rec.professions && rec.professions.known ? Object.keys(rec.professions.known).length : 0;
        if (lvl < 35 && !profs.includes("alchem") && knownCount >= 10) {
          rec.professions.known = {};
          dirty = true;
        }
      });
    }

    const activeCls = String((state.altMeta && state.altMeta.className) || "").toLowerCase();
    if (activeCls && activeCls !== "priest" && activeCls !== "paladin" && state.character && Array.isArray(state.character.talentSpecs)) {
      state.character.talentSpecs.forEach((sp, idx) => {
        if (sp && sp.label === "Holy") {
          sp.label = activeCls === "warrior" ? "Arms" : `Spec ${idx + 1}`;
          dirty = true;
        }
      });
    }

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

    if (state.activeRaidTab === "prep") {
      state.activeRaidTab = "barrow";
      dirty = true;
    }

    if (dirty) {
      if (typeof syncUpgradeRouteWithOwnedGear === "function") {
        syncUpgradeRouteWithOwnedGear(false);
      }
      if (typeof scheduleSave === "function") {
        scheduleSave();
      }
    }
  }

  function escHub(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function renderBankedGearCard() {
    const bagCard = document.getElementById("bagItemsCard");
    if (!bagCard || !bagCard.parentElement) return;
    let bankCard = document.getElementById("bankItemsCard");
    if (!bankCard) {
      bankCard = document.createElement("div");
      bankCard.id = "bankItemsCard";
      bankCard.className = "card";
      bankCard.innerHTML = `
        <div class="card-head">
          <h2>🏦 Banked Equippable Gear <span class="tag accent" id="bankCountTag">0 items</span></h2>
          <span id="bankScanMeta" style="font-size:11px;color:var(--muted);"></span>
        </div>
        <div class="card-body">
          <div id="bankItemsList" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
        </div>
      `;
      bagCard.insertAdjacentElement("afterend", bankCard);
    }

    const c = (typeof state === "object" && state && state.character) || {};
    const bankItems = Array.isArray(c.bankItems) ? c.bankItems.filter(b => b && b.id) : [];
    const cntTag = document.getElementById("bankCountTag");
    const metaEl = document.getElementById("bankScanMeta");
    const listEl = document.getElementById("bankItemsList");
    if (!cntTag || !listEl) return;

    if (!bankItems.length) {
      cntTag.textContent = "0 synced";
      if (metaEl) metaEl.textContent = "Open your bank in WoW once with Addon v2.5.1, then /reload";
      listEl.innerHTML = `<span style="font-size:11.8px;color:var(--muted);">No banked gear cached yet — visit a Banker in-game with <code>WoWForeverHubSync v2.5.1</code>, type <code>/hubext</code> to verify, then <code>/reload</code> or log out.</span>`;
      return;
    }

    cntTag.textContent = `${bankItems.length} banked item${bankItems.length === 1 ? "" : "s"}`;
    if (metaEl) {
      const ts = Number(c.bankScannedAt) || 0;
      const ms = ts > 0 && ts < 1e12 ? ts * 1000 : ts;
      metaEl.textContent = ms ? `Scanned ${formatRelativeOrClock(ms)}` : "Auto-synced from WoW";
    }
    listEl.innerHTML = bankItems.map(b => {
      const id = Number(b.id);
      const lbl = escHub(b.name || `Item #${id}`);
      const ilvlStr = b.ilvl ? ` <span style="opacity:.7;font-size:10px;">i${escHub(b.ilvl)}</span>` : "";
      return `<span class="tag accent" style="padding:4px 8px;"><a class="wow-link" href="https://www.wowhead.com/forever/item=${id}" data-wowhead="item=${id}&domain=forever" onclick="event.preventDefault(); openSite('https://www.wowhead.com/forever/item=${id}')">${lbl}</a>${ilvlStr}</span>`;
    }).join("");
    try {
      if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") {
        window.$WowheadPower.refreshLinks();
      }
    } catch (_) {}
  }

  async function resolveUnresolvedActiveBankItems() {
    const c = (typeof state === "object" && state && state.character) || {};
    const bankItems = Array.isArray(c.bankItems) ? c.bankItems : [];
    const missing = bankItems.filter(b => b && b.id && (!b.name || !b.ilvl));
    if (!missing.length || !window.wowHub || typeof window.wowHub.resolveItems !== "function") return;
    try {
      const res = await window.wowHub.resolveItems(missing.map(b => ({ id: b.id, enchantId: b.enchantId || "" })));
      if (!res || !res.ok || !res.results) return;
      let changed = false;
      bankItems.forEach(b => {
        if (!b || !b.id) return;
        const info = res.results[`${b.id}:${b.enchantId || ""}`] || res.results[String(b.id)];
        if (info && info.name && (!b.name || !b.ilvl)) {
          b.name = info.name;
          b.ilvl = info.ilvl || b.ilvl;
          b.stats = info.stats || b.stats;
          changed = true;
        }
      });
      if (changed) {
        renderBankedGearCard();
        if (typeof renderGearListsTab === "function") renderGearListsTab();
        if (typeof scheduleSave === "function") scheduleSave();
      }
    } catch (_) {}
  }

  function installBankRenderHook() {
    if (typeof window.renderCharacter === "function" && !window.renderCharacter._bankCardHooked) {
      const origRc = window.renderCharacter;
      const wrappedRc = function () {
        const out = origRc.apply(this, arguments);
        renderBankedGearCard();
        return out;
      };
      wrappedRc._bankCardHooked = true;
      window.renderCharacter = wrappedRc;
    }
  }


  function installCharChangeEmitter() {
    if (typeof window.switchCharacter === "function" && !window.switchCharacter._p3Emitter) {
      const origSwitchChar = window.switchCharacter;
      const wrapped = function (charKey) {
        const out = origSwitchChar.apply(this, arguments);
        try {
          const nm = (typeof state === "object" && state && state.character && state.character.name) || "";
          window.dispatchEvent(new CustomEvent("wowhub:character-changed", {
            detail: { charKey: charKey || (state && state.activeCharKey) || "", name: nm }
          }));
        } catch (_) {}
        return out;
      };
      wrapped._p3Emitter = true;
      window.switchCharacter = wrapped;
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    installCharChangeEmitter();
    wrapGlobalSyncFunctions();
    installRosterHook();
    setAppVersionBadge(HUB_MODULE_VERSION);
    if (window.HubRouter) window.HubRouter.ensurePrimary();

    setTimeout(async () => {
      wrapGlobalSyncFunctions();
      installRosterHook();
      installCharChangeEmitter();
      if (window.HubRouter) window.HubRouter.ensurePrimary();
      try {
        const info = await window.wowHub.getAppInfo();
        setAppVersionBadge(pickHigherVer(info && info.version, HUB_MODULE_VERSION));
      } catch (_) {
        setAppVersionBadge(HUB_MODULE_VERSION);
      }
      runSaveHygienePass();
      installBankRenderHook();
      if (typeof renderCharacter === "function") renderCharacter();
      resolveUnresolvedActiveBankItems();
      if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
      if (typeof renderProfessionsTab === "function") renderProfessionsTab();
      if (typeof renderRosterTab === "function") renderRosterTab();
      if (typeof renderGearListsTab === "function") renderGearListsTab();
      await refreshAddonSyncStatus();
      if (typeof state === "object" && state && state.wowForeverDir && window.wowHub && typeof window.wowHub.startWowWatcher === "function") {
        window.wowHub.startWowWatcher(state.wowForeverDir);
      }
    }, 450);

    // Re-assert HubRouter once dynamic scripts finish booting so no legacy wrapper hijacks switchMode
    setTimeout(() => {
      if (window.HubRouter) window.HubRouter.ensurePrimary();
    }, 1100);
  });
})();
