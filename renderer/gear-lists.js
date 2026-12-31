// ==============================================================================
// Gear Lists & Multi-Source BiS Engine (v1.23.2)
// • Heavy-hitter live sources: Wowhead, Icy Veins, wowtbc.gg, MythicSim, Zockify, Mobalytics
// • Scraps stale pre-v1.18.1 hardcoded starter BiS presets (keeps user-made sets!)
// • Pre-Raid Anti-Downgrade check: detects owned Raid BiS items, 2H OH coverage & higher iLvl
// • 1-click "Pull All" + Live Sources spec filter (All / Holy / Shadow)
// • Wowhead-style ranked ladders (#1 BiS, #2 Alt, #3 Budget) + By Boss + Consensus Diff
// • Full Equipped / In Bags / 🏦 In Bank auto-detection + ForeverChanges Δ FC links
// • Strictly uses HTML modals + setViewsSuspended(true/false) — zero native dialogs
// ==============================================================================
(function () {
  const SOURCES_SCHEMA_VERSION = 10;

  const SLOTS = [
    { id: "head", label: "Head", enchantable: true },
    { id: "neck", label: "Neck", enchantable: true },
    { id: "shoulder", label: "Shoulders", enchantable: false },
    { id: "back", label: "Back", enchantable: true },
    { id: "chest", label: "Chest", enchantable: true },
    { id: "wrist", label: "Wrist", enchantable: true },
    { id: "hands", label: "Hands", enchantable: true },
    { id: "waist", label: "Waist", enchantable: false },
    { id: "legs", label: "Legs", enchantable: true },
    { id: "feet", label: "Feet", enchantable: true },
    { id: "ring1", label: "Ring 1", enchantable: false },
    { id: "ring2", label: "Ring 2", enchantable: false },
    { id: "trinket1", label: "Trinket 1", enchantable: false },
    { id: "trinket2", label: "Trinket 2", enchantable: false },
    { id: "mainhand", label: "Main Hand", enchantable: true },
    { id: "offhand", label: "Off-Hand", enchantable: true },
    { id: "ranged", label: "Wand / Ranged", enchantable: false }
  ];

  const CATEGORIES = ["Raid", "Dungeon", "Pix Xizzix", "Quest", "Crafted / AH", "Reputation", "PvP / Other"];

  let glViewMode = "slot"; // slot | boss | diff
  let glStatusFilter = "all"; // all | missing | obtained
  let glCategoryFilter = "all";
  let glSourceRoleFilter = "primary"; // primary | shadow | all
  let glSearchText = "";
  let glEditingSlotId = null;
  let glEditingCandidates = [];
  let glSetModalMode = "create"; // create | edit
  let glLastParsedImport = null;
  let glLastDiffState = null;
  let glIsFetchingSourceId = "";
  let glIsPullingAll = false;
  let glExpandAllAlts = false;
  const glExpandedSlots = new Set();
  const glCollapsedSlots = new Set();

  function isSlotAltsExpanded(setId, slotId) {
    const key = `${setId || ""}:${slotId}`;
    return glExpandAllAlts ? !glCollapsedSlots.has(key) : glExpandedSlots.has(key);
  }

  // Holistic WoW: Forever Phase 1 Default Enchant Recommendations (covers Neck & all enchantable slots for every class!)
  function getDefaultP1Enchant(slotId, specRole) {
    const cls = getActiveClassName().toLowerCase();
    const role = String(specRole || "holy").toLowerCase();
    const isTank = role === "utility" && (cls.includes("warrior") || cls.includes("paladin") || cls.includes("druid"));
    const isHealer = role === "holy" && (cls.includes("priest") || cls.includes("paladin") || cls.includes("druid") || cls.includes("shaman"));
    const isCasterDps = role === "shadow" || cls.includes("mage") || cls.includes("warlock");

    if (isHealer) {
      return ({
        head: "Arcanum of Focus (+8 Heal/SP) / Voracity",
        neck: "Enchant Necklace - Healing Power (+11 Heal / +4 SP)",
        back: "Enchant Cloak - Greater Resistance (+5 All)",
        chest: "Enchant Chest - Greater Stats (+4 All Stats)",
        wrist: "Enchant Bracer - Healing Power (+24 Heal)",
        hands: "Enchant Gloves - Minor Haste (+1% Haste)",
        legs: "Arcanum of Focus / Rumination (+150 Mana)",
        feet: "Enchant Boots - Speed (+8% Move Speed)",
        mainhand: "Enchant Weapon - Insight / +55 Healing",
        offhand: "Enchant Off-Hand - Wisdom"
      })[slotId] || "";
    }
    if (isCasterDps) {
      return ({
        head: "Arcanum of Focus (+8 Spell Power)",
        neck: "Enchant Necklace - Spell Power (+6 SP)",
        back: "Enchant Cloak - Greater Resistance (+5 All)",
        chest: "Enchant Chest - Greater Stats (+4 All Stats)",
        wrist: "Enchant Bracer - Mana Regen (+4 MP5)",
        hands: "Enchant Gloves - Minor Haste (+1% Haste)",
        legs: "Arcanum of Focus (+8 Spell Power)",
        feet: "Enchant Boots - Speed (+8% Move Speed)",
        mainhand: "Enchant Weapon - Spell Power (+30 SP)",
        offhand: "Enchant Off-Hand - Wisdom"
      })[slotId] || "";
    }
    if (isTank) {
      return ({
        head: "Lesser Arcanum of Constitution (+100 HP)",
        neck: "Enchant Necklace - Deflection (+5 Defense)",
        back: "Enchant Cloak - Superior Defense (+70 Armor)",
        chest: "Enchant Chest - Major Health (+100 HP)",
        wrist: "Enchant Bracer - Superior Stamina (+9 Sta)",
        hands: "Enchant Gloves - Threat / Superior Agility",
        legs: "Lesser Arcanum of Constitution (+100 HP)",
        feet: "Enchant Boots - Speed (+8% Move Speed)",
        mainhand: "Enchant Weapon - Crusader",
        offhand: "Enchant Shield - Greater Stamina (+7 Sta)"
      })[slotId] || "";
    }
    // Melee / Physical DPS (Warrior Arms/Fury, Rogue, Hunter)
    return ({
      head: "Lesser Arcanum of Rapidity (+1% Haste) / Voracity",
      neck: cls.includes("rogue") || cls.includes("hunter") ? "Enchant Necklace - Agility (Forever)" : "Enchant Necklace - Strength (Forever)",
      back: "Enchant Cloak - Lesser Agility (+3 Agi)",
      chest: "Enchant Chest - Greater Stats (+4 All Stats)",
      wrist: cls.includes("rogue") || cls.includes("hunter") ? "Enchant Bracer - Superior Agility / +9 Str" : "Enchant Bracer - Superior Strength (+9 Str)",
      hands: "Enchant Gloves - Minor Haste (+1% Haste)",
      legs: "Lesser Arcanum of Rapidity / Voracity",
      feet: "Enchant Boots - Speed (+8% Move Speed)",
      mainhand: "Enchant Weapon - Crusader",
      offhand: "Enchant Weapon - Crusader / +15 Agility"
    })[slotId] || "";
  }

  // Focused Wowhead Forever BiS + Pre-Raid BiS defaults (1 BiS + 1 Pre-BiS per spec)
  function getDefaultSourcesForClass(classNameRaw) {
    const cls = String(classNameRaw || "priest").toLowerCase();
    if (cls.includes("priest")) {
      return [
        // Holy (Primary)
        { id: "src_wh_holy_raid", name: "Wowhead (Holy BiS)", shortName: "Wowhead BiS", provider: "wowhead", specRole: "holy", phase: "raid", url: "https://www.wowhead.com/forever/guide/classes/priest/holy/bis-gear", specLabel: "Holy", notes: "Wowhead Forever Phase 1 Raid BiS" },
        { id: "src_wh_holy_pre", name: "Wowhead (Holy Pre-BiS)", shortName: "Wowhead Pre-BiS", provider: "wowhead", specRole: "holy", phase: "preraid", url: "https://www.wowhead.com/forever/guide/classes/priest/holy/bis-gear", specLabel: "Holy", notes: "Wowhead Forever Pre-Raid BiS" },
        // Shadow (Off-Spec)
        { id: "src_wh_shadow_raid", name: "Wowhead (Shadow BiS)", shortName: "Wowhead BiS", provider: "wowhead", specRole: "shadow", phase: "raid", url: "https://www.wowhead.com/forever/guide/classes/priest/shadow/bis-gear", specLabel: "Shadow", notes: "Wowhead Forever Shadow Phase 1 Raid BiS" },
        { id: "src_wh_shadow_pre", name: "Wowhead (Shadow Pre-BiS)", shortName: "Wowhead Pre-BiS", provider: "wowhead", specRole: "shadow", phase: "preraid", url: "https://www.wowhead.com/forever/guide/classes/priest/shadow/bis-gear", specLabel: "Shadow", notes: "Wowhead Forever Shadow Pre-Raid BiS" }
      ];
    }
    if (cls.includes("warrior")) {
      return [
        { id: "src_wh_arms", name: "Wowhead (Arms BiS)", shortName: "Wowhead Arms BiS", provider: "wowhead", specRole: "holy", phase: "raid", url: "https://www.wowhead.com/forever/guide/classes/warrior/arms/bis-gear", specLabel: "Arms", notes: "Wowhead Forever Arms Raid BiS" },
        { id: "src_wh_arms_pre", name: "Wowhead (Arms Pre-BiS)", shortName: "Wowhead Arms Pre", provider: "wowhead", specRole: "holy", phase: "preraid", url: "https://www.wowhead.com/forever/guide/classes/warrior/arms/bis-gear", specLabel: "Arms", notes: "Wowhead Forever Arms Pre-Raid BiS" },
        { id: "src_wh_fury", name: "Wowhead (Fury BiS)", shortName: "Wowhead Fury BiS", provider: "wowhead", specRole: "shadow", phase: "raid", url: "https://www.wowhead.com/forever/guide/classes/warrior/fury/bis-gear", specLabel: "Fury", notes: "Wowhead Forever Fury Raid BiS" },
        { id: "src_wh_fury_pre", name: "Wowhead (Fury Pre-BiS)", shortName: "Wowhead Fury Pre", provider: "wowhead", specRole: "shadow", phase: "preraid", url: "https://www.wowhead.com/forever/guide/classes/warrior/fury/bis-gear", specLabel: "Fury", notes: "Wowhead Forever Fury Pre-Raid BiS" },
        { id: "src_wh_prot", name: "Wowhead (Prot BiS)", shortName: "Wowhead Prot BiS", provider: "wowhead", specRole: "utility", phase: "raid", url: "https://www.wowhead.com/forever/guide/classes/warrior/protection/bis-gear", specLabel: "Protection", notes: "Wowhead Forever Prot Raid BiS" },
        { id: "src_wh_prot_pre", name: "Wowhead (Prot Pre-BiS)", shortName: "Wowhead Prot Pre", provider: "wowhead", specRole: "utility", phase: "preraid", url: "https://www.wowhead.com/forever/guide/classes/warrior/protection/bis-gear", specLabel: "Protection", notes: "Wowhead Forever Prot Pre-Raid BiS" }
      ];
    }
    if (cls.includes("rogue")) {
      return [
        { id: "src_wh_combat", name: "Wowhead (Combat BiS)", shortName: "Wowhead Combat BiS", provider: "wowhead", specRole: "holy", phase: "raid", url: "https://www.wowhead.com/forever/guide/classes/rogue/combat/bis-gear", specLabel: "Combat", notes: "Wowhead Forever Combat Raid BiS" },
        { id: "src_wh_combat_pre", name: "Wowhead (Combat Pre-BiS)", shortName: "Wowhead Combat Pre", provider: "wowhead", specRole: "holy", phase: "preraid", url: "https://www.wowhead.com/forever/guide/classes/rogue/combat/bis-gear", specLabel: "Combat", notes: "Wowhead Forever Combat Pre-Raid BiS" },
        { id: "src_wh_assn", name: "Wowhead (Assn BiS)", shortName: "Wowhead Assn BiS", provider: "wowhead", specRole: "shadow", phase: "raid", url: "https://www.wowhead.com/forever/guide/classes/rogue/assassination/bis-gear", specLabel: "Assassination", notes: "Wowhead Forever Assassination Raid BiS" },
        { id: "src_wh_assn_pre", name: "Wowhead (Assn Pre-BiS)", shortName: "Wowhead Assn Pre", provider: "wowhead", specRole: "shadow", phase: "preraid", url: "https://www.wowhead.com/forever/guide/classes/rogue/assassination/bis-gear", specLabel: "Assassination", notes: "Wowhead Forever Assassination Pre-Raid BiS" }
      ];
    }
    return [
      { id: "src_wh_hub", name: "Wowhead (BiS)", shortName: "Wowhead BiS", provider: "wowhead", specRole: "holy", phase: "raid", url: "https://www.wowhead.com/forever/guides", specLabel: "", notes: "Paste your class/spec Wowhead bis-gear URL" },
      { id: "src_wh_hub_pre", name: "Wowhead (Pre-BiS)", shortName: "Wowhead Pre-BiS", provider: "wowhead", specRole: "holy", phase: "preraid", url: "https://www.wowhead.com/forever/guides", specLabel: "", notes: "Paste your class/spec Wowhead Pre-Raid URL" }
    ];
  }

  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normName(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/\[|\]|\(.*?\)/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function formatStatsText(statsVal) {
    if (!statsVal) return "";
    if (Array.isArray(statsVal)) {
      return statsVal.map(x => String(x || "").trim()).filter(Boolean).slice(0, 5).join(" · ");
    }
    return String(statsVal).trim();
  }

  function guessCategoryFromSource(src, itemName = "") {
    const s = `${src || ""} ${itemName || ""}`.toLowerCase();
    if (/hyjal|barrow|onyxia|raid|t1\b|conviction|wild king|kathris|gloomlurker|gharalis|anara|minderel|stillwind|nythus|bandalar|chillhowl|tangleclaw|khalith|well of sorrow|amethrax|umbrinoth|darkhallow|ravus|darlissa|del'lynar|vaelorian/.test(s)) return "Raid";
    if (/pix|xizzix|real|serenity field|weakness analyzer|blessed band of light|channeler's ring|drape of recovery|arcanoweave cloak|penitent's cinch|magician's cord/.test(s)) return "Pix Xizzix";
    if (/quest|t0\.5|0\.5|virtuous|darkmantle|heroism|in dreams|saving the best|earnest proposition|holy bologna/.test(s)) return "Quest";
    if (/craft|tailor|leatherwork|blacksmith|boe|ah\b|auction|world drop|darkmoon|torch of light/.test(s)) return "Crafted / AH";
    if (/rep|watcher|revered|exalted|honored|argent|thorium|cenarion|stormpike|frostwolf|alterac valley|pvp|marshal|warlord/.test(s)) return "Reputation";
    if (/scholo|strat|dire maul|dm[ewn]?|brd|ubrs|lbrs|sunken|blackmaw|shaper|maraudon|dungeon/.test(s)) return "Dungeon";
    return "PvP / Other";
  }

  function extractWowheadId(str) {
    const m = String(str || "").match(/item=(\d+)|\b(\d{4,7})\b/);
    if (!m) return null;
    return Number(m[1] || m[2]) || null;
  }

  function notify(msg) {
    if (typeof showToast === "function") showToast(msg);
  }

  function persist() {
    if (typeof scheduleSave === "function") {
      scheduleSave();
    } else if (window.wowHub && typeof window.wowHub.saveState === "function" && typeof state === "object" && state) {
      window.wowHub.saveState(state);
    }
  }

  // ---------------------------------------------------------------------------
  // Slot Entry Normalizer (Ranked Candidate Ladder)
  // ---------------------------------------------------------------------------
  function parseAltStringToCandidates(altStr, fallbackCat) {
    const raw = String(altStr || "").trim();
    if (!raw) return [];
    const parts = raw.split(/\s*\/\s*|\s*,\s*(?=[A-Z])|\s*;\s*/).map(p => p.trim()).filter(Boolean);
    const out = [];
    parts.forEach(part => {
      if (part.length < 3) return;
      const parenM = part.match(/^([^(]+?)\s*\(([^)]+)\)\s*$/);
      const cleanName = (parenM ? parenM[1] : part).replace(/^(or|alt:?)\s+/i, "").trim();
      const hintSrc = parenM ? parenM[2].trim() : "";
      if (!cleanName || cleanName.length < 3) return;
      out.push({
        id: null,
        name: cleanName,
        source: hintSrc,
        category: guessCategoryFromSource(hintSrc, cleanName) !== "PvP / Other"
          ? guessCategoryFromSource(hintSrc, cleanName)
          : (fallbackCat || "Raid"),
        delta: "",
        ilvl: null,
        quality: null,
        stats: "",
        notes: ""
      });
    });
    return out;
  }

  function normalizeSlotEntry(raw) {
    if (!raw || typeof raw !== "object") {
      return { candidates: [], enchant: "", notes: "", manualObtained: false };
    }
    let candidates = [];
    if (Array.isArray(raw.candidates) && raw.candidates.length > 0) {
      candidates = raw.candidates
        .filter(c => c && (c.name || c.id))
        .map((c, idx) => ({
          rank: idx + 1,
          id: c.id ? Number(c.id) : null,
          name: String(c.name || (c.id ? `Item #${c.id}` : "")).trim(),
          source: String(c.source || "").trim(),
          category: c.category || guessCategoryFromSource(c.source, c.name),
          delta: String(c.delta || "").trim(),
          ilvl: c.ilvl || null,
          quality: c.quality != null ? c.quality : null,
          stats: formatStatsText(c.stats),
          notes: String(c.notes || "").trim()
        }));
    } else if (raw.name || raw.id) {
      candidates.push({
        rank: 1,
        id: raw.id ? Number(raw.id) : null,
        name: String(raw.name || (raw.id ? `Item #${raw.id}` : "")).trim(),
        source: String(raw.source || "").trim(),
        category: raw.category || guessCategoryFromSource(raw.source, raw.name),
        delta: String(raw.delta || "").trim(),
        ilvl: raw.ilvl || null,
        quality: raw.quality != null ? raw.quality : null,
        stats: formatStatsText(raw.stats),
        notes: ""
      });
      if (raw.alt) {
        const seenLow = new Set([candidates[0].name.toLowerCase()]);
        parseAltStringToCandidates(raw.alt, raw.category).forEach(ac => {
          const low = ac.name.toLowerCase();
          if (!seenLow.has(low) && candidates.length < 6) {
            seenLow.add(low);
            candidates.push({ ...ac, rank: candidates.length + 1 });
          }
        });
      }
    }
    return {
      candidates,
      enchant: String(raw.enchant || "").trim(),
      notes: String(raw.notes || "").trim(),
      manualObtained: !!raw.manualObtained
    };
  }

  function writeBackLegacyMirror(entryObj) {
    const norm = normalizeSlotEntry(entryObj);
    const primary = norm.candidates[0] || null;
    const alts = norm.candidates.slice(1).map(c => c.source ? `${c.name} (${c.source})` : c.name).join(" / ");
    return {
      id: primary ? (primary.id || null) : null,
      name: primary ? primary.name : "",
      source: primary ? primary.source : "",
      category: primary ? (primary.category || "Raid") : "Raid",
      ilvl: primary ? (primary.ilvl || null) : null,
      quality: primary ? (primary.quality != null ? primary.quality : null) : null,
      stats: primary ? (primary.stats || "") : "",
      alt: alts,
      enchant: norm.enchant,
      notes: norm.notes,
      manualObtained: !!norm.manualObtained,
      candidates: norm.candidates
    };
  }

  function buildTemplateSlots(templateKey) {
    if (templateKey === "from_equipped") {
      const out = {};
      const ch = (typeof state === "object" && state && state.character) || {};
      const activeLk = ch.activeLoadout || "holy";
      const eqMap = (ch.loadouts && ch.loadouts[activeLk]) || {};
      SLOTS.forEach(s => {
        const it = eqMap[s.id];
        if (it && (it.name || it.id)) {
          out[s.id] = writeBackLegacyMirror({
            id: it.id ? Number(it.id) : null,
            name: it.name || (it.id ? `Item #${it.id}` : ""),
            ilvl: it.ilvl || null,
            quality: it.quality || null,
            stats: formatStatsText(it.stats),
            source: "Snapshotted from Equipped Gear",
            category: "PvP / Other",
            enchant: it.enchant || "",
            notes: ""
          });
        }
      });
      return out;
    }
    return {};
  }

  // ---------------------------------------------------------------------------
  // Per-Character State Storage + One-Time Legacy Stale List Cleanup (v1.18.1)
  // ---------------------------------------------------------------------------
  function getActiveCharKey() {
    if (typeof state !== "object" || !state) return "default";
    if (state.activeCharKey) return String(state.activeCharKey);
    const nm = (state.character && state.character.name) ? String(state.character.name).trim() : "default";
    return nm.toLowerCase().replace(/[^a-z0-9_-]+/g, "_") || "default";
  }

  function getActiveClassName() {
    const am = (typeof state === "object" && state && state.altMeta) || {};
    const c = (typeof state === "object" && state && state.character) || {};
    return String(am.className || c.raceClass || "Priest").trim();
  }

  const LEGACY_PRESET_IDS = new Set(["gl_holy_p1_raid", "gl_holy_p1_preraid", "gl_shadow_p1_raid"]);
  const LEGACY_DEFAULT_NAMES = new Set([
    "holy — phase 1 raid bis",
    "holy — pre-raid / t0.5",
    "my holy raid plan"
  ]);

  function upgradeBucketToV1181(bucket) {
    let dirty = false;
    if (!Array.isArray(bucket.sets)) { bucket.sets = []; dirty = true; }
    if (!Array.isArray(bucket.sources)) { bucket.sources = []; dirty = true; }

    // 1. One-time purge of old stale hardcoded starter BiS sets (never touches user-imported/custom sets!)
    if (!bucket.bisMigrationV1181) {
      const before = bucket.sets.length;
      bucket.sets = bucket.sets.filter(s => {
        if (!s || !s.id) return false;
        if (LEGACY_PRESET_IDS.has(s.id)) return false;
        const lowName = String(s.name || "").trim().toLowerCase();
        const descLow = String(s.description || "").toLowerCase();
        if (LEGACY_DEFAULT_NAMES.has(lowName) && (descLow.includes("non-tailor 5pc tier 1") || descLow.includes("realistic phase 1 stepping stones"))) {
          return false;
        }
        return true;
      });
      bucket.bisMigrationV1181 = true;
      if (bucket.sets.length !== before) dirty = true;
    }

    // 2. Upgrade default source registry to include Wowhead, Icy Veins, wowtbc.gg + preserve custom URLs!
    if ((Number(bucket.sourcesVersion) || 0) < SOURCES_SCHEMA_VERSION || bucket.sources.length === 0) {
      const freshDefaults = getDefaultSourcesForClass(getActiveClassName());
      const existingById = new Map();
      const existingByUrlPhase = new Map();
      bucket.sources.forEach(s => {
        if (!s || !s.url) return;
        existingById.set(s.id, s);
        existingByUrlPhase.set(`${s.url.toLowerCase()}|${s.phase || "raid"}`, s);
      });

      const merged = freshDefaults.map(def => {
        const old = existingById.get(def.id) || existingByUrlPhase.get(`${def.url.toLowerCase()}|${def.phase || "raid"}`);
        const prevVer = Number(bucket.sourcesVersion) || 0;
        const resetProvidersV5 = new Set(["icyveins", "wowtbc", "zockify", "wowhead", "mythicsim", "mobalytics", "classicwowforever", "gsheet"]);
        const shouldReset = (prevVer < 5 && resetProvidersV5.has(def.provider)) || (prevVer < 10 && def.provider === "wowhead") || (prevVer < 8 && def.provider === "wowforeverbislist");
        const keepOldSnap = old && old.snapshot && !shouldReset;
        if (keepOldSnap) {
          return { ...def, snapshot: old.snapshot, lastFetchedAt: old.lastFetchedAt || 0, remoteCheckStamp: old.remoteCheckStamp || "", hasUpstreamUpdate: !!old.hasUpstreamUpdate };
        }
        return def;
      });

      // Keep any custom user-added sources not covered by the new defaults
      const mergedKeys = new Set(merged.map(m => `${m.url.toLowerCase()}|${m.phase || "raid"}`));
      const mergedIds = new Set(merged.map(m => m.id));
      bucket.sources.forEach(s => {
        if (!s || !s.url) return;
        const k = `${s.url.toLowerCase()}|${s.phase || "raid"}`;
        if (mergedIds.has(s.id) || mergedKeys.has(k)) return;
        if (s.id.startsWith("src_cust_") || !s.id.startsWith("src_")) {
          merged.push(s);
        }
      });

      bucket.sources = merged;
      bucket.sourcesVersion = SOURCES_SCHEMA_VERSION;
      dirty = true;
    }

    // Ensure activeSetId points somewhere valid
    const allIds = new Set([
      ...bucket.sets.map(s => s.id),
      ...bucket.sources.filter(src => (src.snapshot && src.snapshot.slots) || src.lastError).map(src => `srcview:${src.id}`)
    ]);
    if (bucket.activeSetId && !allIds.has(bucket.activeSetId)) {
      const firstLoaded = bucket.sources.find(src => src.snapshot && src.snapshot.slots);
      bucket.activeSetId = bucket.sets[0] ? bucket.sets[0].id : (firstLoaded ? `srcview:${firstLoaded.id}` : null);
      dirty = true;
    } else if (!bucket.activeSetId) {
      const firstLoaded = bucket.sources.find(src => src.snapshot && src.snapshot.slots);
      if (bucket.sets[0]) { bucket.activeSetId = bucket.sets[0].id; dirty = true; }
      else if (firstLoaded) { bucket.activeSetId = `srcview:${firstLoaded.id}`; dirty = true; }
    }

    return dirty;
  }

  function getCharBucket() {
    if (typeof state !== "object" || !state) return { activeSetId: null, sets: [], sources: [] };
    if (!state.gearListsByChar || typeof state.gearListsByChar !== "object") {
      state.gearListsByChar = {};
    }
    const key = getActiveCharKey();
    if (!state.gearListsByChar[key]) {
      state.gearListsByChar[key] = {
        activeSetId: null,
        sets: [],
        sources: getDefaultSourcesForClass(getActiveClassName()),
        sourcesVersion: SOURCES_SCHEMA_VERSION,
        bisMigrationV1181: true
      };
      persist();
    }
    const bucket = state.gearListsByChar[key];
    if (upgradeBucketToV1181(bucket)) persist();
    return bucket;
  }

  function getActiveCustomSet() {
    const bucket = getCharBucket();
    if (String(bucket.activeSetId || "").startsWith("srcview:")) return null;
    if (!bucket.sets.length) return null;
    return bucket.sets.find(s => s.id === bucket.activeSetId) || bucket.sets[0];
  }

  function getActiveSourceObj() {
    const bucket = getCharBucket();
    const id = String(bucket.activeSetId || "");
    if (!id.startsWith("srcview:")) return null;
    return bucket.sources.find(s => s.id === id.slice(8)) || null;
  }

  function isViewPreRaid(setObj, sourceObj) {
    if (sourceObj && sourceObj.phase === "preraid") return true;
    if (sourceObj && sourceObj.snapshot && sourceObj.snapshot.preRaidOnly) return true;
    const nm = String((setObj && setObj.name) || "").toLowerCase();
    return /pre[- ]?raid|pre[- ]?bis|t0\.5|dungeon set/.test(nm);
  }

  function getActiveViewSet() {
    const custom = getActiveCustomSet();
    if (custom) return { isUpstream: false, setObj: custom, sourceObj: null, isPreRaid: isViewPreRaid(custom, null) };
    const src = getActiveSourceObj();
    if (src && src.snapshot && src.snapshot.slots) {
      const obj = {
        id: `srcview:${src.id}`,
        name: src.name,
        specRole: src.specRole || "holy",
        description: `${src.notes || ""}${src.snapshot.preRaidOnly ? " · Note: Upstream lists Pre-Raid only for this spec." : ""}${src.snapshot.diagNote ? " · [" + src.snapshot.diagNote + "]" : ""}`,
        updatedAt: src.lastFetchedAt || 0,
        slots: src.snapshot.slots
      };
      return { isUpstream: true, sourceObj: src, setObj: obj, isPreRaid: isViewPreRaid(obj, src) };
    }
    if (src && src.lastError) {
      return { isUpstream: true, sourceObj: src, setObj: null, isPreRaid: src.phase === "preraid", failedSource: src };
    }
    const bucket = getCharBucket();
    if (bucket.sets[0]) return { isUpstream: false, setObj: bucket.sets[0], sourceObj: null, isPreRaid: isViewPreRaid(bucket.sets[0], null) };
    return { isUpstream: false, setObj: null, sourceObj: null, isPreRaid: false };
  }

  window.glGetTrackedSourcesForCheck = function () {
    try {
      const bucket = getCharBucket();
      return (bucket.sources || []).filter(s => s && s.url && /^https?:\/\//i.test(s.url)).map(s => ({
        id: s.id,
        name: s.name,
        provider: s.provider,
        url: s.url,
        remoteStamp: (s.snapshot && s.snapshot.remoteStamp) || "",
        remoteDate: (s.snapshot && s.snapshot.remoteDate) || "",
        remoteCheckStamp: s.remoteCheckStamp || ""
      }));
    } catch (_) {
      return [];
    }
  };

  // ---------------------------------------------------------------------------
  // Owned / Equipped / Bags / Bank + Anti-Downgrade Engine (v1.18.1!)
  // ---------------------------------------------------------------------------
  function buildOwnedIndex() {
    const equippedIds = new Set();
    const equippedNames = new Set();
    const equippedBySlot = {};
    const bankIds = new Set();
    const bankNames = new Set();
    const allOwnedIds = new Set();
    const allOwnedNames = new Set();
    const allOwnedMetaByName = new Map(); // normName -> { id, name, ilvl, where }

    const ch = (typeof state === "object" && state && state.character) || {};
    const loadouts = ch.loadouts || {};
    const activeLk = ch.activeLoadout || "holy";
    const activeMap = loadouts[activeLk] || {};

    function record(it, idSet, nameSet, whereLabel) {
      if (!it) return;
      if (it.id) idSet.add(Number(it.id));
      const nm = normName(it.name);
      if (nm && !/^item \d+$/.test(nm)) {
        nameSet.add(nm);
        if (!allOwnedMetaByName.has(nm) || (it.ilvl && !allOwnedMetaByName.get(nm).ilvl)) {
          allOwnedMetaByName.set(nm, { id: it.id ? Number(it.id) : null, name: it.name, ilvl: Number(it.ilvl) || null, where: whereLabel });
        }
      }
    }

    SLOTS.forEach(s => {
      const eq = activeMap[s.id];
      if (eq) {
        equippedBySlot[s.id] = eq;
        record(eq, equippedIds, equippedNames, "Equipped");
        record(eq, allOwnedIds, allOwnedNames, "Equipped");
      }
    });

    Object.values(loadouts).forEach(map => {
      if (!map || typeof map !== "object") return;
      Object.values(map).forEach(it => record(it, allOwnedIds, allOwnedNames, "Other Set"));
    });

    (ch.bagItems || []).forEach(it => record(it, allOwnedIds, allOwnedNames, "Bags"));
    (ch.bankItems || []).forEach(it => record(it, bankIds, bankNames, "Bank"));

    if (typeof PIX_XIZZIX_CASTER_ITEMS !== "undefined" && Array.isArray(PIX_XIZZIX_CASTER_ITEMS)) {
      PIX_XIZZIX_CASTER_ITEMS.forEach(p => {
        if (equippedIds.has(Number(p.id))) equippedNames.add(normName(p.name));
        if (allOwnedIds.has(Number(p.id))) allOwnedNames.add(normName(p.name));
        if (bankIds.has(Number(p.id))) bankNames.add(normName(p.name));
      });
    }

    return { equippedIds, equippedNames, equippedBySlot, bankIds, bankNames, allOwnedIds, allOwnedNames, allOwnedMetaByName };
  }

  function isLikelyTwoHandEquipped(owned) {
    const mh = owned.equippedBySlot && owned.equippedBySlot.mainhand;
    if (!mh) return false;
    const nm = String(mh.name || "").toLowerCase();
    return /\b(staff|stave|spire|gallowsbough|benediction|anathema|taldramir|soulrip|polearm|greatsword|greataxe|maul|halberd|spear|quarterstaff|warstaff)\b/i.test(nm);
  }

  // Collect all items listed in Raid / Tier 1 BiS lists for the same specRole (preserving full rank order!)
  function buildRaidBisIndexForRole(specRole) {
    const bucket = getCharBucket();
    const role = specRole || "holy";
    const bySlot = {}; // slotId -> [{ normName, name, id, rank, rankTag, category, sourceLabel }]

    function addFromSet(slotsObj, sourceLabel) {
      if (!slotsObj) return;
      SLOTS.forEach(s => {
        const entry = normalizeSlotEntry(slotsObj[s.id]);
        entry.candidates.slice(0, 12).forEach((cand, idx) => {
          if (!cand || !cand.name) return;
          const nn = normName(cand.name);
          if (!nn) return;
          if (!bySlot[s.id]) bySlot[s.id] = [];
          if (!bySlot[s.id].some(x => x.normName === nn)) {
            bySlot[s.id].push({
              normName: nn,
              name: cand.name,
              id: cand.id ? Number(cand.id) : null,
              rank: idx + 1,
              rankTag: String(cand.delta || "").trim(),
              category: cand.category || "Raid",
              sourceLabel
            });
          }
        });
      });
    }

    (bucket.sources || []).forEach(src => {
      if ((src.specRole || "holy") !== role) return;
      if (src.phase === "preraid" || (src.snapshot && src.snapshot.preRaidOnly)) return;
      if (src.snapshot && src.snapshot.slots) addFromSet(src.snapshot.slots, src.shortName || src.name);
    });
    (bucket.sets || []).forEach(setObj => {
      if ((setObj.specRole || "holy") !== role) return;
      if (isViewPreRaid(setObj, null)) return;
      addFromSet(setObj.slots, setObj.name);
    });
    return bySlot;
  }

  function evaluateBetterOwnedForPreRaid(slotId, primaryCand, owned, raidBisBySlot) {
    if (!primaryCand || !primaryCand.name) return null;
    const targetNorm = normName(primaryCand.name);
    const raidList = (raidBisBySlot && raidBisBySlot[slotId]) || [];
    const targetEntry = raidList.find(r => r.normName === targetNorm || (primaryCand.id && r.id && Number(primaryCand.id) === r.id));
    // If Pre-Raid #1 also appears inside the Raid BiS table (e.g. Virtuous Crown at #5), only items ranked STRICTLY ABOVE it beat it!
    const targetRank = targetEntry ? targetEntry.rank : 999;
    const eq = owned.equippedBySlot[slotId] || null;
    const eqNorm = eq ? normName(eq.name) : "";
    const eqId = eq && eq.id ? Number(eq.id) : 0;

    // Rule 1A: Currently EQUIPPED item is ranked strictly higher on the Raid BiS ladder!
    if (eq && raidList.length > 0) {
      const eqRaidHit = raidList.find(r =>
        r.rank < targetRank &&
        !/^pre[- ]?raid/i.test(r.rankTag || "") &&
        ((r.id && eqId && r.id === eqId) || (eqNorm && r.normName === eqNorm))
      );
      if (eqRaidHit) {
        return {
          kind: "better-owned",
          label: "Better Equipped",
          obtained: true,
          isEquipped: true,
          itemId: eqId || eqRaidHit.id || null,
          enchantId: eq.enchantId || "",
          quality: eq.quality != null ? eq.quality : 4,
          itemName: eq.name || eqRaidHit.name,
          ilvl: eq.ilvl || null,
          reason: `${eqRaidHit.sourceLabel} #${eqRaidHit.rank}${eqRaidHit.rankTag ? " (" + eqRaidHit.rankTag + ")" : ""} Raid BiS`
        };
      }
    }

    // Rule 1B: Another OWNED item (bags / other set / bank) is ranked strictly higher on the Raid BiS ladder!
    if (raidList.length > 0) {
      for (const r of raidList) {
        if (r.rank >= targetRank) continue;
        if (/^pre[- ]?raid/i.test(r.rankTag || "")) continue;
        const isOwned = (r.id && (owned.equippedIds.has(r.id) || owned.allOwnedIds.has(r.id) || owned.bankIds.has(r.id)))
          || owned.equippedNames.has(r.normName) || owned.allOwnedNames.has(r.normName) || owned.bankNames.has(r.normName);
        if (isOwned) {
          const meta = owned.allOwnedMetaByName.get(r.normName) || {};
          return {
            kind: "better-owned",
            label: "Better Owned",
            obtained: true,
            isEquipped: false,
            itemId: meta.id || r.id || null,
            enchantId: "",
            quality: 4,
            itemName: meta.name || r.name,
            ilvl: meta.ilvl || null,
            reason: `${r.sourceLabel} #${r.rank}${r.rankTag ? " (" + r.rankTag + ")" : ""} Raid BiS`
          };
        }
      }
    }

    // Rule 2: 2H Staff covering Off-Hand
    if (slotId === "offhand" && isLikelyTwoHandEquipped(owned)) {
      const mh = owned.equippedBySlot.mainhand;
      return {
        kind: "better-owned",
        label: "2H Covered",
        obtained: true,
        isEquipped: true,
        itemId: (mh && mh.id) ? Number(mh.id) : null,
        enchantId: (mh && mh.enchantId) || "",
        quality: (mh && mh.quality != null) ? mh.quality : null,
        itemName: (mh && mh.name) || "2H Weapon",
        ilvl: (mh && mh.ilvl) || null,
        reason: "2H weapon equipped"
      };
    }

    // Rule 3: Direct iLvl check fallback (equipped item >= +3 iLvl above Pre-Raid target — works even without Raid BiS loaded!)
    const eqIlvl = eq && Number(eq.ilvl) ? Number(eq.ilvl) : 0;
    const tgtIlvl = primaryCand && Number(primaryCand.ilvl) ? Number(primaryCand.ilvl) : 0;
    if (eq && eqIlvl > 0 && tgtIlvl > 0 && eqIlvl >= tgtIlvl + 3) {
      return {
        kind: "higher-ilvl",
        label: "Higher iLvl",
        obtained: true,
        isEquipped: true,
        itemId: eqId || null,
        enchantId: eq.enchantId || "",
        quality: eq.quality != null ? eq.quality : null,
        itemName: eq.name || `Item #${eq.id}`,
        ilvl: eqIlvl,
        reason: `iLvl ${eqIlvl} vs Pre-Raid iLvl ${tgtIlvl} — likely skip`
      };
    }

    return null;
  }

  function evaluateCandidateOwnership(cand, owned) {
    if (!cand || (!cand.name && !cand.id)) return { state: "missing", label: "Missing", obtained: false };
    if (/^\(2h staff/i.test(String(cand.name || "").trim())) {
      const mh = owned.equippedBySlot.mainhand;
      const hasMh = !!(mh && (mh.name || mh.id));
      return { state: hasMh ? "equipped" : "missing", label: hasMh ? "2H Covered" : "Optional", obtained: hasMh };
    }
    const idNum = cand.id ? Number(cand.id) : 0;
    const nm = normName(cand.name);
    if ((idNum > 0 && owned.equippedIds.has(idNum)) || (nm && owned.equippedNames.has(nm))) {
      return { state: "equipped", label: "Equipped", obtained: true };
    }
    if ((idNum > 0 && owned.allOwnedIds.has(idNum)) || (nm && owned.allOwnedNames.has(nm))) {
      return { state: "bags", label: "In Bags / Set", obtained: true };
    }
    if ((idNum > 0 && owned.bankIds.has(idNum)) || (nm && owned.bankNames.has(nm))) {
      return { state: "bank", label: "In Bank", obtained: true };
    }
    return { state: "missing", label: "Missing", obtained: false };
  }

  function evaluateSlotStatus(slotId, rawEntry, owned, ctx = null) {
    const entry = normalizeSlotEntry(rawEntry);
    if (!entry.candidates.length) {
      return { state: "empty", label: "Empty", obtained: false, equippedItem: owned.equippedBySlot[slotId] || null, entry, betterOwned: null };
    }
    const primary = entry.candidates[0];
    const pStatus = evaluateCandidateOwnership(primary, owned);
    if (pStatus.state === "equipped") {
      return { ...pStatus, equippedItem: owned.equippedBySlot[slotId] || null, entry, betterOwned: null };
    }

    // Check Pre-Raid Anti-Downgrade Protection even if Pre-Raid #1 is in Bank/Bags OR Missing!
    if (ctx && ctx.isPreRaid) {
      const better = evaluateBetterOwnedForPreRaid(slotId, primary, owned, ctx.raidBisBySlot);
      if (better) {
        return {
          state: better.kind,
          label: better.label,
          obtained: true,
          equippedItem: owned.equippedBySlot[slotId] || null,
          entry,
          betterOwned: better
        };
      }
    }

    if (pStatus.obtained) {
      return { ...pStatus, equippedItem: owned.equippedBySlot[slotId] || null, entry, betterOwned: null };
    }

    if (entry.manualObtained) {
      return { state: "manual", label: "Obtained", obtained: true, equippedItem: owned.equippedBySlot[slotId] || null, entry, betterOwned: null };
    }
    for (let i = 1; i < entry.candidates.length; i++) {
      const altSt = evaluateCandidateOwnership(entry.candidates[i], owned);
      if (altSt.obtained) {
        return { state: "alt-owned", label: `#${i + 1} Alt Owned`, obtained: false, altIdx: i, equippedItem: owned.equippedBySlot[slotId] || null, entry, betterOwned: null };
      }
    }
    return { state: "missing", label: "Missing", obtained: false, equippedItem: owned.equippedBySlot[slotId] || null, entry, betterOwned: null };
  }

  function computeSetProgress(setObj, owned, isPreRaidFlag = false) {
    if (!setObj || !setObj.slots) return { obtained: 0, total: 0, betterCount: 0, missingByCat: {} };
    let obtained = 0, total = 0, betterCount = 0;
    const missingByCat = {};
    const ctx = { isPreRaid: !!isPreRaidFlag, raidBisBySlot: isPreRaidFlag ? buildRaidBisIndexForRole(setObj.specRole || "holy") : {} };
    SLOTS.forEach(s => {
      const entry = normalizeSlotEntry(setObj.slots[s.id]);
      if (!entry.candidates.length) return;
      if (/^\(2h staff/i.test(String(entry.candidates[0].name || "").trim())) return;
      total += 1;
      const st = evaluateSlotStatus(s.id, entry, owned, ctx);
      if (st.obtained) {
        obtained += 1;
        if (st.betterOwned) betterCount += 1;
      } else {
        const cat = entry.candidates[0].category || "PvP / Other";
        missingByCat[cat] = (missingByCat[cat] || 0) + 1;
      }
    });
    return { obtained, total, betterCount, missingByCat };
  }

  function catBadgeClass(cat) {
    const c = String(cat || "").toLowerCase();
    if (c.includes("raid")) return "cat-raid";
    if (c.includes("dungeon")) return "cat-dungeon";
    if (c.includes("pix") || c.includes("real")) return "cat-pix";
    if (c.includes("quest")) return "cat-quest";
    if (c.includes("craft") || c.includes("ah") || c.includes("boe")) return "cat-crafted";
    if (c.includes("rep")) return "cat-rep";
    return "cat-other";
  }

  function qualityClass(q) {
    const v = String(q || "").toLowerCase();
    if (v === "4" || v === "epic") return "q-epic";
    if (v === "3" || v === "rare") return "q-rare";
    if (v === "2" || v === "uncommon") return "q-uncommon";
    if (v === "5" || v === "legendary") return "q-legendary";
    return "q-default";
  }

  function showGlModal(id) {
    if (typeof openModal === "function") { openModal(id); return; }
    if (window.wowHub && typeof window.wowHub.setViewsSuspended === "function") window.wowHub.setViewsSuspended(true);
    const el = document.getElementById(id);
    if (el) el.classList.add("open");
  }

  function hideGlModals() {
    if (typeof closeAllModals === "function") { closeAllModals(); return; }
    document.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
    if (window.wowHub && typeof window.wowHub.setViewsSuspended === "function") window.wowHub.setViewsSuspended(false);
    if (typeof pushLayoutBounds === "function") pushLayoutBounds();
  }

  function ensureDomMounted() {
    if (!document.getElementById("glSlotModal")) {
      const wrap = document.createElement("div");
      wrap.innerHTML = `
        <div class="modal-backdrop" id="glSlotModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3 id="glSlotModalTitle">Edit Slot Ladder</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <form onsubmit="glSaveSlotForm(event)">
              <div class="modal-body">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:12px;color:var(--muted);">Rank your <strong>#1 BiS</strong>, <strong>#2 Raid Alt</strong>, and <strong>#3 Pre-Raid / Budget</strong> options.</span>
                  <button type="button" class="mini-btn green" onclick="glAddLadderRow()">+ Add Candidate</button>
                </div>
                <div id="glLadderEditorMount" class="gl-ladder-editor"></div>
                <div class="form-grid" style="margin-top:6px;">
                  <div class="field">
                    <label>Target Enchant (Optional)</label>
                    <input type="text" id="glSlotEnchantInput" placeholder="e.g. Enchant Bracer - Healing Power (+24)" />
                  </div>
                  <div class="field">
                    <label>Slot Notes</label>
                    <input type="text" id="glSlotNotesInput" placeholder="e.g. Locks 5pc T1 bonus" />
                  </div>
                </div>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">
                  <input type="checkbox" id="glSlotManualObtained" /> Mark slot as Obtained (manual override)
                </label>
              </div>
              <div class="modal-foot">
                <button type="button" class="bar-btn" style="margin-right:auto;color:#fca5a5;" onclick="glClearEditingSlot()">Clear Slot</button>
                <button type="button" class="bar-btn" onclick="glCloseModals()">Cancel</button>
                <button type="submit" class="bar-btn green">Save Slot Ladder</button>
              </div>
            </form>
          </div>
        </div>

        <div class="modal-backdrop" id="glSetModal">
          <div class="modal">
            <div class="modal-head">
              <h3 id="glSetModalTitle">➕ New Custom BiS Set</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <form onsubmit="glSaveSetForm(event)">
              <div class="modal-body">
                <div class="form-grid">
                  <div class="field">
                    <label>Set Name *</label>
                    <input type="text" id="glSetNameInput" required placeholder="e.g. My Holy P1 Raid Plan" />
                  </div>
                  <div class="field">
                    <label>Spec / Role Color</label>
                    <select id="glSetRoleInput">
                      <option value="holy">Holy / Primary (Gold)</option>
                      <option value="shadow">Shadow / Off-Spec (Purple)</option>
                      <option value="utility">Utility / Tank / Resist (Blue)</option>
                    </select>
                  </div>
                </div>
                <div class="field" id="glSetTemplateWrap">
                  <label>Starting Template</label>
                  <select id="glSetTemplateInput">
                    <option value="blank">Blank 17-Slot BiS List</option>
                    <option value="from_equipped">Snapshot My Currently Equipped Gear</option>
                  </select>
                </div>
                <div class="field">
                  <label>Description / Notes</label>
                  <textarea id="glSetDescInput" rows="3" placeholder="Tip: You can also pull Wowhead, Icy Veins, wowtbc.gg, or MythicSim above and click Clone to My Plan!"></textarea>
                </div>
              </div>
              <div class="modal-foot">
                <button type="button" class="bar-btn" onclick="glCloseModals()">Cancel</button>
                <button type="submit" class="bar-btn green" id="glSetSubmitBtn">Create Set</button>
              </div>
            </form>
          </div>
        </div>

        <div class="modal-backdrop" id="glSourceModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3>🌐 Add / Manage BiS Sources</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <div class="modal-body">
              <div style="font-size:12px;color:var(--muted);">Built-in sources: <strong>Wowhead</strong>, <strong>Icy Veins</strong>, <strong>wowtbc.gg</strong>, <strong>wowforeverbislist</strong>, <strong>classicwowforever</strong>, <strong>MythicSim</strong>, <strong>Zockify</strong>, <strong>Mobalytics</strong> &amp; published <strong>Google Sheets</strong>.</div>
              <div class="gl-ref-box">
                <div>
                  <strong style="color:var(--gold);">📊 DoubleZug Holy Priest Theorycraft Sheet</strong>
                  <div style="font-size:11px;color:var(--muted);margin-top:2px;">Stores WowSims links &amp; healing math (not a flat slot table). Reference weights: <code>+1 Heal = 1.00</code> · <code>1 MP5 = 2.08</code> · <code>1 Spirit = 1.53</code> · <code>1 Int = 0.84</code> · <code>1% Crit = 10.36</code></div>
                </div>
                <button type="button" class="mini-btn accent" onclick="openSite('https://docs.google.com/spreadsheets/d/19SaCaDQJzhMFL-nIW4ryzFwI53FmsnDvaxRfLbvM-CE/edit?usp=sharing')">Open Sheet ↗</button>
              </div>
              <form onsubmit="glAddCustomSourceForm(event)" class="gl-add-source-box">
                <div class="form-grid">
                  <div class="field">
                    <label>Source Name *</label>
                    <input type="text" id="glSrcNameInput" required placeholder="e.g. Guild Discord BiS Guide" />
                  </div>
                  <div class="field">
                    <label>Spec Role</label>
                    <select id="glSrcRoleInput">
                      <option value="holy">Holy / Primary</option>
                      <option value="shadow">Shadow / Off-Spec</option>
                      <option value="utility">Utility / Tank</option>
                    </select>
                  </div>
                  <div class="field">
                    <label>Target Phase</label>
                    <select id="glSrcPhaseInput">
                      <option value="raid">Raid / Tier 1 BiS</option>
                      <option value="preraid">Pre-Raid BiS</option>
                    </select>
                  </div>
                </div>
                <div style="display:flex;gap:7px;align-items:flex-end;margin-top:7px;">
                  <div class="field" style="flex:1;">
                    <label>BiS Page URL *</label>
                    <input type="url" id="glSrcUrlInput" required placeholder="https://www.wowhead.com/forever/guide/classes/..." />
                  </div>
                  <button type="submit" class="bar-btn green">+ Add Source</button>
                </div>
              </form>
              <div id="glSourcesManageList" class="gl-sources-manage-list"></div>
            </div>
            <div class="modal-foot">
              <button type="button" class="bar-btn" style="margin-right:auto;" onclick="glResetSourcesToDefaults()">↺ Reset Default Sources</button>
              <button type="button" class="bar-btn" onclick="glCloseModals()">Close</button>
            </div>
          </div>
        </div>

        <div class="modal-backdrop" id="glDiffModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3 id="glDiffModalTitle">🔔 Upstream BiS Changes</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <div class="modal-body" id="glDiffModalBody"></div>
            <div class="modal-foot">
              <button type="button" class="bar-btn" onclick="glCloseModals()">Close</button>
              <button type="button" class="bar-btn green" onclick="glApplyPendingDiff()">Apply Updated Snapshot</button>
            </div>
          </div>
        </div>

        <div class="modal-backdrop" id="glImportModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3>📥 Import BiS Sheet / JSON / Gemini</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                <button type="button" class="bar-btn purple" onclick="glCaptureFromGemini()">📥 Capture from Gemini Drawer</button>
                <span style="font-size:11.5px;color:var(--muted);">Or paste Google Sheets rows (<code>Slot [Tab] Item [Tab] Source [Tab] Enchant</code>) or a <code>wowhub-gearlist</code> JSON block!</span>
              </div>
              <div class="form-grid">
                <div class="field">
                  <label>Import Target</label>
                  <select id="glImportModeSelect" onchange="glToggleImportNewName()">
                    <option value="new">Create a New Custom Set</option>
                    <option value="overwrite">Overwrite Active Custom Set</option>
                    <option value="fill_empty">Fill Only Empty Slots</option>
                  </select>
                </div>
                <div class="field" id="glImportNewNameWrap">
                  <label>New Set Name</label>
                  <input type="text" id="glImportNewNameInput" placeholder="e.g. Discord BiS Sheet" />
                </div>
              </div>
              <div class="gl-import-preview" id="glImportPreviewBox">Paste spreadsheet rows or JSON below to preview parsed slots...</div>
              <div class="field">
                <label>Paste Sheet Rows or JSON</label>
                <textarea id="glImportRawInput" rows="10" placeholder="Head\tHalo of Conviction\tOnyxia\tArcanum of Focus" oninput="glPreviewImportText()"></textarea>
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="bar-btn" onclick="glCloseModals()">Cancel</button>
              <button type="button" class="bar-btn green" onclick="glConfirmImport()">💾 Import Set</button>
            </div>
          </div>
        </div>
      `;
      while (wrap.firstElementChild) document.body.appendChild(wrap.firstElementChild);
    }
  }

  function mapSlotToken(raw, usedSlots) {
    const s = String(raw || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim();
    if (!s) return null;
    if (/^(head|helm|helmet|hat|crown|cowl)$/.test(s)) return "head";
    if (/^(neck|amulet|necklace|pendant|choker)$/.test(s)) return "neck";
    if (/^(shoulder|shoulders|mantle|pauldrons|spaulders)$/.test(s)) return "shoulder";
    if (/^(back|cloak|cape|shroud|drape)$/.test(s)) return "back";
    if (/^(chest|robe|robes|tunic|vest|body)$/.test(s)) return "chest";
    if (/^(wrist|wrists|bracer|bracers|bindings|cuffs)$/.test(s)) return "wrist";
    if (/^(hands|hand|gloves|mitts|gauntlets|handwraps)$/.test(s)) return "hands";
    if (/^(waist|belt|sash|cord|cinch|girdle)$/.test(s)) return "waist";
    if (/^(legs|leg|pants|skirt|leggings|trousers|pantaloons)$/.test(s)) return "legs";
    if (/^(feet|foot|boots|shoes|sandals|slippers|treads)$/.test(s)) return "feet";
    if (/^(ring\s*1|finger\s*1|ring\s*a)$/.test(s)) return "ring1";
    if (/^(ring\s*2|finger\s*2|ring\s*b)$/.test(s)) return "ring2";
    if (/^(ring|finger)$/.test(s)) return usedSlots.has("ring1") ? "ring2" : "ring1";
    if (/^(trinket\s*1|trinket\s*a)$/.test(s)) return "trinket1";
    if (/^(trinket\s*2|trinket\s*b)$/.test(s)) return "trinket2";
    if (/^(trinket)$/.test(s)) return usedSlots.has("trinket1") ? "trinket2" : "trinket1";
    if (/^(main\s*hand|mainhand|mh|weapon|2h|2h\s*weapon|staff|1h|1h\s*weapon|mace)$/.test(s)) return "mainhand";
    if (/^(off\s*hand|offhand|oh|held\s*in\s*off\s*hand|shield)$/.test(s)) return "offhand";
    if (/^(ranged|wand|relic|idol|totem|libram|bow|gun)$/.test(s)) return "ranged";
    return null;
  }

  function parseGearListImport(raw) {
    const text = String(raw || "").trim();
    if (!text) return null;
    const fenced = text.match(/```(?:wowhub-gearlist|json)?\s*([\s\S]*?)```/i);
    const jsonCandidate = fenced ? fenced[1].trim() : (text.startsWith("{") ? text : "");
    if (jsonCandidate) {
      try {
        const obj = JSON.parse(jsonCandidate.replace(/,\s*([}\]])/g, "$1"));
        if (obj && typeof obj === "object") {
          const slots = {};
          const used = new Set();
          if (obj.slots && typeof obj.slots === "object" && !Array.isArray(obj.slots)) {
            Object.entries(obj.slots).forEach(([k, v]) => {
              const sk = mapSlotToken(k, used) || (SLOTS.some(x => x.id === k) ? k : null);
              if (!sk || !v) return;
              used.add(sk);
              slots[sk] = typeof v === "string" ? normalizeSlotEntry({ name: v.trim() }) : normalizeSlotEntry(v);
            });
          } else if (Array.isArray(obj.items)) {
            obj.items.forEach(v => {
              const sk = mapSlotToken(v && v.slot, used);
              if (!sk) return;
              used.add(sk);
              slots[sk] = normalizeSlotEntry(v);
            });
          }
          if (Object.keys(slots).length > 0) {
            return { format: "JSON", name: String(obj.name || obj.title || "").trim(), specRole: obj.specRole || "holy", description: String(obj.description || "").trim(), slots };
          }
        }
      } catch (_) {}
    }

    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const slots = {};
    const used = new Set();
    lines.forEach(line => {
      let clean = line.replace(/^[\-\*\•]\s*/, "").trim();
      if (/^\|?[\s\-:]+\|/.test(clean)) return;
      let cols = [];
      if (clean.includes("\t")) cols = clean.split("\t").map(c => c.trim());
      else if (clean.includes("|")) cols = clean.replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      else if (/^([A-Za-z0-9 /]+):\s+(.+)$/.test(clean)) {
        const m = clean.match(/^([A-Za-z0-9 /]+):\s+(.+)$/);
        cols = [m[1].trim(), ...m[2].split(/\s+[—–-]\s+/).map(c => c.trim())];
      } else if (clean.includes(",")) {
        cols = clean.split(",").map(c => c.replace(/^"|"$/g, "").trim());
      }
      if (cols.length < 2) return;
      cols = cols.map(c => c.replace(/\*\*/g, "").replace(/`/g, "").trim());
      const sk = mapSlotToken(cols[0], used);
      if (!sk) return;
      const rawItem = cols[1] || "";
      if (!rawItem || /^(item|name|bis|gear)$/i.test(rawItem)) return;
      let itemName = rawItem, itemId = null;
      const mdLink = rawItem.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (mdLink) { itemName = mdLink[1].trim(); itemId = extractWowheadId(mdLink[2]); }
      else itemId = extractWowheadId(rawItem);
      const source = cols[2] || "", col3 = cols[3] || "", col4 = cols[4] || "";
      let enchant = "", alt = "", notes = "";
      if (/enchant|arcanum|libram|kit|oil|signet/i.test(col3)) { enchant = col3; alt = col4; }
      else if (/enchant|arcanum|libram|kit|oil|signet/i.test(col4)) { alt = col3; enchant = col4; }
      else { alt = col3; notes = col4; }
      used.add(sk);
      slots[sk] = normalizeSlotEntry({ id: itemId, name: itemName, source, category: guessCategoryFromSource(source, itemName), enchant, alt, notes });
    });
    if (Object.keys(slots).length === 0) return null;
    return { format: "Spreadsheet / Text", name: "", specRole: "holy", description: `Imported ${Object.keys(slots).length} slots on ${new Date().toLocaleDateString()}`, slots };
  }

  // ---------------------------------------------------------------------------
  // Render Helpers (By Slot, By Boss, Consensus Diff)
  // ---------------------------------------------------------------------------
  function buildComparisonSourcesForRole(specRole) {
    const bucket = getCharBucket();
    const role = specRole || "holy";
    const list = [];
    bucket.sets.filter(s => (s.specRole || "holy") === role).forEach(s => {
      list.push({ id: s.id, name: s.name, isCustom: true, slots: s.slots || {} });
    });
    bucket.sources.filter(s => (s.specRole || "holy") === role && s.snapshot && s.snapshot.slots).forEach(s => {
      list.push({ id: `srcview:${s.id}`, name: s.shortName || s.name, fullName: s.name, isCustom: false, slots: s.snapshot.slots });
    });
    return list;
  }

  function renderCandidatePillHtml(cand, rankIdx, owned, slotId, isUpstream, showPromote) {
    const ow = evaluateCandidateOwnership(cand, owned);
    const whUrl = cand.id ? `https://www.wowhead.com/forever/item=${cand.id}` : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(cand.name)}`;
    const whData = cand.id ? `data-wowhead="item=${cand.id}&domain=forever"` : "";
    const qCls = qualityClass(cand.quality);
    const rankLbl = rankIdx === 0 ? "#1 BiS" : `#${rankIdx + 1}`;
    const rankCls = rankIdx === 0 ? "bis" : (rankIdx === 1 ? "alt" : "budget");
    const statusIcon = ow.state === "equipped" ? "✓" : ow.state === "bank" ? "🏦" : ow.state === "bags" ? "🎒" : "";
    const statusMini = ow.obtained ? `<span class="gl-own-mini ${ow.state}" title="${escHtml(ow.label)}">${statusIcon} ${escHtml(ow.label)}</span>` : "";
    const ilvlMini = cand.ilvl ? `<span class="gl-ilvl-pill">i${escHtml(cand.ilvl)}</span>` : "";
    const isNumericDelta = !!(cand.delta && /(?:EP|HPS|DPS|%)/i.test(cand.delta));
    const simEp = (!isNumericDelta && typeof window.simGetEpDeltaBadge === "function")
      ? window.simGetEpDeltaBadge(cand, slotId)
      : "";
    const deltaMini = (cand.delta && !(rankIdx === 0 && /^(?:BiS|Pre-Raid BiS)$/i.test(cand.delta))
      ? `<span class="gl-delta-pill">${escHtml(cand.delta)}</span>`
      : "") + simEp;
    const fcBtn = cand.id ? `<button type="button" class="gl-fc-btn" onclick="event.stopPropagation(); openSite('https://foreverchanges.pro/item/${cand.id}')" title="Check ForeverChanges item diffs">Δ FC</button>` : "";
    const promoteBtn = (!isUpstream && showPromote && rankIdx > 0) ? `<button type="button" class="gl-promote-btn" onclick="event.stopPropagation(); glPromoteCandidate('${slotId}', ${rankIdx})" title="Promote to #1 BiS">↑ #1</button>` : "";
    const srcMini = cand.source ? `<span class="gl-cand-src">${escHtml(cand.source)}</span>` : "";
    const statsMini = (rankIdx === 0 && cand.stats) ? `<div class="gl-item-stats">${escHtml(cand.stats)}</div>` : "";

    return `
      <div class="gl-cand-row ${rankIdx === 0 ? "primary" : "alt"} ${ow.obtained ? "owned" : ""}">
        <div class="gl-cand-top">
          <span class="gl-rank-badge ${rankCls}">${rankLbl}</span>
          <a class="gl-item-link ${qCls}" href="${escHtml(whUrl)}" ${whData} onclick="event.preventDefault(); openSite('${escHtml(whUrl)}')">${escHtml(cand.name)}</a>
          ${ilvlMini}${deltaMini}${statusMini}${fcBtn}${promoteBtn}
          ${srcMini ? `<span class="gl-cand-cat ${catBadgeClass(cand.category)}">${escHtml(cand.category || "Raid")}</span>` : ""}
        </div>
        ${srcMini ? `<div class="gl-cand-meta">${srcMini}</div>` : ""}
        ${statsMini}
      </div>
    `;
  }

  function doesEnchantMatchTarget(curEnchRaw, targetEnchRaw, slotId) {
    const curRaw = String(curEnchRaw || "").trim();
    const tgtRaw = String(targetEnchRaw || "").trim();
    if (!curRaw || !tgtRaw) return false;

    const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9+%]+/g, " ").replace(/\s+/g, " ").trim();
    const curFull = norm(curRaw);
    const curNoParen = norm(curRaw.replace(/\([^)]*\)/g, " "));
    if (!curFull || /^enchant\s*#?\d+$/.test(curFull)) return false;

    // Split multi-option targets like "Arcanum of Focus (+8 Heal/SP) / Voracity"
    const options = tgtRaw.split(/\s*\/\s*(?![^()]*\))|\s+or\s+/i).map(s => s.trim()).filter(Boolean);

    const ALIAS_RULES = [
      { targetRe: /\bvoracity\b/i, curRe: /\bvoracity\b|\+8\s+(?:intellect|spirit|stamina|agility|strength)\b/i },
      { targetRe: /\barcanum\s+of\s+focus\b|\bfocus\b/i, curRe: /\bfocus\b|\+8\s+spell\s+(?:damage|power)|\+8\s+healing/i },
      { targetRe: /\brumination\b/i, curRe: /\brumination\b|\+150\s+mana\b/i },
      { targetRe: /\bconstitution\b/i, curRe: /\bconstitution\b|\+100\s+health\b/i },
      { targetRe: /\brapidity\b/i, curRe: /\brapidity\b|\+?1%\s*(?:attack\s+)?haste\b/i },
      { targetRe: /\bminor\s+haste\b/i, curRe: /\bminor\s+haste\b|\+?1%\s*(?:spell\s+|attack\s+)?haste\b/i },
      { targetRe: /\bgreater\s+stats\b/i, curRe: /\bgreater\s+stats\b|\+4\s+(?:all\s+)?stats\b/i },
      { targetRe: /\bmajor\s+intellect\b/i, curRe: /\bmajor\s+intellect\b|\+10\s+intellect\b/i },
      { targetRe: /\bmighty\s+intellect\b/i, curRe: /\bmighty\s+intellect\b|\+22\s+intellect\b/i },
      { targetRe: /\bmighty\s+spirit\b/i, curRe: /\bmighty\s+spirit\b|\+20\s+spirit\b/i },
      { targetRe: /\bmajor\s+health\b/i, curRe: /\bmajor\s+health\b|\+100\s+health\b/i },
      { targetRe: /\bmajor\s+mana\b/i, curRe: /\bmajor\s+mana\b|\+100\s+mana\b/i },
      { targetRe: /\bgreater\s+resistance\b/i, curRe: /\bgreater\s+resistance\b|\+5\s+(?:to\s+)?all\s+resist/i },
      { targetRe: /\bsuperior\s+defense\b/i, curRe: /\bsuperior\s+defense\b|\+70\s+armor\b/i },
      { targetRe: /\bgreater\s+fire\s+resistance\b/i, curRe: /\bgreater\s+fire\s+resist|\+15\s+fire\s+resist/i },
      { targetRe: /\bmana\s+regen(?:eration)?\b|\+4\s*mp5\b/i, curRe: /\bmana\s+regen|\b4\s*mp5\b|4\s+mana\s+per\s+5/i },
      { targetRe: /\bminor\s+speed\b/i, curRe: /\b(?:minor\s+)?speed\b|move\s+speed/i },
      { targetRe: /\bspeed\b/i, curRe: /\bspeed\b/i, rejectCurRe: /\bminor\s+speed\b/i },
      { targetRe: /\binsight\b/i, curRe: /\binsight\b/i },
      { targetRe: /\bwisdom\b/i, curRe: /\bwisdom\b/i },
      { targetRe: /\brecovery\b/i, curRe: /\brecovery\b/i },
      { targetRe: /\brevelation\b/i, curRe: /\brevelation\b/i },
      { targetRe: /\bcrusader\b/i, curRe: /\bcrusader\b/i },
      { targetRe: /\bdeflection\b/i, curRe: /\bdeflection\b|\+5\s+defense\b/i },
      { targetRe: /\bthreat\b/i, curRe: /\bthreat\b/i },
      { targetRe: /\bmystic\s+rugged\b/i, curRe: /\bmystic\s+rugged\b|\+6\s+spell\s+power/i },
      { targetRe: /\bsuperior\s+strength\b/i, curRe: /\bsuperior\s+strength\b|\+9\s+strength\b/i },
      { targetRe: /\bsuperior\s+stamina\b/i, curRe: /\bsuperior\s+stamina\b|\+9\s+stamina\b/i },
      { targetRe: /\bsuperior\s+agility\b/i, curRe: /\bsuperior\s+agility\b|\+15\s+agility\b/i },
      { targetRe: /\blesser\s+agility\b/i, curRe: /\blesser\s+agility\b|\+3\s+agility\b/i },
      { targetRe: /\bhealing\s+power\b|\+55\s+heal|\+24\s+heal|\+11\s+heal/i, curRe: /\bhealing\s+power\b|\+(?:11|24|55)\s+heal/i },
      { targetRe: /\bspell\s+power\b|\+30\s*sp\b|\+6\s*sp\b/i, curRe: /\bspell\s+power\b|\+(?:6|30)\s+spell/i }
    ];

    for (const opt of options) {
      const optNoParen = opt.replace(/\([^)]*\)/g, " ").trim();
      const core = optNoParen
        .replace(/^enchant\s+(?:2h\s+weapon|weapon|off[- ]?hand|necklace|cloak|chest|bracer|gloves|boots|shield)\s*[-—:]\s*/i, "")
        .trim();
      const coreNorm = norm(core);
      const optNorm = norm(optNoParen);

      // Guard Minor Speed vs full Speed (+8%)
      if (coreNorm === "speed" && /\bminor\s+speed\b/i.test(curRaw)) continue;

      if (coreNorm.length >= 4 && (curFull.includes(coreNorm) || curNoParen.includes(coreNorm))) {
        return true;
      }
      if (optNorm.length >= 5 && (curFull.includes(optNorm) || optNorm.includes(curNoParen) && curNoParen.length >= 5)) {
        return true;
      }

      for (const rule of ALIAS_RULES) {
        if (rule.targetRe.test(opt)) {
          if (rule.rejectCurRe && rule.rejectCurRe.test(curRaw)) continue;
          if (rule.curRe.test(curRaw)) return true;
        }
      }
    }
    return false;
  }

  function renderEquippedItemLinkHtml(eqCur, fallbackText = "Empty") {
    if (!eqCur || (!eqCur.name && !eqCur.id)) {
      return `<span>${escHtml(fallbackText)}</span>`;
    }
    const label = eqCur.name || `Item #${eqCur.id}`;
    const url = eqCur.id
      ? `https://www.wowhead.com/forever/item=${eqCur.id}`
      : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(label)}`;
    const whAttr = eqCur.id
      ? `data-wowhead="item=${eqCur.id}&domain=forever${eqCur.enchantId ? "&ench=" + encodeURIComponent(eqCur.enchantId) : ""}" data-wh-icon-size="0" data-wh-rename-link="false"`
      : "";
    const qCls = qualityClass(eqCur.quality);
    return `<a class="gl-slot-cur-link ${qCls}" href="${escHtml(url)}" ${whAttr} onclick="event.preventDefault(); openSite('${escHtml(url)}')">${escHtml(label)}</a>`;
  }

  function renderBySlotTable(activeSet, isUpstream, isPreRaid, owned) {
    const q = glSearchText.trim().toLowerCase();
    const ctx = { isPreRaid, raidBisBySlot: isPreRaid ? buildRaidBisIndexForRole(activeSet.specRole || "holy") : {} };

    const rowsHtml = SLOTS.map(slot => {
      const st = evaluateSlotStatus(slot.id, activeSet.slots && activeSet.slots[slot.id], owned, ctx);
      const entry = st.entry;

      if (glStatusFilter === "missing" && (st.obtained || st.state === "empty")) return "";
      if (glStatusFilter === "obtained" && !st.obtained) return "";
      if (glCategoryFilter !== "all" && !entry.candidates.some(c => (c.category || "") === glCategoryFilter)) return "";
      if (q) {
        const hay = [slot.label, entry.enchant, entry.notes, st.betterOwned && st.betterOwned.itemName, ...entry.candidates.map(c => `${c.name} ${c.source} ${c.stats}`)].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return "";
      }

      const eqCur = st.equippedItem;
      const curName = eqCur && eqCur.name ? eqCur.name : "Empty";
      const rowCls = st.obtained ? "gl-row-obtained" : "";

      let ladderHtml = `<span class="gl-empty-slot">Unassigned — click ✏️ to add #1 BiS &amp; alts</span>`;
      if (entry.candidates.length > 0) {
        let betterBanner = "";
        if (st.betterOwned) {
          const bVerb = st.betterOwned.isEquipped ? "Wearing" : "Keeping";
          const bUrl = st.betterOwned.itemId
            ? `https://www.wowhead.com/forever/item=${st.betterOwned.itemId}`
            : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(st.betterOwned.itemName)}`;
          const bWh = st.betterOwned.itemId
            ? `data-wowhead="item=${st.betterOwned.itemId}&domain=forever${st.betterOwned.enchantId ? "&ench=" + encodeURIComponent(st.betterOwned.enchantId) : ""}" data-wh-icon-size="0" data-wh-rename-link="false"`
            : "";
          const bLink = `<a class="gl-item-link ${qualityClass(st.betterOwned.quality)}" href="${escHtml(bUrl)}" ${bWh} onclick="event.preventDefault(); openSite('${escHtml(bUrl)}')">${escHtml(st.betterOwned.itemName)}</a>`;
          betterBanner = `<div class="gl-better-banner ${st.betterOwned.kind}">
              <strong>⬆ ${bVerb} ${bLink}${st.betterOwned.ilvl ? ` (i${st.betterOwned.ilvl})` : ""}</strong>
              <span>— ${escHtml(st.betterOwned.reason)} (beats Pre-Raid #1)</span>
            </div>`;
        }
        const altList = entry.candidates.slice(1, 12);
        const setKey = activeSet && activeSet.id ? activeSet.id : "";
        const isExpanded = isSlotAltsExpanded(setKey, slot.id);
        const primaryHtml = renderCandidatePillHtml(entry.candidates[0], 0, owned, slot.id, isUpstream, entry.candidates.length > 1);
        const altsToggle = altList.length > 0
          ? `<button type="button" class="gl-alts-toggle" onclick="event.stopPropagation(); glToggleSlotAlts('${escHtml(setKey)}', '${slot.id}')">${isExpanded ? "▾ Hide" : "▸ Show"} ${altList.length} alt${altList.length === 1 ? "" : "s"}</button>`
          : "";
        const altsHtml = (altList.length > 0 && isExpanded)
          ? altList.map((c, i) => renderCandidatePillHtml(c, i + 1, owned, slot.id, isUpstream, true)).join("")
          : "";
        ladderHtml = betterBanner + `<div class="gl-cand-ladder">${primaryHtml}${altsToggle}${altsHtml}</div>`;
        if (entry.notes) ladderHtml += `<div class="gl-note-line">💡 ${escHtml(entry.notes)}</div>`;
      }

      let enchantCellHtml = `<span style="color:var(--muted);font-size:11px;">—</span>`;
      if (slot.enchantable) {
        const recEnch = !entry.enchant ? getDefaultP1Enchant(slot.id, activeSet && activeSet.specRole) : "";
        const effectiveTarget = entry.enchant || recEnch;
        const hasEqItem = !!(eqCur && (eqCur.name || eqCur.id));
        const hasTargetEnch = !!(effectiveTarget && hasEqItem && eqCur.enchant && doesEnchantMatchTarget(eqCur.enchant, effectiveTarget, slot.id));
        const enchStateCls = hasTargetEnch ? "matched" : "unmatched";
        const tgtEnch = entry.enchant
          ? `<div class="gl-enchant-target ${enchStateCls}">${hasTargetEnch ? "✓ " : ""}${escHtml(entry.enchant)}</div>`
          : (recEnch
              ? `<div class="gl-enchant-rec ${enchStateCls}" title="Guide did not specify an enchant — showing WoW: Forever Phase 1 default"><span class="gl-rec-tag">P1 rec</span> ${hasTargetEnch ? "✓ " : ""}${escHtml(recEnch)}</div>`
              : `<div style="color:var(--muted);font-size:11px;">No target enchant</div>`);
        let curEnchHtml = "";
        if (hasEqItem) {
          if (hasTargetEnch) {
            curEnchHtml = `<div class="gl-enchant-cur matched">On gear: ${escHtml(eqCur.enchant)}</div>`;
          } else if (eqCur.enchant) {
            curEnchHtml = `<div class="gl-enchant-cur">Now: ${escHtml(eqCur.enchant)}</div>`;
          } else {
            curEnchHtml = `<div class="gl-enchant-missing">⚠ Unenchanted</div>`;
          }
        }
        enchantCellHtml = tgtEnch + curEnchHtml;
      }

      const primary = entry.candidates[0];
      const canPush = primary && primary.name && !st.obtained && !/^\(2h staff/i.test(primary.name);
      const statusIcon = st.state === "better-owned" || st.state === "higher-ilvl" ? "⬆ " : st.state === "equipped" ? "✓ " : st.state === "bank" ? "🏦 " : st.state === "bags" ? "🎒 " : st.state === "manual" ? "☑ " : st.state === "alt-owned" ? "★ " : "";
      const pillCls = st.state === "bank" ? "bags" : st.state;

      return `
        <tr class="${rowCls}">
          <td style="width:36px;text-align:center;">
            ${isUpstream
              ? `<span style="color:${st.obtained ? "var(--green)" : "var(--muted)"};">${st.obtained ? "✓" : "○"}</span>`
              : `<input type="checkbox" ${st.obtained ? "checked" : ""} onchange="glToggleManualObtained('${slot.id}', this.checked)" />`}
          </td>
          <td style="width:166px;">
            <div class="gl-slot-name">${escHtml(slot.label)}</div>
            <div class="gl-slot-cur">Now: ${renderEquippedItemLinkHtml(eqCur, "Empty")}</div>
          </td>
          <td style="width:118px;">
            <span class="gl-status-pill ${pillCls}">${statusIcon}${escHtml(st.label)}</span>
          </td>
          <td>${ladderHtml}</td>
          <td style="width:190px;">${enchantCellHtml}</td>
          <td class="gl-actions-cell" style="width:108px;">
            ${!isUpstream ? `<button type="button" class="mini-btn accent" onclick="glOpenSlotModal('${slot.id}')" title="Edit #1/#2/#3 ladder &amp; enchant">✏️</button>` : ""}
            ${isUpstream && primary && !st.betterOwned ? `<button type="button" class="mini-btn gold" onclick="glCopyItemToActivePlan('${slot.id}', 0)" title="Copy #1 to My Plan">→ Plan</button>` : ""}
            ${canPush ? `<button type="button" class="mini-btn green" onclick="glPushSlotToRoute('${slot.id}')" title="Add missing #1 item to Pre-BiS &amp; Route">🗺️</button>` : ""}
          </td>
        </tr>
      `;
    }).join("");

    return `
      <table class="gl-table">
        <thead>
          <tr>
            <th style="width:36px;text-align:center;">Got</th>
            <th style="width:166px;">Slot &amp; Current</th>
            <th style="width:118px;">Status</th>
            <th>Ranked BiS Ladder (#1 BiS → Alts &amp; Source)</th>
            <th style="width:190px;">Target Enchant</th>
            <th style="width:108px;text-align:right;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px;">No slots match your filter.</td></tr>`}
        </tbody>
      </table>
    `;
  }

  function renderByBossMatrix(activeSet, isPreRaid, owned) {
    const groups = new Map();
    const ctx = { isPreRaid, raidBisBySlot: isPreRaid ? buildRaidBisIndexForRole(activeSet.specRole || "holy") : {} };

    SLOTS.forEach(slot => {
      const st = evaluateSlotStatus(slot.id, activeSet.slots && activeSet.slots[slot.id], owned, ctx);
      st.entry.candidates.slice(0, 3).forEach((cand, idx) => {
        if (!cand || !cand.name || /^\(2h staff/i.test(cand.name)) return;
        const ow = evaluateCandidateOwnership(cand, owned);
        const isCoveredBetter = idx === 0 && !!st.betterOwned;
        const effObtained = ow.obtained || isCoveredBetter;
        if (glStatusFilter === "missing" && effObtained) return;
        if (glStatusFilter === "obtained" && !effObtained) return;
        if (glCategoryFilter !== "all" && (cand.category || "") !== glCategoryFilter) return;
        const srcKey = (cand.source || cand.category || "Unspecified Source").replace(/\s*\(T1.*?\)/i, "").trim();
        if (glSearchText.trim() && !`${srcKey} ${cand.name} ${slot.label}`.toLowerCase().includes(glSearchText.trim().toLowerCase())) return;
        if (!groups.has(srcKey)) groups.set(srcKey, { source: srcKey, category: cand.category || "Raid", items: [] });
        groups.get(srcKey).items.push({ slotLabel: slot.label, rank: idx + 1, cand, ow, isCoveredBetter, betterLabel: st.betterOwned ? st.betterOwned.label : "" });
      });
    });

    const sorted = [...groups.values()].sort((a, b) => {
      const aMiss = a.items.filter(x => !x.ow.obtained && !x.isCoveredBetter && x.rank === 1).length;
      const bMiss = b.items.filter(x => !x.ow.obtained && !x.isCoveredBetter && x.rank === 1).length;
      return bMiss - aMiss || b.items.length - a.items.length;
    });

    if (!sorted.length) return `<div class="gl-empty-state">No raid/boss drops match your current filter.</div>`;

    return `<div class="gl-boss-grid">${sorted.map(g => {
      const needed = g.items.filter(x => !x.ow.obtained && !x.isCoveredBetter).length;
      const bisNeeded = g.items.filter(x => !x.ow.obtained && !x.isCoveredBetter && x.rank === 1).length;
      return `
        <div class="gl-boss-card ${bisNeeded > 0 ? "has-bis" : ""}">
          <div class="gl-boss-head">
            <div><span class="gl-cat-badge ${catBadgeClass(g.category)}" style="margin-right:6px;">${escHtml(g.category)}</span><strong>${escHtml(g.source)}</strong></div>
            <span class="tag ${bisNeeded > 0 ? "holy" : (needed > 0 ? "accent" : "green")}">${bisNeeded > 0 ? `${bisNeeded} #1 BiS Needed` : (needed > 0 ? `${needed} Alt Needed` : "Cleared ✓")}</span>
          </div>
          <div class="gl-boss-items">
            ${g.items.map(it => {
              const whUrl = it.cand.id ? `https://www.wowhead.com/forever/item=${it.cand.id}` : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(it.cand.name)}`;
              const whData = it.cand.id ? `data-wowhead="item=${it.cand.id}&domain=forever"` : "";
              const lbl = it.isCoveredBetter ? `⬆ ${it.betterLabel}` : it.ow.label;
              const cls = it.isCoveredBetter ? "equipped" : it.ow.state;
              return `
                <div class="gl-boss-item-row ${it.ow.obtained || it.isCoveredBetter ? "owned" : ""}">
                  <span class="gl-rank-badge ${it.rank === 1 ? "bis" : "alt"}">#${it.rank}</span>
                  <span class="tag muted">${escHtml(it.slotLabel)}</span>
                  <a class="gl-item-link ${qualityClass(it.cand.quality)}" href="${escHtml(whUrl)}" ${whData} onclick="event.preventDefault(); openSite('${escHtml(whUrl)}')">${escHtml(it.cand.name)}</a>
                  <span class="gl-own-mini ${cls}" style="margin-left:auto;">${escHtml(lbl)}</span>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }).join("")}</div>`;
  }

  function renderConsensusDiffView(activeSet, owned) {
    const role = (activeSet && activeSet.specRole) || "holy";
    const sources = buildComparisonSourcesForRole(role);
    if (sources.length < 2) {
      return `
        <div class="gl-empty-state">
          <strong>Need at least 2 loaded sources for "${escHtml(role.toUpperCase())}" to run Consensus Diff.</strong>
          <div style="margin-top:6px;color:var(--muted);">Click <strong>↻ Pull All</strong> above (or pull individual chips like Wowhead, Icy Veins, wowtbc.gg &amp; Zockify) to compare every #1 pick side-by-side!</div>
        </div>
      `;
    }

    let agreedCount = 0, contestedCount = 0;
    const rowsHtml = SLOTS.map(slot => {
      const picks = sources.map(src => ({ src, top: normalizeSlotEntry(src.slots && src.slots[slot.id]).candidates[0] || null }));
      const nonEmpty = picks.filter(p => p.top && p.top.name);
      const uniqueNames = [...new Set(nonEmpty.map(p => normName(p.top.name)))];
      const isAgreed = nonEmpty.length >= 2 && uniqueNames.length === 1;
      const isContested = nonEmpty.length >= 2 && uniqueNames.length > 1;
      if (isAgreed) agreedCount++;
      if (isContested) contestedCount++;

      const statusBadge = isAgreed ? `<span class="tag green">✓ Agreed (${nonEmpty.length}/${nonEmpty.length})</span>` : isContested ? `<span class="tag holy">⚡ Contested</span>` : `<span class="tag muted">Partial</span>`;
      const colsHtml = picks.map(({ src, top }) => {
        if (!top) return `<td style="color:var(--muted);font-size:11.5px;">—</td>`;
        const ow = evaluateCandidateOwnership(top, owned);
        const whUrl = top.id ? `https://www.wowhead.com/forever/item=${top.id}` : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(top.name)}`;
        const whData = top.id ? `data-wowhead="item=${top.id}&domain=forever"` : "";
        return `
          <td class="${isContested ? "gl-diff-contested" : ""}">
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
              <a class="gl-item-link ${qualityClass(top.quality)}" href="${escHtml(whUrl)}" ${whData} onclick="event.preventDefault(); openSite('${escHtml(whUrl)}')">${escHtml(top.name)}</a>
              ${ow.obtained ? `<span class="gl-own-mini ${ow.state}">✓</span>` : ""}
              ${!src.isCustom ? `<button type="button" class="gl-promote-btn" onclick="glCopyNamedToMyPlan('${slot.id}', '${escHtml(src.id)}')" title="Use as #1 in My Plan">Use</button>` : ""}
            </div>
            ${top.source ? `<div style="font-size:10.5px;color:var(--muted);">${escHtml(top.source)}</div>` : ""}
          </td>
        `;
      }).join("");

      return `<tr><td style="font-weight:700;color:#fff;white-space:nowrap;">${escHtml(slot.label)}</td><td style="white-space:nowrap;">${statusBadge}</td>${colsHtml}</tr>`;
    }).join("");

    return `
      <div class="gl-consensus-summary">
        <span class="tag green">✓ ${agreedCount} Agreed</span>
        <span class="tag holy">⚡ ${contestedCount} Contested (sim candidates!)</span>
        <span style="font-size:11.5px;color:var(--muted);margin-left:auto;">Comparing ${sources.length} sources for <strong>${escHtml(role.toUpperCase())}</strong></span>
      </div>
      <div style="overflow-x:auto;">
        <table class="gl-table">
          <thead><tr><th style="width:105px;">Slot</th><th style="width:125px;">Consensus</th>${sources.map(s => `<th>${escHtml(s.name)} ${s.isCustom ? `<span class="tag gold" style="margin-left:3px;">MINE</span>` : ""}</th>`).join("")}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Main Render Function
  // ---------------------------------------------------------------------------
  function renderGearListsTab() {
    ensureDomMounted();
    const bucket = getCharBucket();
    const { isUpstream, setObj: activeSet, sourceObj, isPreRaid, failedSource } = getActiveViewSet();
    const owned = buildOwnedIndex();

    const prog = activeSet ? computeSetProgress(activeSet, owned, isPreRaid) : { obtained: 0, total: 0, betterCount: 0, missingByCat: {} };
    const badge = document.getElementById("badge-gearlists");
    if (badge) badge.textContent = `${prog.obtained}/${prog.total || 17}`;
    if (typeof window.gpUpdateSidebarBadge === "function") window.gpUpdateSidebarBadge();

    const mount = document.getElementById("gearListsPanelMount");
    if (!mount) return;
    const pct = prog.total > 0 ? Math.round((prog.obtained / prog.total) * 100) : 0;

    // Group labels cleanly for active character class
    const clsLow = getActiveClassName().toLowerCase();
    const primaryLbl = clsLow.includes("priest") ? "Holy" : clsLow.includes("warrior") ? "Arms" : clsLow.includes("rogue") ? "Combat" : "Primary";
    const secLbl = clsLow.includes("priest") ? "Shadow" : clsLow.includes("warrior") ? "Fury" : clsLow.includes("rogue") ? "Assn" : "Off-Spec";

    const filteredSources = (bucket.sources || []).filter(s => {
      if (glSourceRoleFilter === "all") return true;
      if (glSourceRoleFilter === "shadow") return s.specRole === "shadow";
      return s.specRole === "holy" || s.specRole === "utility";
    });

    const sourceChipsHtml = filteredSources.map(src => {
      const hasSnap = !!(src.snapshot && src.snapshot.slots);
      const isAct = isUpstream && sourceObj && sourceObj.id === src.id;
      const fetching = glIsFetchingSourceId === src.id;
      const staleDot = src.hasUpstreamUpdate ? `<span class="gl-upd-dot" title="Upstream update detected!">●</span>` : "";
      const phaseTag = src.phase === "preraid" ? "PRE" : "T1";
      return `
        <div class="gl-source-chip-wrap ${isAct ? "active" : ""} ${src.hasUpstreamUpdate ? "has-update" : ""} ${(!hasSnap && src.lastError) ? "has-err" : ""}">
          <button type="button" class="gl-src-main-btn" onclick="${(hasSnap || src.lastError) ? `glSelectSet('srcview:${escHtml(src.id)}')` : `glFetchSource('${escHtml(src.id)}')`}" title="${escHtml(src.lastError || src.url)}">
            ${staleDot}
            <span>${escHtml(src.shortName || src.name)}</span>
            <span class="gl-phase-mini ${src.phase === "preraid" ? "pre" : "t1"}">${phaseTag}</span>
            ${hasSnap ? `<span class="gl-src-cnt">${Object.keys(src.snapshot.slots).length}</span>` : (src.lastError ? `<span class="gl-src-cnt err" title="${escHtml(src.lastError)}">⚠</span>` : `<span class="gl-src-cnt fetch">Pull</span>`)}
          </button>
          <button type="button" class="gl-src-fetch-btn" onclick="glFetchSource('${escHtml(src.id)}')" ${fetching || glIsPullingAll ? "disabled" : ""} title="Fetch live snapshot from ${escHtml(src.name)}">${fetching ? "⏳" : "↻"}</button>
          <button type="button" class="gl-src-fetch-btn" onclick="openSite('${escHtml(src.url)}')" title="Open ${escHtml(src.name)} in browser">↗</button>
        </div>
      `;
    }).join("");

    const customTabsHtml = bucket.sets.map(s => {
      const pre = isViewPreRaid(s, null);
      const p = computeSetProgress(s, owned, pre);
      const isAct = activeSet && !isUpstream && s.id === activeSet.id;
      return `
        <button type="button" class="gl-set-tab ${isAct ? "active spec-" + (s.specRole || "holy") : ""}" onclick="glSelectSet('${escHtml(s.id)}')">
          <span>📋 ${escHtml(s.name)}</span>
          <span class="gl-set-tab-count">${p.obtained}/${p.total || 17}</span>
        </button>
      `;
    }).join("");

    const missingSrcChips = Object.entries(prog.missingByCat)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, cnt]) => `<span class="gl-src-chip">${escHtml(cat)}: <strong>${cnt}</strong></span>`)
      .join("");

    let contentHtml = "";
    if (failedSource && !activeSet) {
      contentHtml = `
        <div class="gl-recovery-card">
          <div class="gl-rec-title">⚠ Could not auto-parse <strong>${escHtml(failedSource.name)}</strong></div>
          <div class="gl-rec-msg">${escHtml(failedSource.lastError)}</div>
          <div class="gl-rec-hint">Some sites &amp; custom Google Sheets render dynamically or use non-standard layouts. Open the page directly in a Hub tab and copy/paste its rows into <strong>Import Sheet / JSON</strong> — it takes 5 seconds and saves cleanly to your custom sets!</div>
          <div class="gl-rec-actions">
            <button type="button" class="bar-btn gold" onclick="openSite('${escHtml(failedSource.url)}')">↗ Open ${escHtml(failedSource.shortName || failedSource.name)}</button>
            <button type="button" class="bar-btn accent" onclick="glOpenImportModal('${escHtml(failedSource.name)}')">📥 Paste Rows / Import</button>
            <button type="button" class="bar-btn green" onclick="glFetchSource('${escHtml(failedSource.id)}')">↻ Retry Pull</button>
          </div>
        </div>
      `;
    } else if (!activeSet) {
      contentHtml = `
        <div class="gl-empty-state">
          <div style="font-size:14px;color:#fff;font-weight:800;margin-bottom:6px;">Ready to pull fresh live BiS lists!</div>
          <div style="color:var(--muted);max-width:540px;margin:0 auto 12px;line-height:1.5;">Click <strong>↻ Pull All</strong> (or <strong>Wowhead BiS</strong> / <strong>Wowhead Pre-BiS</strong>) to pull live guides — or click <strong>🧪 Inspect Wowhead</strong> to copy the exact page structure for parser tuning.</div>
          <button type="button" class="bar-btn green" onclick="glPullAllVisibleSources()">↻ Pull All ${escHtml(glSourceRoleFilter === "shadow" ? secLbl : primaryLbl)} Sources</button>
        </div>
      `;
    } else if (glViewMode === "boss") {
      contentHtml = renderByBossMatrix(activeSet, isPreRaid, owned);
    } else if (glViewMode === "diff") {
      contentHtml = renderConsensusDiffView(activeSet, owned);
    } else {
      contentHtml = renderBySlotTable(activeSet, isUpstream, isPreRaid, owned);
    }

    mount.innerHTML = `
      <div class="card">
        <div class="card-head gl-top-bar">
          <h2>🎯 Endgame BiS &amp; Multi-Source Lists <span class="tag gold">${escHtml((state && state.character && state.character.name) || "Character")}</span></h2>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
            <button type="button" class="bar-btn green" onclick="glOpenNewSetModal()">+ New Set</button>
            <button type="button" class="bar-btn accent" onclick="glOpenImportModal()">📥 Import Sheet / JSON</button>
            <button type="button" class="bar-btn" onclick="glOpenManageSourcesModal()">🌐 BiS Sources (${bucket.sources.length})</button>
            ${activeSet ? `
              <button type="button" class="bar-btn" onclick="glResolveActiveSetIds()" id="btnGlResolveIds" title="Look up live WoW: Forever IDs, ilvls &amp; stats">📘 Resolve IDs</button>
              <button type="button" class="bar-btn purple" onclick="glAskGeminiAuditSet()">✨ Ask Gemini</button>
            ` : ""}
          </div>
        </div>
        <div class="card-body">
          ${bucket.sets.length > 0 || activeSet ? `
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
              <div class="gl-set-tabs">${customTabsHtml || `<span style="font-size:11.5px;color:var(--muted);">No saved custom plans yet — click <strong>📋 Clone to My Plan</strong> on any live source below to customize!</span>`}</div>
              ${activeSet ? `
                <div style="display:flex;flex-wrap:wrap;gap:5px;">
                  ${!isUpstream ? `<button type="button" class="mini-btn" onclick="glOpenEditSetModal()">✏️ Rename</button>` : `<button type="button" class="mini-btn green" onclick="glCloneSourceToCustomSet()">📋 Clone to My Plan</button>`}
                  <button type="button" class="mini-btn" onclick="glDuplicateActiveSet()">Duplicate</button>
                  <button type="button" class="mini-btn gold" onclick="glPushAllMissingToRoute()">🗺️ Missing → Route</button>
                  <button type="button" class="mini-btn accent" onclick="glExportActiveSet('discord')">📤 Discord</button>
                  <button type="button" class="mini-btn" onclick="glExportActiveSet('json')">{} JSON</button>
                  ${!isUpstream ? `<button type="button" class="mini-btn danger" onclick="glDeleteActiveSet()">🗑️</button>` : ""}
                </div>
              ` : ""}
            </div>
          ` : ""}

          <!-- Live Heavy-Hitter Sources Strip -->
          <div class="gl-sources-strip">
            <div class="gl-strip-head-row">
              <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                <span class="gl-strip-label">Live Sources:</span>
                <div class="pill-tabs compact">
                  <button type="button" class="pill-tab ${glSourceRoleFilter === "primary" ? "active holy" : ""}" onclick="glSetSourceRoleFilter('primary')">${escHtml(primaryLbl)}</button>
                  <button type="button" class="pill-tab ${glSourceRoleFilter === "shadow" ? "active shadow" : ""}" onclick="glSetSourceRoleFilter('shadow')">${escHtml(secLbl)}</button>
                  <button type="button" class="pill-tab ${glSourceRoleFilter === "all" ? "active" : ""}" onclick="glSetSourceRoleFilter('all')">All</button>
                </div>
              </div>
              <div style="display:flex;gap:5px;align-items:center;">
                <button type="button" class="mini-btn green" onclick="glPullAllVisibleSources()" ${glIsPullingAll ? "disabled" : ""} title="Fetch Wowhead BiS &amp; Pre-BiS">${glIsPullingAll ? "⏳ Pulling..." : "↻ Pull All"}</button>
                <button type="button" class="mini-btn accent" id="btnGlInspectWh" onclick="glInspectWowheadActive()" title="Capture exact Wowhead DOM &amp; BBCode structure to clipboard so we can map every alternative slot with zero guesswork">🧪 Inspect Wowhead</button>
                <button type="button" class="mini-btn" onclick="glOpenManageSourcesModal()" title="Add custom BiS URL or manage sources">+ Add</button>
              </div>
            </div>
            <div class="gl-sources-row">${sourceChipsHtml}</div>
          </div>

          ${activeSet ? `
            <div class="gl-hero">
              <div class="gl-hero-left">
                <div class="gl-hero-title">
                  <span>${escHtml(activeSet.name)}</span>
                  <span class="tag ${activeSet.specRole === "shadow" ? "shadow" : activeSet.specRole === "utility" ? "accent" : "holy"}">${escHtml((activeSet.specRole || "holy").toUpperCase())}</span>
                  <span class="tag ${isPreRaid ? "accent" : "fire"}">${isPreRaid ? "Pre-Raid (Anti-Downgrade On)" : "Raid / Tier 1"}</span>
                  ${isUpstream && sourceObj && sourceObj.snapshot && sourceObj.snapshot.remoteDate ? `<span class="tag muted">Updated ${escHtml(sourceObj.snapshot.remoteDate)}</span>` : ""}
                </div>
                <p class="gl-hero-desc">${escHtml(activeSet.description || "Ranked slot ladder synced automatically with equipped gear, bags, and bank.")}</p>
                ${missingSrcChips
                  ? `<div class="gl-source-chips"><span style="font-size:11px;color:var(--muted);align-self:center;">Still hunting (#1):</span> ${missingSrcChips}${prog.betterCount > 0 ? `<span class="gl-src-chip better">⬆ ${prog.betterCount} Beat by Better Owned</span>` : ""}</div>`
                  : `<div class="gl-source-chips"><span class="tag green">🎉 Set Complete${prog.betterCount > 0 ? ` (${prog.betterCount} Upgraded w/ Better Owned)` : ""}!</span></div>`}
              </div>
              <div class="gl-hero-progress">
                <div class="gl-prog-row">
                  <span>${isPreRaid ? "Covered / Owned" : "#1 BiS Progress"}</span>
                  <strong>${prog.obtained} / ${prog.total || 17} (${pct}%)</strong>
                </div>
                <div class="gl-prog-track"><div class="gl-prog-fill" style="width:${pct}%;"></div></div>
                <div style="font-size:10.8px;color:var(--muted);text-align:right;">Equipped, bags, bank${isPreRaid ? " &amp; Raid BiS" : ""} checked</div>
              </div>
            </div>

            <div class="gl-filter-bar">
              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                <div class="pill-tabs">
                  <button type="button" class="pill-tab ${glViewMode === "slot" ? "active accent" : ""}" onclick="glSetViewMode('slot')">By Slot</button>
                  <button type="button" class="pill-tab ${glViewMode === "boss" ? "active fire" : ""}" onclick="glSetViewMode('boss')">By Boss</button>
                  <button type="button" class="pill-tab ${glViewMode === "diff" ? "active shadow" : ""}" onclick="glSetViewMode('diff')">Consensus Diff</button>
                </div>
                <div class="pill-tabs">
                  <button type="button" class="pill-tab ${glStatusFilter === "all" ? "active" : ""}" onclick="glSetStatusFilter('all')">All</button>
                  <button type="button" class="pill-tab ${glStatusFilter === "missing" ? "active" : ""}" onclick="glSetStatusFilter('missing')">Missing</button>
                  <button type="button" class="pill-tab ${glStatusFilter === "obtained" ? "active" : ""}" onclick="glSetStatusFilter('obtained')">Obtained</button>
                </div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                <select onchange="glSetCategoryFilter(this.value)" style="padding:5px 8px;border-radius:7px;border:1px solid var(--border);background:#0a0d15;color:var(--text);font-size:12px;">
                  <option value="all" ${glCategoryFilter === "all" ? "selected" : ""}>All Sources</option>
                  ${CATEGORIES.map(c => `<option value="${escHtml(c)}" ${glCategoryFilter === c ? "selected" : ""}>${escHtml(c)}</option>`).join("")}
                </select>
                <button type="button" class="mini-btn ${glExpandAllAlts ? "gold" : ""}" onclick="glToggleAllAlts()" title="Expand or collapse #2–#6 alternatives on every row">${glExpandAllAlts ? "▾ Hide Alts" : "▸ Show All Alts"}</button>
                <input type="text" class="gl-search" value="${escHtml(glSearchText)}" placeholder="🔍 Search item, boss, enchant..." oninput="glSetSearch(this.value)" />
              </div>
            </div>
          ` : ""}
        </div>
        ${contentHtml}
      </div>
    `;

    try {
      if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") window.$WowheadPower.refreshLinks();
    } catch (_) {}
  }

  // ---------------------------------------------------------------------------
  // Interactive Actions
  // ---------------------------------------------------------------------------
  window.renderGearListsTab = renderGearListsTab;
  window.glCloseModals = hideGlModals;
  window.glSetViewMode = m => { glViewMode = ["slot", "boss", "diff"].includes(m) ? m : "slot"; renderGearListsTab(); };
  window.glSetSourceRoleFilter = r => { glSourceRoleFilter = ["primary", "shadow", "all"].includes(r) ? r : "primary"; renderGearListsTab(); };
  window.glSelectSet = setId => { getCharBucket().activeSetId = setId; persist(); renderGearListsTab(); };
  window.glSetStatusFilter = f => { glStatusFilter = f || "all"; renderGearListsTab(); };
  window.glSetCategoryFilter = c => { glCategoryFilter = c || "all"; renderGearListsTab(); };
  window.glSetSearch = val => { glSearchText = val || ""; renderGearListsTab(); };
  window.glToggleSlotAlts = (setId, slotId) => {
    const k = `${setId || ""}:${slotId}`;
    if (glExpandAllAlts) {
      if (glCollapsedSlots.has(k)) glCollapsedSlots.delete(k);
      else glCollapsedSlots.add(k);
    } else {
      if (glExpandedSlots.has(k)) glExpandedSlots.delete(k);
      else glExpandedSlots.add(k);
    }
    renderGearListsTab();
  };
  window.glToggleAllAlts = () => {
    glExpandAllAlts = !glExpandAllAlts;
    glExpandedSlots.clear();
    glCollapsedSlots.clear();
    renderGearListsTab();
  };

  window.glToggleManualObtained = (slotId, checked) => {
    const activeSet = getActiveCustomSet();
    if (!activeSet) return;
    if (!activeSet.slots) activeSet.slots = {};
    const norm = normalizeSlotEntry(activeSet.slots[slotId]);
    norm.manualObtained = !!checked;
    activeSet.slots[slotId] = writeBackLegacyMirror(norm);
    activeSet.updatedAt = Date.now();
    persist();
    renderGearListsTab();
  };

  window.glPromoteCandidate = (slotId, idx) => {
    const activeSet = getActiveCustomSet();
    if (!activeSet || !activeSet.slots || !activeSet.slots[slotId]) return;
    const norm = normalizeSlotEntry(activeSet.slots[slotId]);
    if (idx <= 0 || idx >= norm.candidates.length) return;
    const [picked] = norm.candidates.splice(idx, 1);
    norm.candidates.unshift(picked);
    norm.candidates.forEach((c, i) => { c.rank = i + 1; });
    activeSet.slots[slotId] = writeBackLegacyMirror(norm);
    activeSet.updatedAt = Date.now();
    persist();
    renderGearListsTab();
    notify(`Promoted ${picked.name} to #1 BiS!`);
  };

  function ensureTargetPlanForRole(specRole) {
    const bucket = getCharBucket();
    let target = bucket.sets.find(s => (s.specRole || "holy") === (specRole || "holy")) || bucket.sets[0];
    if (!target) {
      const clsLow = getActiveClassName().toLowerCase();
      const roleLbl = specRole === "shadow" ? "Off-Spec" : "Main Spec";
      const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
      target = {
        id: newId,
        name: `My ${clsLow.includes("priest") ? (specRole === "shadow" ? "Shadow" : "Holy") : roleLbl} Plan`,
        specRole: specRole || "holy",
        description: "Personal BiS plan built from live sources.",
        updatedAt: Date.now(),
        slots: {}
      };
      bucket.sets.push(target);
    }
    return target;
  }

  window.glCopyItemToActivePlan = (slotId, candIdx) => {
    const src = getActiveSourceObj();
    if (!src || !src.snapshot || !src.snapshot.slots || !src.snapshot.slots[slotId]) return;
    const target = ensureTargetPlanForRole(src.specRole);
    const fromNorm = normalizeSlotEntry(src.snapshot.slots[slotId]);
    const picked = fromNorm.candidates[candIdx || 0];
    if (!picked) return;
    const dstNorm = normalizeSlotEntry(target.slots && target.slots[slotId]);
    dstNorm.candidates = [picked, ...dstNorm.candidates.filter(c => normName(c.name) !== normName(picked.name))].slice(0, 6);
    if (!dstNorm.enchant && fromNorm.enchant) dstNorm.enchant = fromNorm.enchant;
    if (!target.slots) target.slots = {};
    target.slots[slotId] = writeBackLegacyMirror(dstNorm);
    target.updatedAt = Date.now();
    persist();
    renderGearListsTab();
    notify(`Copied ${picked.name} → ${target.name} (#1)!`);
  };

  window.glCopyNamedToMyPlan = (slotId, srcViewId) => {
    const bucket = getCharBucket();
    const rawId = String(srcViewId || "").replace(/^srcview:/, "");
    const src = bucket.sources.find(s => s.id === rawId);
    if (!src || !src.snapshot || !src.snapshot.slots || !src.snapshot.slots[slotId]) return;
    const target = ensureTargetPlanForRole(src.specRole);
    const fromNorm = normalizeSlotEntry(src.snapshot.slots[slotId]);
    const picked = fromNorm.candidates[0];
    if (!picked) return;
    const dstNorm = normalizeSlotEntry(target.slots && target.slots[slotId]);
    dstNorm.candidates = [picked, ...dstNorm.candidates.filter(c => normName(c.name) !== normName(picked.name))].slice(0, 6);
    if (!target.slots) target.slots = {};
    target.slots[slotId] = writeBackLegacyMirror(dstNorm);
    target.updatedAt = Date.now();
    persist();
    renderGearListsTab();
    notify(`Set ${picked.name} as #1 in "${target.name}"!`);
  };

  // --- Fetch Single Source + Diff Check ---
  window.glFetchSource = async function (sourceId, opts = {}) {
    if (!window.wowHub || typeof window.wowHub.fetchBisSource !== "function") {
      if (!opts.silent) notify("BiS fetcher unavailable — restart app after applying Patch ZIP.");
      return { ok: false };
    }
    const bucket = getCharBucket();
    const src = bucket.sources.find(s => s.id === sourceId);
    if (!src) return { ok: false };

    glIsFetchingSourceId = sourceId;
    renderGearListsTab();
    if (!opts.silent) notify(`⏳ Fetching ${src.name}...`);

    try {
      const am = (typeof state === "object" && state && state.altMeta) || {};
      const c = (typeof state === "object" && state && state.character) || {};
      const faction = /orc|undead|tauren|troll|horde/i.test(`${am.race || ""} ${c.raceClass || ""}`) ? "Horde" : "Alliance";
      const res = await window.wowHub.fetchBisSource({
        url: src.url,
        provider: src.provider,
        phase: src.phase || "raid",
        specLabel: src.specLabel || "",
        faction
      });

      if (!res || !res.ok) {
        src.lastError = (res && res.error) || "Unknown parse error";
        if (!opts.keepActive && !(src.snapshot && src.snapshot.slots)) {
          bucket.activeSetId = `srcview:${src.id}`;
        }
        persist();
        if (!opts.silent) notify(`Could not fetch ${src.name} — click Open / Paste Rows in the panel.`);
        return { ok: false, error: src.lastError };
      }

      const prevSnap = src.snapshot;
      if (!opts.silent && prevSnap && prevSnap.slots && prevSnap.contentHash && prevSnap.contentHash !== res.contentHash) {
        const diffs = [];
        SLOTS.forEach(sl => {
          const oldTop = normalizeSlotEntry(prevSnap.slots[sl.id]).candidates[0];
          const newTop = normalizeSlotEntry(res.slots[sl.id]).candidates[0];
          const oName = oldTop ? oldTop.name : "(empty)";
          const nName = newTop ? newTop.name : "(empty)";
          if (normName(oName) !== normName(nName)) diffs.push({ slotLabel: sl.label, oldName: oName, newName: nName });
        });
        if (diffs.length > 0) {
          glLastDiffState = { sourceId, snapshot: res, diffs };
          renderDiffModal(src, diffs, res);
          showGlModal("glDiffModal");
          return { ok: true, diffed: true };
        }
      }

      src.snapshot = res;
      src.lastFetchedAt = Date.now();
      src.hasUpstreamUpdate = false;
      src.lastError = "";
      if (!opts.keepActive) bucket.activeSetId = `srcview:${src.id}`;
      persist();
      renderGearListsTab();
      if (!opts.silent) notify(`✅ Synced ${src.name}: ${res.slotCount} slots (${res.idHits} IDs linked)!`);
      return { ok: true, slotCount: res.slotCount };
    } catch (e) {
      if (!opts.silent) notify(`Fetch error: ${e.message || e}`);
      return { ok: false, error: e.message };
    } finally {
      glIsFetchingSourceId = "";
      renderGearListsTab();
    }
  };

  window.glPullAllVisibleSources = async function () {
    if (glIsPullingAll) return;
    const bucket = getCharBucket();
    const targets = (bucket.sources || []).filter(s => {
      if (glSourceRoleFilter === "all") return true;
      if (glSourceRoleFilter === "shadow") return s.specRole === "shadow";
      return s.specRole === "holy" || s.specRole === "utility";
    });
    if (!targets.length) return;
    glIsPullingAll = true;
    renderGearListsTab();
    let okCnt = 0, failNames = [];
    try {
      for (const src of targets) {
        const r = await window.glFetchSource(src.id, { silent: true, keepActive: okCnt > 0 });
        if (r && r.ok) okCnt++;
        else failNames.push(src.shortName || src.name);
      }
      if (!bucket.activeSetId) {
        const firstLoaded = bucket.sources.find(s => s.snapshot && s.snapshot.slots);
        if (firstLoaded) bucket.activeSetId = `srcview:${firstLoaded.id}`;
      }
      persist();
      notify(`✅ Pulled ${okCnt}/${targets.length} live BiS source(s)${failNames.length ? ` (failed: ${failNames.join(", ")})` : "!"}`);
    } finally {
      glIsPullingAll = false;
      glIsFetchingSourceId = "";
      renderGearListsTab();
    }
  };

  window.glInspectWowheadActive = async function () {
    if (!window.wowHub || typeof window.wowHub.inspectWowheadPage !== "function") {
      notify("Inspector IPC unavailable — restart app after applying Patch ZIP.");
      return;
    }
    const bucket = getCharBucket();
    const activeSrc = getActiveSourceObj();
    const whSrc = (activeSrc && activeSrc.provider === "wowhead" ? activeSrc : null)
      || (bucket.sources || []).find(s => s && s.provider === "wowhead" && (glSourceRoleFilter === "shadow" ? s.specRole === "shadow" : s.specRole !== "shadow"))
      || (bucket.sources || []).find(s => s && s.provider === "wowhead");
    if (!whSrc || !whSrc.url) {
      notify("No Wowhead source configured yet.");
      return;
    }
    const btn = document.getElementById("btnGlInspectWh");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Inspecting..."; }
    notify(`🧪 Inspecting ${whSrc.name}...`);
    try {
      const res = await window.wowHub.inspectWowheadPage(whSrc.url);
      if (!res || !res.ok || !res.report) {
        notify(`Inspect failed: ${(res && res.error) || "Unknown error"}`);
        return;
      }
      const dump = JSON.stringify(res.report, null, 2);
      if (window.wowHub && typeof window.wowHub.copyText === "function") {
        await window.wowHub.copyText(dump);
      }
      const r = res.report;
      notify(`📋 Copied Wowhead DOM dump! (${r.totalItemLinks} item links, ${(r.tables || []).length} tables, ${(r.probeHits || []).length} probe hits${r.bbcodeHit ? ", BBCode FOUND" : ""}) — paste in chat!`);
    } catch (err) {
      notify(`Inspect error: ${err.message || err}`);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🧪 Inspect Wowhead"; }
    }
  };

  function renderDiffModal(src, diffs, newSnap) {
    ensureDomMounted();
    document.getElementById("glDiffModalTitle").textContent = `🔔 ${src.name} Updated (${diffs.length} #1 Change${diffs.length === 1 ? "" : "s"})`;
    document.getElementById("glDiffModalBody").innerHTML = `
      <div class="addon-modal-banner">Previous: <code>${escHtml((src.snapshot && src.snapshot.remoteDate) || "Earlier")}</code> → New: <strong>${escHtml(newSnap.remoteDate || new Date().toLocaleDateString())}</strong></div>
      <table class="gl-table">
        <thead><tr><th>Slot</th><th>Previous #1</th><th>New #1</th></tr></thead>
        <tbody>${diffs.map(d => `<tr><td style="font-weight:700;color:#fff;">${escHtml(d.slotLabel)}</td><td style="color:#fca5a5;">${escHtml(d.oldName)}</td><td style="color:#6ee7b7;font-weight:700;">${escHtml(d.newName)}</td></tr>`).join("")}</tbody>
      </table>
    `;
  }

  window.glApplyPendingDiff = () => {
    if (!glLastDiffState) return;
    const bucket = getCharBucket();
    const src = bucket.sources.find(s => s.id === glLastDiffState.sourceId);
    if (src) { src.snapshot = glLastDiffState.snapshot; src.lastFetchedAt = Date.now(); src.hasUpstreamUpdate = false; bucket.activeSetId = `srcview:${src.id}`; persist(); }
    glLastDiffState = null; hideGlModals(); renderGearListsTab(); notify("✅ Applied updated BiS snapshot!");
  };

  // --- Manage Sources Modal ---
  window.glOpenManageSourcesModal = () => { ensureDomMounted(); renderManageSourcesList(); showGlModal("glSourceModal"); };

  function renderManageSourcesList() {
    const mount = document.getElementById("glSourcesManageList");
    if (!mount) return;
    const bucket = getCharBucket();
    mount.innerHTML = (bucket.sources || []).map(s => {
      const hasSnap = !!(s.snapshot && s.snapshot.slots);
      const fetchedStr = s.lastFetchedAt ? new Date(s.lastFetchedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Not fetched yet";
      return `
        <div class="gl-src-manage-row">
          <div style="min-width:0;flex:1;">
            <strong style="color:#fff;">${escHtml(s.name)}</strong>
            <span class="tag ${s.specRole === "shadow" ? "shadow" : s.specRole === "utility" ? "accent" : "holy"}" style="margin-left:5px;">${escHtml((s.specRole || "holy").toUpperCase())}</span>
            <span class="tag muted" style="margin-left:3px;">${s.phase === "preraid" ? "Pre-Raid" : "Raid / T1"}</span>
            <div style="font-size:11px;color:var(--muted);word-break:break-all;">${escHtml(s.url)}</div>
            <div style="font-size:10.5px;color:${hasSnap ? "var(--green)" : "var(--muted)"};">${hasSnap ? `✓ ${s.snapshot.slotCount} slots cached · ${fetchedStr}` : "Not pulled yet"}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button type="button" class="mini-btn accent" onclick="glCloseModals(); glFetchSource('${escHtml(s.id)}')">↻ Pull</button>
            <button type="button" class="mini-btn" onclick="openSite('${escHtml(s.url)}')">↗</button>
            <button type="button" class="mini-btn danger" onclick="glDeleteSource('${escHtml(s.id)}')">✕</button>
          </div>
        </div>
      `;
    }).join("");
  }

  window.glAddCustomSourceForm = ev => {
    ev.preventDefault();
    const name = document.getElementById("glSrcNameInput").value.trim();
    const url = document.getElementById("glSrcUrlInput").value.trim();
    const specRole = document.getElementById("glSrcRoleInput").value || "holy";
    const phase = document.getElementById("glSrcPhaseInput").value || "raid";
    if (!name || !url) return;
    const provider = url.includes("docs.google.com/spreadsheets") ? "gsheet" : url.includes("wowforeverbislist.com") ? "wowforeverbislist" : url.includes("classicwowforever.com") ? "classicwowforever" : url.includes("wowhead.com") ? "wowhead" : url.includes("icy-veins.com") ? "icyveins" : url.includes("wowtbc.gg") ? "wowtbc" : url.includes("mythicsim.com") ? "mythicsim" : url.includes("zockify.com") ? "zockify" : url.includes("sixtysim.com") ? "sixtysim" : url.includes("mobalytics.gg") ? "mobalytics" : "generic";
    getCharBucket().sources.push({ id: "src_cust_" + Date.now(), name, shortName: name.slice(0, 18), provider, specRole, phase, url, specLabel: "", notes: "Custom BiS source" });
    document.getElementById("glSrcNameInput").value = "";
    document.getElementById("glSrcUrlInput").value = "";
    persist(); renderManageSourcesList(); renderGearListsTab(); notify(`Added "${name}" to BiS Sources!`);
  };

  window.glDeleteSource = id => {
    const bucket = getCharBucket();
    bucket.sources = bucket.sources.filter(s => s.id !== id);
    if (bucket.activeSetId === `srcview:${id}`) bucket.activeSetId = bucket.sets[0] ? bucket.sets[0].id : null;
    persist(); renderManageSourcesList(); renderGearListsTab();
  };

  window.glResetSourcesToDefaults = () => {
    const bucket = getCharBucket();
    bucket.sources = getDefaultSourcesForClass(getActiveClassName());
    bucket.sourcesVersion = SOURCES_SCHEMA_VERSION;
    persist(); renderManageSourcesList(); renderGearListsTab(); notify("Restored default heavy-hitter BiS sources!");
  };

  window.glCloneSourceToCustomSet = () => {
    const bucket = getCharBucket();
    const src = getActiveSourceObj();
    if (!src || !src.snapshot || !src.snapshot.slots) return;
    const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    bucket.sets.push({ id: newId, name: `${src.name} (My Plan)`, specRole: src.specRole || "holy", description: `Cloned from ${src.url} on ${new Date().toLocaleDateString()}`, updatedAt: Date.now(), slots: JSON.parse(JSON.stringify(src.snapshot.slots)) });
    bucket.activeSetId = newId;
    persist(); renderGearListsTab(); notify(`Cloned "${src.name}" to your editable sets!`);
  };

  // --- Ladder Editor Modal ---
  function renderLadderEditorRows() {
    const mount = document.getElementById("glLadderEditorMount");
    if (!mount) return;
    if (!glEditingCandidates.length) glEditingCandidates = [{ name: "", id: "", source: "", category: "Raid", delta: "" }];
    mount.innerHTML = glEditingCandidates.map((c, idx) => `
      <div class="gl-ladder-row">
        <span class="gl-rank-badge ${idx === 0 ? "bis" : (idx === 1 ? "alt" : "budget")}">${idx === 0 ? "#1 BiS" : `#${idx + 1}`}</span>
        <input type="text" placeholder="Item Name" value="${escHtml(c.name || "")}" oninput="glUpdateLadderField(${idx}, 'name', this.value)" style="flex:1.4;min-width:130px;" />
        <input type="text" placeholder="ID/URL" value="${escHtml(c.id || "")}" oninput="glUpdateLadderField(${idx}, 'id', this.value)" style="width:82px;" />
        <input type="text" placeholder="Source / Boss" value="${escHtml(c.source || "")}" oninput="glUpdateLadderField(${idx}, 'source', this.value)" style="flex:1.1;min-width:120px;" />
        <select onchange="glUpdateLadderField(${idx}, 'category', this.value)" style="width:105px;">
          ${CATEGORIES.map(cat => `<option value="${escHtml(cat)}" ${c.category === cat ? "selected" : ""}>${escHtml(cat)}</option>`).join("")}
        </select>
        <input type="text" placeholder="+% / Δ" value="${escHtml(c.delta || "")}" oninput="glUpdateLadderField(${idx}, 'delta', this.value)" style="width:66px;" />
        <button type="button" class="mini-btn" onclick="glMoveLadderRow(${idx}, -1)" ${idx === 0 ? "disabled" : ""}>↑</button>
        <button type="button" class="mini-btn danger" onclick="glRemoveLadderRow(${idx})">✕</button>
      </div>
    `).join("");
  }

  window.glUpdateLadderField = (idx, field, val) => { if (glEditingCandidates[idx]) glEditingCandidates[idx][field] = val; };
  window.glAddLadderRow = () => { glEditingCandidates.push({ name: "", id: "", source: "", category: "Raid", delta: "" }); renderLadderEditorRows(); };
  window.glRemoveLadderRow = idx => { glEditingCandidates.splice(idx, 1); renderLadderEditorRows(); };
  window.glMoveLadderRow = (idx, dir) => { const t = idx + dir; if (t < 0 || t >= glEditingCandidates.length) return; [glEditingCandidates[idx], glEditingCandidates[t]] = [glEditingCandidates[t], glEditingCandidates[idx]]; renderLadderEditorRows(); };

  window.glOpenSlotModal = slotId => {
    ensureDomMounted();
    const activeSet = getActiveCustomSet();
    if (!activeSet) return;
    glEditingSlotId = slotId;
    const slotMeta = SLOTS.find(s => s.id === slotId) || { label: slotId };
    const norm = normalizeSlotEntry(activeSet.slots && activeSet.slots[slotId]);
    glEditingCandidates = norm.candidates.map(c => ({ ...c, id: c.id ? String(c.id) : "" }));
    if (!glEditingCandidates.length) glEditingCandidates = [{ name: "", id: "", source: "", category: "Raid", delta: "" }];
    document.getElementById("glSlotModalTitle").textContent = `Edit ${slotMeta.label} Ladder — ${activeSet.name}`;
    document.getElementById("glSlotEnchantInput").value = norm.enchant || "";
    document.getElementById("glSlotNotesInput").value = norm.notes || "";
    document.getElementById("glSlotManualObtained").checked = !!norm.manualObtained;
    renderLadderEditorRows(); showGlModal("glSlotModal");
  };

  function pickResolvedRecord(res, id) {
    if (!res) return null;
    const map = res.results || res.items || res;
    return (map && typeof map === "object") ? (map[`${id}:`] || map[String(id)] || null) : null;
  }

  window.glSaveSlotForm = async ev => {
    ev.preventDefault();
    const activeSet = getActiveCustomSet();
    if (!activeSet || !glEditingSlotId) return;
    if (!activeSet.slots) activeSet.slots = {};
    const cleanCands = glEditingCandidates.filter(c => String(c.name || "").trim() || String(c.id || "").trim()).map((c, idx) => ({
      rank: idx + 1, id: extractWowheadId(c.id), name: String(c.name || "").trim(), source: String(c.source || "").trim(),
      category: c.category || guessCategoryFromSource(c.source, c.name), delta: String(c.delta || "").trim(), ilvl: c.ilvl || null, quality: c.quality != null ? c.quality : null, stats: formatStatsText(c.stats), notes: ""
    }));
    activeSet.slots[glEditingSlotId] = writeBackLegacyMirror({ candidates: cleanCands, enchant: document.getElementById("glSlotEnchantInput").value.trim(), notes: document.getElementById("glSlotNotesInput").value.trim(), manualObtained: document.getElementById("glSlotManualObtained").checked });
    activeSet.updatedAt = Date.now();
    hideGlModals(); persist(); renderGearListsTab();
    const resolveList = cleanCands.filter(c => c.id).map(c => ({ id: c.id }));
    if (resolveList.length && window.wowHub && typeof window.wowHub.resolveItems === "function") {
      try {
        const res = await window.wowHub.resolveItems(resolveList);
        const curSlot = normalizeSlotEntry(activeSet.slots[glEditingSlotId]);
        curSlot.candidates.forEach(c => {
          const info = c.id ? pickResolvedRecord(res, c.id) : null;
          if (!info) return;
          if (!c.name && info.name) c.name = info.name;
          if (info.ilvl) c.ilvl = info.ilvl;
          if (info.quality != null) c.quality = info.quality;
          const st = formatStatsText(info.stats); if (st) c.stats = st;
        });
        activeSet.slots[glEditingSlotId] = writeBackLegacyMirror(curSlot);
        persist(); renderGearListsTab();
      } catch (_) {}
    }
    notify("Saved slot ladder!");
  };

  window.glClearEditingSlot = () => {
    const activeSet = getActiveCustomSet();
    if (!activeSet || !glEditingSlotId) return;
    if (activeSet.slots) delete activeSet.slots[glEditingSlotId];
    activeSet.updatedAt = Date.now();
    hideGlModals(); persist(); renderGearListsTab(); notify("Cleared slot ladder.");
  };

  // --- Set CRUD ---
  window.glOpenNewSetModal = () => {
    ensureDomMounted(); glSetModalMode = "create";
    document.getElementById("glSetModalTitle").textContent = "➕ New Custom BiS Set";
    document.getElementById("glSetSubmitBtn").textContent = "Create Set";
    document.getElementById("glSetTemplateWrap").style.display = "block";
    document.getElementById("glSetNameInput").value = "";
    document.getElementById("glSetRoleInput").value = "holy";
    document.getElementById("glSetTemplateInput").value = "blank";
    document.getElementById("glSetDescInput").value = "";
    showGlModal("glSetModal");
  };

  window.glOpenEditSetModal = () => {
    ensureDomMounted(); const activeSet = getActiveCustomSet(); if (!activeSet) return;
    glSetModalMode = "edit";
    document.getElementById("glSetModalTitle").textContent = "✏️ Edit Set Details";
    document.getElementById("glSetSubmitBtn").textContent = "Save Changes";
    document.getElementById("glSetTemplateWrap").style.display = "none";
    document.getElementById("glSetNameInput").value = activeSet.name || "";
    document.getElementById("glSetRoleInput").value = activeSet.specRole || "holy";
    document.getElementById("glSetDescInput").value = activeSet.description || "";
    showGlModal("glSetModal");
  };

  window.glSaveSetForm = ev => {
    ev.preventDefault(); const bucket = getCharBucket();
    const name = document.getElementById("glSetNameInput").value.trim(); if (!name) return;
    const specRole = document.getElementById("glSetRoleInput").value || "holy";
    const description = document.getElementById("glSetDescInput").value.trim();
    if (glSetModalMode === "edit") {
      const activeSet = getActiveCustomSet();
      if (activeSet) { activeSet.name = name; activeSet.specRole = specRole; activeSet.description = description; activeSet.updatedAt = Date.now(); }
      notify(`Updated "${name}"`);
    } else {
      const tpl = document.getElementById("glSetTemplateInput").value || "blank";
      const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
      bucket.sets.push({ id: newId, name, specRole, description, updatedAt: Date.now(), slots: buildTemplateSlots(tpl) });
      bucket.activeSetId = newId;
      notify(`Created "${name}"!`);
    }
    hideGlModals(); persist(); renderGearListsTab();
  };

  window.glDuplicateActiveSet = () => {
    const bucket = getCharBucket(); const { setObj } = getActiveViewSet(); if (!setObj) return;
    const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    bucket.sets.push({ id: newId, name: `${setObj.name} (Copy)`, specRole: setObj.specRole || "holy", description: setObj.description || "", updatedAt: Date.now(), slots: JSON.parse(JSON.stringify(setObj.slots || {})) });
    bucket.activeSetId = newId; persist(); renderGearListsTab(); notify(`Duplicated "${setObj.name}"!`);
  };

  window.glDeleteActiveSet = () => {
    const bucket = getCharBucket(); const activeSet = getActiveCustomSet(); if (!activeSet) return;
    bucket.sets = bucket.sets.filter(s => s.id !== activeSet.id);
    const firstLoaded = bucket.sources.find(s => s.snapshot && s.snapshot.slots);
    bucket.activeSetId = bucket.sets[0] ? bucket.sets[0].id : (firstLoaded ? `srcview:${firstLoaded.id}` : null);
    persist(); renderGearListsTab(); notify(`Deleted "${activeSet.name}".`);
  };

  // --- Import Modal ---
  window.glOpenImportModal = (prefillName = "") => {
    ensureDomMounted(); glLastParsedImport = null;
    document.getElementById("glImportModeSelect").value = "new";
    document.getElementById("glImportNewNameWrap").style.display = "block";
    document.getElementById("glImportNewNameInput").value = typeof prefillName === "string" ? prefillName : "";
    document.getElementById("glImportRawInput").value = "";
    const box = document.getElementById("glImportPreviewBox");
    box.className = "gl-import-preview"; box.textContent = "Paste spreadsheet rows (Slot, Item, Source, Enchant) or a wowhub-gearlist JSON block below...";
    showGlModal("glImportModal");
  };

  window.glToggleImportNewName = () => {
    document.getElementById("glImportNewNameWrap").style.display = document.getElementById("glImportModeSelect").value === "new" ? "block" : "none";
  };

  window.glPreviewImportText = () => {
    const raw = document.getElementById("glImportRawInput").value;
    const box = document.getElementById("glImportPreviewBox");
    const parsed = parseGearListImport(raw); glLastParsedImport = parsed;
    if (!parsed) { box.className = "gl-import-preview warn"; box.textContent = raw.trim() ? "Could not recognize any slot rows yet." : "Paste spreadsheet rows or JSON below..."; return; }
    const keys = Object.keys(parsed.slots);
    const nameInput = document.getElementById("glImportNewNameInput");
    if (parsed.name && nameInput && !nameInput.value.trim()) nameInput.value = parsed.name;
    box.className = "gl-import-preview ok";
    box.innerHTML = `<strong>✓ Parsed ${keys.length} slot(s)</strong> (${escHtml(parsed.format)}): ${escHtml(keys.slice(0, 6).map(k => `${k}: ${(normalizeSlotEntry(parsed.slots[k]).candidates[0] || {}).name || ""}`).join(" · "))}`;
  };

  window.glCaptureFromGemini = async () => {
    if (!window.wowHub || typeof window.wowHub.captureGeminiResponse !== "function") { notify("Gemini capture unavailable."); return; }
    try {
      const res = await window.wowHub.captureGeminiResponse();
      if (!res || res.ok === false) { notify((res && res.error) || "No Gemini reply found."); return; }
      const gearBlock = [...(res.routeCodeBlocks || []), ...(res.codeBlocks || [])].find(b => b && b.includes('"slots"') && b.includes("{") && b.includes("}"));
      document.getElementById("glImportRawInput").value = gearBlock || res.rawText || "";
      glPreviewImportText(); notify(gearBlock ? "✅ Captured wowhub-gearlist JSON!" : "Captured Gemini text!");
    } catch (_) { notify("Could not read Gemini drawer."); }
  };

  window.glConfirmImport = () => {
    glPreviewImportText();
    if (!glLastParsedImport || !Object.keys(glLastParsedImport.slots).length) { notify("Nothing valid to import."); return; }
    const bucket = getCharBucket(); const mode = document.getElementById("glImportModeSelect").value;
    if (mode === "new" || !getActiveCustomSet()) {
      const customName = document.getElementById("glImportNewNameInput").value.trim() || glLastParsedImport.name || `Imported Set (${new Date().toLocaleDateString()})`;
      const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
      bucket.sets.push({ id: newId, name: customName, specRole: glLastParsedImport.specRole || "holy", description: glLastParsedImport.description || "Imported BiS list.", updatedAt: Date.now(), slots: glLastParsedImport.slots });
      bucket.activeSetId = newId;
      notify(`Imported "${customName}"!`);
    } else {
      const activeSet = getActiveCustomSet(); if (!activeSet.slots) activeSet.slots = {};
      Object.entries(glLastParsedImport.slots).forEach(([sk, val]) => {
        if (mode === "fill_empty" && normalizeSlotEntry(activeSet.slots[sk]).candidates.length > 0) return;
        activeSet.slots[sk] = writeBackLegacyMirror(val);
      });
      activeSet.updatedAt = Date.now();
      notify(`Updated "${activeSet.name}"!`);
    }
    hideGlModals(); persist(); renderGearListsTab();
  };

  // --- Resolve Forever IDs & Push Non-Downgrade Missing Targets ---
  window.glResolveActiveSetIds = async function (forceRefresh = false, silent = false) {
    const { setObj: activeSet } = getActiveViewSet();
    if (!activeSet || !activeSet.slots) return;
    const btn = document.getElementById("btnGlResolveIds");
    if (btn && !silent) { btn.disabled = true; btn.textContent = "⏳ Resolving..."; }
    try {
      const slotsToEnrich = [], idsToResolve = [];
      SLOTS.forEach(s => {
        normalizeSlotEntry(activeSet.slots[s.id]).candidates.slice(0, 3).forEach((cand, idx) => {
          if (!cand || !cand.name || /^\(2h staff/i.test(cand.name)) return;
          if (cand.id) idsToResolve.push({ slotId: s.id, candIdx: idx, id: Number(cand.id) });
          else slotsToEnrich.push({ slotId: s.id, candIdx: idx, item: cand.name, slot: s.label });
        });
      });
      if (slotsToEnrich.length && window.wowHub && typeof window.wowHub.enrichRouteItems === "function") {
        const res = await window.wowHub.enrichRouteItems(slotsToEnrich.map(x => ({ item: x.item, slot: x.slot })));
        const list = (res && (res.items || res)) || [];
        if (Array.isArray(list)) {
          list.forEach((enr, i) => {
            const tgt = slotsToEnrich[i]; const foundId = Number((enr && (enr.itemId || enr.id)) || 0);
            if (!tgt || !foundId) return;
            const entry = normalizeSlotEntry(activeSet.slots[tgt.slotId]);
            if (entry.candidates[tgt.candIdx]) {
              entry.candidates[tgt.candIdx].id = foundId;
              activeSet.slots[tgt.slotId] = writeBackLegacyMirror(entry);
              idsToResolve.push({ slotId: tgt.slotId, candIdx: tgt.candIdx, id: foundId });
            }
          });
        }
      }
      let updatedCount = 0;
      if (idsToResolve.length && window.wowHub && typeof window.wowHub.resolveItems === "function") {
        const resolved = await window.wowHub.resolveItems(idsToResolve.map(x => ({ id: x.id })), !!forceRefresh);
        idsToResolve.forEach(({ slotId, candIdx, id }) => {
          const info = pickResolvedRecord(resolved, id); if (!info) return;
          const entry = normalizeSlotEntry(activeSet.slots[slotId]);
          if (entry.candidates[candIdx]) {
            if (info.ilvl) entry.candidates[candIdx].ilvl = info.ilvl;
            if (info.quality != null) entry.candidates[candIdx].quality = info.quality;
            const st = formatStatsText(info.stats); if (st) entry.candidates[candIdx].stats = st;
            activeSet.slots[slotId] = writeBackLegacyMirror(entry);
            updatedCount++;
          }
        });
      }
      activeSet.updatedAt = Date.now(); persist(); renderGearListsTab();
      if (!silent) notify(`📘 Resolved live Forever IDs & stats (${updatedCount} items)!`);
    } catch (_) {
      if (!silent) notify("Could not resolve all items.");
    } finally {
      if (btn && !silent) { btn.disabled = false; btn.textContent = "📘 Resolve IDs"; }
    }
  };

  window.glRefreshTooltipsFromCache = async forceRefresh => { await window.glResolveActiveSetIds(!!forceRefresh, true); };

  function pushEntryIntoUpgradeRoute(slotMeta, entry, specRole) {
    if (typeof state !== "object" || !state) return false;
    if (!state.upgradeRoutes) state.upgradeRoutes = {};
    const routeKey = specRole === "shadow" ? "shadow" : "holy";
    if (!state.upgradeRoutes[routeKey]) state.upgradeRoutes[routeKey] = { updatedAt: Date.now(), steps: [], rawNotes: "", history: [] };
    const items = state.upgradeRoutes[routeKey].steps || [];
    state.upgradeRoutes[routeKey].steps = items;
    const primary = normalizeSlotEntry(entry).candidates[0];
    if (!primary || !primary.name) return false;
    const normTarget = normName(primary.name);
    if (items.some(it => (primary.id && it.itemId && Number(it.itemId) === Number(primary.id)) || (normTarget && normName(it.item) === normTarget))) return false;
    items.push({ id: "glpush_" + Date.now() + "_" + Math.floor(Math.random() * 10000), item: primary.name, itemId: primary.id || null, slot: slotMeta.label, source: primary.source || "BiS Target", category: primary.category === "PvP / Other" ? "Dungeon" : (primary.category || "Raid"), gain: primary.delta || "BiS Target", priority: items.length + 1, notes: normalizeSlotEntry(entry).notes || "", done: false });
    return true;
  }

  window.glPushSlotToRoute = slotId => {
    const { setObj: activeSet, isPreRaid } = getActiveViewSet();
    if (!activeSet || !activeSet.slots || !activeSet.slots[slotId]) return;
    const owned = buildOwnedIndex();
    const ctx = { isPreRaid, raidBisBySlot: isPreRaid ? buildRaidBisIndexForRole(activeSet.specRole || "holy") : {} };
    const st = evaluateSlotStatus(slotId, activeSet.slots[slotId], owned, ctx);
    if (st.betterOwned) { notify(`Skipped downgrade — you already own ${st.betterOwned.itemName}!`); return; }
    const slotMeta = SLOTS.find(s => s.id === slotId) || { label: slotId };
    if (pushEntryIntoUpgradeRoute(slotMeta, activeSet.slots[slotId], activeSet.specRole)) {
      persist(); if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
      notify(`🗺️ Added ${slotMeta.label} #1 BiS to Pre-BiS & Route!`);
    } else notify("Already on your route.");
  };

  window.glPushAllMissingToRoute = () => {
    const { setObj: activeSet, isPreRaid } = getActiveViewSet();
    if (!activeSet || !activeSet.slots) return;
    const owned = buildOwnedIndex();
    const ctx = { isPreRaid, raidBisBySlot: isPreRaid ? buildRaidBisIndexForRole(activeSet.specRole || "holy") : {} };
    let count = 0, skippedBetter = 0;
    SLOTS.forEach(s => {
      const st = evaluateSlotStatus(s.id, activeSet.slots[s.id], owned, ctx);
      if (st.betterOwned) { skippedBetter++; return; }
      if (!st.obtained && st.entry.candidates.length && !/^\(2h staff/i.test(st.entry.candidates[0].name)) {
        if (pushEntryIntoUpgradeRoute(s, activeSet.slots[s.id], activeSet.specRole)) count++;
      }
    });
    if (count > 0) {
      persist(); if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
      notify(`🗺️ Pushed ${count} missing target(s) to route${skippedBetter > 0 ? ` (skipped ${skippedBetter} downgrade(s))` : ""}!`);
    } else {
      notify(skippedBetter > 0 ? `Skipped ${skippedBetter} Pre-Raid downgrade(s) — nothing missing to push!` : "All missing #1 targets are already in your route!");
    }
  };

  window.glExportActiveSet = fmt => {
    const { setObj: activeSet, isPreRaid } = getActiveViewSet(); if (!activeSet) return;
    const owned = buildOwnedIndex();
    const ctx = { isPreRaid, raidBisBySlot: isPreRaid ? buildRaidBisIndexForRole(activeSet.specRole || "holy") : {} };
    let out = "";
    if (fmt === "json") {
      out = "```wowhub-gearlist\n" + JSON.stringify({ name: activeSet.name, specRole: activeSet.specRole || "holy", description: activeSet.description || "", slots: activeSet.slots || {} }, null, 2) + "\n```";
    } else {
      const prog = computeSetProgress(activeSet, owned, isPreRaid);
      const lines = [`**${activeSet.name}** (${prog.obtained}/${prog.total || 17} covered)`];
      SLOTS.forEach(s => {
        const st = evaluateSlotStatus(s.id, activeSet.slots && activeSet.slots[s.id], owned, ctx);
        const top = st.entry.candidates[0]; if (!top) return;
        const mark = st.betterOwned ? "⬆️" : (st.obtained ? "✅" : "⬜");
        const suffix = st.betterOwned ? ` *(Keeping ${st.betterOwned.itemName})*` : (top.source ? ` — *${top.source}*` : "");
        lines.push(`${mark} **${s.label}:** ${top.name}${suffix}${st.entry.enchant ? ` [${st.entry.enchant}]` : ""}`);
      });
      out = lines.join("\n");
    }
    if (window.wowHub && typeof window.wowHub.copyText === "function") { window.wowHub.copyText(out); notify(fmt === "json" ? "Copied wowhub-gearlist JSON!" : "Copied Discord BiS checklist!"); }
  };

  window.glAskGeminiAuditSet = () => {
    const { setObj: activeSet, isPreRaid } = getActiveViewSet(); if (!activeSet) return;
    const owned = buildOwnedIndex();
    const ctx = { isPreRaid, raidBisBySlot: isPreRaid ? buildRaidBisIndexForRole(activeSet.specRole || "holy") : {} };
    const ch = (typeof state === "object" && state && state.character) || {};
    const lines = [`@wow-forever-hub Review "${activeSet.name}" (${activeSet.specRole || "holy"}) for ${ch.name || "my character"} (${ch.raceClass || "Level 60"}, ${ch.profs || ""}, ${ch.reals || 0} Reals, ${ch.gold || 0}g).`, ``, `Slot-by-Slot Comparison:`];
    SLOTS.forEach(s => {
      const st = evaluateSlotStatus(s.id, activeSet.slots && activeSet.slots[s.id], owned, ctx);
      const top = st.entry.candidates[0];
      const cur = st.equippedItem && st.equippedItem.name ? st.equippedItem.name : "Empty";
      const extra = st.betterOwned ? ` [Keeping better owned: ${st.betterOwned.itemName}]` : "";
      lines.push(!top ? `- ${s.label}: [Unassigned] (Equipped: ${cur})` : `- ${s.label}: [${st.label}] #1: ${top.name}${extra} (Equipped: ${cur})`);
    });
    lines.push(``, `1) Flag weak/outdated picks. 2) Top 3 upgrades to chase first. 3) Include \`\`\`wowhub-gearlist JSON if suggesting edits.`);
    if (window.wowHub && typeof window.wowHub.sendPromptToGemini === "function") {
      if (typeof toggleGemini === "function") toggleGemini(true);
      window.wowHub.sendPromptToGemini(lines.join("\n"), (state && state.pinnedGeminiUrl) || "");
      notify("✨ Sent BiS audit to Gemini drawer!");
    }
  };

  window.glGetProgressSummary = () => {
    const { setObj, isPreRaid } = getActiveViewSet();
    if (!setObj) return { obtained: 0, total: 0 };
    const p = computeSetProgress(setObj, buildOwnedIndex(), isPreRaid);
    return { obtained: p.obtained, total: p.total };
  };

  window.glApplyTrackedBisCheckResults = results => {
    if (!Array.isArray(results) || !results.length) return;
    const bucket = getCharBucket(); let dirty = false;
    results.forEach(r => {
      const src = (bucket.sources || []).find(s => s.id === r.id); if (!src) return;
      if (r.hasUpdate && !src.hasUpstreamUpdate) { src.hasUpstreamUpdate = true; dirty = true; }
      if (r.latestStamp && src.remoteCheckStamp !== r.latestStamp) { src.remoteCheckStamp = r.latestStamp; dirty = true; }
    });
    if (dirty) { persist(); renderGearListsTab(); }
  };

  function installCharacterHooks() {
    if (typeof window.switchCharacter === "function" && !window.switchCharacter._gearListsHooked) {
      const orig = window.switchCharacter;
      const wrapped = function () { const out = orig.apply(this, arguments); setTimeout(() => renderGearListsTab(), 40); return out; };
      wrapped._gearListsHooked = true; window.switchCharacter = wrapped;
    }
    if (typeof window.renderCharacter === "function" && !window.renderCharacter._gearListsHooked) {
      const orig = window.renderCharacter;
      const wrapped = function () { const out = orig.apply(this, arguments); renderGearListsTab(); return out; };
      wrapped._gearListsHooked = true; window.renderCharacter = wrapped;
    }
  }

  function boot() {
    installCharacterHooks();
    renderGearListsTab();
    setTimeout(() => { installCharacterHooks(); renderGearListsTab(); }, 550);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
