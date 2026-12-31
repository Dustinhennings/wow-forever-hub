// ==============================================================================
// Auto-Sim Runner & Local Stat-Weight Scorer (v1.24.0)
// • Preloaded WoW: Forever 1.60.1 profiles: DoubleZug Holy Priest + MythicSim /
//   WoWHandbook profiles for Shadow, Arms, Fury, Protection, Combat & Assassination
// • Fully editable per-character profiles + Pawn string Import / Export
// • Instant local EP scorer over item-cache.json (equipped, bags, bank & lookup)
// • Cap-aware Hit / Expertise rating meters + DoubleZug Trinket HPS reference
// • Offscreen automated MythicSim Runner (Quick Sim / Best Gear / Droptimizer)
// • v1.24.0: Fixed WoW: Forever "+Healing by up to X and damage by up to Y"
//   stat parser & Forever enchant shorthands ("Healing Spells +11", "Haste +1%",
//   "All Stats +4", "Spell Power +6"), plus unified MythicSim export with bags!
// ==============================================================================
(function () {
  const RATING_PER_PCT = { hit: 10, crit: 14, haste: 10, expertise: 10 };

  const STAT_DEFS = [
    { key: "heal", label: "Healing Power", group: "Caster", note: "+1" },
    { key: "sp", label: "Spell Power", group: "Caster", note: "+1" },
    { key: "shadow_sp", label: "Shadow Spell Dmg", group: "Caster", note: "+1" },
    { key: "mp5", label: "MP5", group: "Caster", note: "1 MP5" },
    { key: "int", label: "Intellect", group: "Primary", note: "+1" },
    { key: "spi", label: "Spirit", group: "Primary", note: "+1" },
    { key: "str", label: "Strength", group: "Primary", note: "+1" },
    { key: "agi", label: "Agility", group: "Primary", note: "+1" },
    { key: "stam", label: "Stamina", group: "Primary", note: "+1" },
    { key: "ap", label: "Attack Power", group: "Melee", note: "+1" },
    { key: "wpn_dps", label: "Weapon DPS", group: "Melee", note: "1 DPS" },
    { key: "hit", label: "Hit Rating", group: "Ratings", note: "10 = 1%" },
    { key: "crit", label: "Crit Rating", group: "Ratings", note: "14 = 1%" },
    { key: "haste", label: "Haste Rating", group: "Ratings", note: "10 = 1%" },
    { key: "expertise", label: "Expertise Rating", group: "Ratings", note: "10 = 1%" },
    { key: "arp", label: "Armor Pen", group: "Ratings", note: "+1" },
    { key: "spell_pen", label: "Spell Pen", group: "Ratings", note: "+1" },
    { key: "defense", label: "Defense", group: "Tank", note: "+1" },
    { key: "block_val", label: "Block Value", group: "Tank", note: "+1" }
  ];

  const EMPTY_WEIGHTS = () => {
    const o = {};
    STAT_DEFS.forEach(s => { o[s.key] = 0; });
    return o;
  };

  function makeWeights(partial) {
    return { ...EMPTY_WEIGHTS(), ...(partial || {}) };
  }

  // Verified WoW: Forever 1.60.1 Default Profiles (Dec 2026)
  const DEFAULT_PROFILES = {
    holy_doublezug: {
      id: "holy_doublezug",
      name: "Holy Priest (DoubleZug)",
      sourceNote: "DoubleZug Priest Sheet (normalized to +1 Heal = 1.00; Haste est.)",
      classHint: "priest",
      specRole: "holy",
      epRef: "heal",
      hitCapPct: 0,
      talentHitPct: 0,
      expCapPct: 0,
      capAware: false,
      weights: makeWeights({
        heal: 1.00,
        mp5: 2.08,
        spi: 1.53,
        int: 0.84,
        crit: 0.74,
        haste: 0.65,
        stam: 0.05
      })
    },
    shadow_mythicsim: {
      id: "shadow_mythicsim",
      name: "Shadow Priest (MythicSim 17/0/34)",
      sourceNote: "MythicSim Engine a667dce84 (Dec 2026; 17% cap w/ 5% Shadow Focus)",
      classHint: "priest",
      specRole: "shadow",
      epRef: "sp",
      hitCapPct: 17,
      talentHitPct: 5,
      expCapPct: 0,
      capAware: true,
      weights: makeWeights({
        hit: 1.16,
        sp: 1.00,
        shadow_sp: 1.00,
        crit: 0.95,
        haste: 0.68,
        int: 0.28,
        spell_pen: 0.50
      })
    },
    arms_mythicsim: {
      id: "arms_mythicsim",
      name: "Arms Warrior (MythicSim 32/18/1)",
      sourceNote: "MythicSim a667dce84 + WoWHandbook Hit/Weapon DPS (Str = 1.00)",
      classHint: "warrior",
      specRole: "holy",
      epRef: "str",
      hitCapPct: 8,
      talentHitPct: 0,
      expCapPct: 6.5,
      capAware: true,
      weights: makeWeights({
        expertise: 1.23,
        hit: 1.20,
        crit: 1.09,
        str: 1.00,
        agi: 0.85,
        haste: 0.64,
        ap: 0.50,
        arp: 0.22,
        wpn_dps: 6.36
      })
    },
    fury_wowhandbook: {
      id: "fury_wowhandbook",
      name: "Fury Warrior (WoWHandbook 1.60.1)",
      sourceNote: "WoWHandbook 1.60.1.71619 (Str = 1.00; Exp/Haste est.)",
      classHint: "warrior",
      specRole: "shadow",
      epRef: "str",
      hitCapPct: 8,
      talentHitPct: 0,
      expCapPct: 6.5,
      capAware: true,
      weights: makeWeights({
        hit: 2.14,
        expertise: 1.25,
        crit: 1.07,
        str: 1.00,
        agi: 0.75,
        haste: 0.65,
        ap: 0.45,
        stam: 0.18,
        wpn_dps: 6.36
      })
    },
    prot_wowhandbook: {
      id: "prot_wowhandbook",
      name: "Protection Warrior (WoWHandbook)",
      sourceNote: "WoWHandbook 1.60.1.71619 (Str = 1.00)",
      classHint: "warrior",
      specRole: "utility",
      epRef: "str",
      hitCapPct: 8,
      talentHitPct: 0,
      expCapPct: 6.5,
      capAware: true,
      weights: makeWeights({
        hit: 1.82,
        defense: 1.39,
        str: 1.00,
        crit: 0.93,
        stam: 0.93,
        agi: 0.85,
        ap: 0.50,
        block_val: 0.09,
        wpn_dps: 7.00
      })
    },
    combat_mythicsim: {
      id: "combat_mythicsim",
      name: "Combat Rogue (MythicSim 21/30/0)",
      sourceNote: "MythicSim a667dce84 (AP = 1.00; 3% Precision talent default)",
      classHint: "rogue",
      specRole: "holy",
      epRef: "ap",
      hitCapPct: 8,
      talentHitPct: 3,
      expCapPct: 6.5,
      capAware: true,
      weights: makeWeights({
        expertise: 2.48,
        agi: 1.83,
        hit: 1.57,
        haste: 1.49,
        crit: 1.39,
        str: 1.00,
        ap: 1.00,
        arp: 0.34,
        wpn_dps: 8.46
      })
    },
    assn_mythicsim: {
      id: "assn_mythicsim",
      name: "Assassination Rogue (MythicSim 31/20/0)",
      sourceNote: "MythicSim a667dce84 (AP = 1.00)",
      classHint: "rogue",
      specRole: "shadow",
      epRef: "ap",
      hitCapPct: 8,
      talentHitPct: 0,
      expCapPct: 6.5,
      capAware: true,
      weights: makeWeights({
        expertise: 2.68,
        agi: 2.03,
        crit: 1.74,
        hit: 1.52,
        haste: 1.37,
        str: 1.00,
        ap: 1.00,
        arp: 0.41,
        wpn_dps: 9.71
      })
    }
  };

  const DOUBLEZUG_TRINKET_HPS = [
    { name: "Mark of the Chosen", hps: 30, note: "100% uptime proxy" },
    { name: "Burst of Knowledge", hps: 29, note: "Active haste/mana burst" },
    { name: "Royal Seal of Eldre'Thalas", hps: 28, note: "Cavernous/underground bonus" },
    { name: "Mindtap Talisman", hps: 28, note: "Steady MP5 value" },
    { name: "Darkmoon Card: Blue Dragon", hps: 27, note: "Long-fight regen proc" },
    { name: "Alchemist Stone", hps: 26, note: "Alchemy potion boost" },
    { name: "Second Wind", hps: 22, note: "On-use heal/mana" },
    { name: "Dormant Heart of the Mountain", hps: 19, note: "Early pre-BiS option" }
  ];

  let cacheItemsMap = {};
  let cacheEnchantsMap = {};
  let cacheLoaded = false;
  let simRunning = false;
  let simProgress = { stage: "", pct: 0, detail: "" };
  let lastSimResult = null;
  let lastSimError = null;
  let showEditor = false;
  let showTrinketRef = false;
  let showOverrideBox = false;
  let quickLookupResult = null;
  let quickLookupError = "";
  let quickLookupQuery = "";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normName(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function notify(msg) {
    if (typeof showToast === "function") showToast(msg);
  }

  function persist() {
    if (typeof scheduleSave === "function") scheduleSave();
  }

  function getActiveCharKey() {
    if (typeof state !== "object" || !state) return "default";
    if (state.activeCharKey) return String(state.activeCharKey);
    const nm = (state.character && state.character.name) ? String(state.character.name).trim() : "default";
    return nm.toLowerCase().replace(/[^a-z0-9_-]+/g, "_") || "default";
  }

  function getActiveClassLow() {
    const am = (typeof state === "object" && state && state.altMeta) || {};
    const c = (typeof state === "object" && state && state.character) || {};
    return `${am.className || ""} ${c.raceClass || ""}`.toLowerCase();
  }

  function getAllProfiles() {
    if (typeof state !== "object" || !state) return { ...DEFAULT_PROFILES };
    if (!state.statWeightProfiles || typeof state.statWeightProfiles !== "object") {
      state.statWeightProfiles = {};
    }
    const merged = {};
    Object.entries(DEFAULT_PROFILES).forEach(([k, def]) => {
      merged[k] = state.statWeightProfiles[k]
        ? { ...def, ...state.statWeightProfiles[k], weights: makeWeights(state.statWeightProfiles[k].weights) }
        : { ...def, weights: makeWeights(def.weights) };
    });
    Object.entries(state.statWeightProfiles).forEach(([k, p]) => {
      if (!merged[k] && p && p.name) {
        merged[k] = { ...p, weights: makeWeights(p.weights) };
      }
    });
    return merged;
  }

  function getDefaultProfileIdForActiveChar() {
    const cls = getActiveClassLow();
    const ch = (typeof state === "object" && state && state.character) || {};
    const activeLk = String(ch.activeLoadout || "").toLowerCase();
    const role = (ch.setMeta && ch.setMeta[ch.activeLoadout] && ch.setMeta[ch.activeLoadout].role) || "";
    const isShadow = role === "shadow" || activeLk.includes("shadow");

    if (cls.includes("warrior")) {
      if (role === "utility" || activeLk.includes("prot") || activeLk.includes("tank")) return "prot_wowhandbook";
      if (activeLk.includes("fury")) return "fury_wowhandbook";
      return "arms_mythicsim";
    }
    if (cls.includes("rogue")) {
      if (activeLk.includes("assn") || activeLk.includes("mut")) return "assn_mythicsim";
      return "combat_mythicsim";
    }
    return isShadow ? "shadow_mythicsim" : "holy_doublezug";
  }

  function getActiveProfile() {
    const profiles = getAllProfiles();
    if (typeof state === "object" && state) {
      if (!state.activeWeightProfileByChar || typeof state.activeWeightProfileByChar !== "object") {
        state.activeWeightProfileByChar = {};
      }
      const key = getActiveCharKey();
      const chosen = state.activeWeightProfileByChar[key];
      if (chosen && profiles[chosen]) return profiles[chosen];
    }
    const defId = getDefaultProfileIdForActiveChar();
    return profiles[defId] || profiles.holy_doublezug;
  }

  function saveProfileObj(prof) {
    if (typeof state !== "object" || !state || !prof || !prof.id) return;
    if (!state.statWeightProfiles) state.statWeightProfiles = {};
    state.statWeightProfiles[prof.id] = {
      ...prof,
      weights: makeWeights(prof.weights)
    };
    persist();
  }

  function getSimHistoryForChar() {
    if (typeof state !== "object" || !state) return [];
    if (!state.simHistoryByChar || typeof state.simHistoryByChar !== "object") state.simHistoryByChar = {};
    const k = getActiveCharKey();
    if (!Array.isArray(state.simHistoryByChar[k])) state.simHistoryByChar[k] = [];
    return state.simHistoryByChar[k];
  }

  function pushSimHistory(entry) {
    const list = getSimHistoryForChar();
    list.unshift(entry);
    if (list.length > 12) list.length = 12;
    persist();
  }

  async function loadLocalCache(force = false) {
    if (cacheLoaded && !force) return cacheItemsMap;
    if (!window.wowHub || typeof window.wowHub.getAllCachedItems !== "function") return cacheItemsMap;
    try {
      const res = await window.wowHub.getAllCachedItems();
      if (res && res.ok) {
        cacheItemsMap = res.items || {};
        cacheEnchantsMap = res.enchants || {};
        cacheLoaded = true;
      }
    } catch (_) {}
    return cacheItemsMap;
  }

  // ---------------------------------------------------------------------------
  // 3. WoW: Forever Tooltip & Enchant Stat Parser (Zero Double-Counting!)
  // ---------------------------------------------------------------------------
  function parseLinesIntoStats(linesArr, enchantStr = "") {
    const out = EMPTY_WEIGHTS();
    const allLines = [];
    (linesArr || []).forEach(ln => {
      if (typeof ln === "string") allLines.push(ln);
      else if (ln && typeof ln.text === "string") allLines.push(ln.text);
    });
    if (enchantStr && !/^Enchant\s*#\d+$/i.test(enchantStr)) {
      allLines.push(`Enchant: ${enchantStr}`);
    }

    for (const raw of allLines) {
      const ln = raw.replace(/\s+/g, " ").trim();
      if (!ln || /^set:/i.test(ln) || /^\(\d+\)\s*set:/i.test(ln)) continue;

      let m;

      // Live WoW: Forever Enchant shorthand strings ("All Stats +4", "Haste +1%",
      // "Healing Spells +11, Damage Spells +4", "Spell Power +6 and Armor +40", "+55 Healing", etc.)
      if (/^enchant:/i.test(ln)) {
        if ((m = ln.match(/(?:all\s+stats\s*\+(\d+)|\+(\d+)\s*all\s+stats)/i))) {
          const av = parseFloat(m[1] || m[2]);
          out.str += av; out.agi += av; out.stam += av; out.int += av; out.spi += av;
        } else if ((m = ln.match(/\+(\d+)\s*stat\b/i))) {
          const av = parseFloat(m[1]);
          out.str += av; out.agi += av; out.stam += av; out.int += av; out.spi += av;
        }
        if ((m = ln.match(/healing(?:\s+spells|\s+power)?\s*\+(\d+)|\+(\d+)\s*heal(?:ing)?\b/i))) {
          out.heal += parseFloat(m[1] || m[2]);
        }
        if ((m = ln.match(/(?:spell\s+power|damage\s+spells|spell\s+damage)\s*\+(\d+)|\+(\d+)\s*(?:spell\s+power|sp\b|spell\s+damage)/i))) {
          const spv = parseFloat(m[1] || m[2]);
          out.sp += spv;
          if (/damage\s*(?:&|and)\s*healing/i.test(ln) && !/healing\s*\+\d+|\+\d+\s*heal/i.test(ln)) {
            out.heal += spv;
          }
        }
        if ((m = ln.match(/\+(\d+)\s*mp5|mp5\s*\+(\d+)|(\d+)\s*mana\s+per\s+5/i))) {
          out.mp5 += parseFloat(m[1] || m[2] || m[3]);
        }
        if ((m = ln.match(/(?:haste\s*\+(\d+(?:\.\d+)?)%|\+(\d+(?:\.\d+)?)%\s*haste)/i))) {
          out.haste += parseFloat(m[1] || m[2]) * RATING_PER_PCT.haste;
        }
        const enchPrim = [
          ["str", /(?:strength\s*\+(\d+)|\+(\d+)\s*strength)/i],
          ["agi", /(?:agility\s*\+(\d+)|\+(\d+)\s*agility)/i],
          ["stam", /(?:stamina\s*\+(\d+)|\+(\d+)\s*stamina)/i],
          ["int", /(?:intellect\s*\+(\d+)|\+(\d+)\s*intellect)/i],
          ["spi", /(?:spirit\s*\+(\d+)|\+(\d+)\s*spirit)/i]
        ];
        for (const [pk, pre] of enchPrim) {
          if ((m = ln.match(pre))) out[pk] += parseFloat(m[1] || m[2]);
        }
        continue;
      }

      // Primary attributes
      if ((m = ln.match(/^\+?(\d+)\s+all\s+stats/i)) || (m = ln.match(/all\s+stats\s*\+(\d+)/i))) {
        const n = parseFloat(m[1]);
        out.str += n; out.agi += n; out.stam += n; out.int += n; out.spi += n;
        continue;
      }
      const statPairs = [
        ["str", /(?:^|[\s,:])(\+(\d+)\s+Strength|\b(\d+)\s+Strength)/i],
        ["agi", /(?:^|[\s,:])(\+(\d+)\s+Agility|\b(\d+)\s+Agility)/i],
        ["stam", /(?:^|[\s,:])(\+(\d+)\s+Stamina|\b(\d+)\s+Stamina)/i],
        ["int", /(?:^|[\s,:])(\+(\d+)\s+Intellect|\b(\d+)\s+Intellect)/i],
        ["spi", /(?:^|[\s,:])(\+(\d+)\s+Spirit|\b(\d+)\s+Spirit)/i]
      ];
      let matchedPrimary = false;
      for (const [k, re] of statPairs) {
        if ((m = ln.match(re))) {
          const val = parseFloat(m[2] || m[3]);
          if (!isNaN(val)) { out[k] += val; matchedPrimary = true; }
        }
      }
      if (matchedPrimary && !/equip:/i.test(ln)) continue;

      // Weapon DPS
      if ((m = ln.match(/\(([\d.]+)\s+damage\s+per\s+second\)/i))) {
        out.wpn_dps += parseFloat(m[1]);
        continue;
      }

      // WoW: Forever Split Healing + Spell Damage line:
      // "Equip: Increases healing done by up to 37 and damage done by up to 12 for all magical spells and effects."
      if ((m = ln.match(/Increases\s+healing\s+done\s+by\s+up\s+to\s+(\d+)\s+and\s+damage\s+done\s+by\s+up\s+to\s+(\d+)/i))) {
        out.heal += parseFloat(m[1]);
        out.sp += parseFloat(m[2]);
        continue;
      }

      // Combined Healing + Spell Damage (equal value)
      if ((m = ln.match(/Increases\s+(?:damage\s+and\s+healing|healing\s+and\s+damage)\s+done\s+(?:by\s+(?:magical\s+)?spells\s+and\s+effects\s+)?by\s+up\s+to\s+(\d+)/i))) {
        const n = parseFloat(m[1]);
        out.heal += n;
        out.sp += n;
        continue;
      }

      // Pure Healing Power (both Classic & Forever phrasing)
      if ((m = ln.match(/Increases\s+healing\s+done\s+(?:by\s+(?:magical\s+)?spells\s+and\s+effects\s+)?by\s+up\s+to\s+(\d+)/i))) {
        out.heal += parseFloat(m[1]);
        continue;
      }

      // Shadow Spell Damage
      if ((m = ln.match(/Increases\s+damage\s+done\s+by\s+Shadow\s+spells\s+and\s+effects\s+by\s+up\s+to\s+(\d+)/i))) {
        out.shadow_sp += parseFloat(m[1]);
        continue;
      }

      // General Spell Damage
      if ((m = ln.match(/Increases\s+damage\s+done\s+(?:by\s+(?:magical\s+)?spells\s+and\s+effects\s+)?by\s+up\s+to\s+(\d+)/i))) {
        out.sp += parseFloat(m[1]);
        continue;
      }

      // MP5
      if ((m = ln.match(/Restores\s+(\d+)\s+mana\s+per\s+5/i)) || (m = ln.match(/\+(\d+)\s*MP5/i))) {
        out.mp5 += parseFloat(m[1]);
        continue;
      }

      // Attack Power
      if ((m = ln.match(/\+?(\d+)\s+Attack\s+Power/i))) {
        out.ap += parseFloat(m[1]);
        continue;
      }

      // Unified WoW: Forever Ratings (Hit / Crit / Haste / Expertise)
      if ((m = ln.match(/(?:Improves|Increases)\s+(?:your\s+)?(?:spell\s+|melee\s+)?hit\s+rating\s+by\s+(\d+)/i)) || (m = ln.match(/\+(\d+)\s+Hit\s+Rating/i))) {
        out.hit += parseFloat(m[1]);
        continue;
      }
      if ((m = ln.match(/(?:Improves|Increases)\s+(?:your\s+)?(?:spell\s+|melee\s+)?(?:critical\s+strike|crit)\s+rating\s+by\s+(\d+)/i)) || (m = ln.match(/\+(\d+)\s+Crit(?:ical\s+Strike)?\s+Rating/i))) {
        out.crit += parseFloat(m[1]);
        continue;
      }
      if ((m = ln.match(/(?:Improves|Increases)\s+(?:your\s+)?(?:spell\s+|melee\s+)?haste\s+rating\s+by\s+(\d+)/i)) || (m = ln.match(/\+(\d+)\s+Haste\s+Rating/i))) {
        out.haste += parseFloat(m[1]);
        continue;
      }
      if ((m = ln.match(/(?:Improves|Increases)\s+(?:your\s+)?expertise\s+rating\s+by\s+(\d+)/i)) || (m = ln.match(/\+(\d+)\s+Expertise\s+Rating/i))) {
        out.expertise += parseFloat(m[1]);
        continue;
      }

      // Legacy % phrasing converted to WoW: Forever Rating
      if ((m = ln.match(/chance\s+to\s+hit(?:\s+with\s+spells)?\s+by\s+(\d+(?:\.\d+)?)%/i))) {
        out.hit += parseFloat(m[1]) * RATING_PER_PCT.hit;
        continue;
      }
      if ((m = ln.match(/critical\s+strike(?:\s+chance)?(?:\s+with\s+spells)?\s+by\s+(\d+(?:\.\d+)?)%/i))) {
        out.crit += parseFloat(m[1]) * RATING_PER_PCT.crit;
        continue;
      }
      if ((m = ln.match(/(?:attack|casting|spell)\s+speed\s+by\s+(\d+(?:\.\d+)?)%/i))) {
        out.haste += parseFloat(m[1]) * RATING_PER_PCT.haste;
        continue;
      }

      // Secondary Penetration / Tank stats
      if ((m = ln.match(/armor\s+(?:penetration|of\s+your\s+target)\s+(?:rating\s+)?by\s+(\d+)/i))) {
        out.arp += parseFloat(m[1]);
        continue;
      }
      if ((m = ln.match(/(?:spell\s+penetration|decreases\s+the\s+magical\s+resistances\s+of\s+your\s+spell\s+targets)\s+by\s+(\d+)/i))) {
        out.spell_pen += parseFloat(m[1]);
        continue;
      }
      if ((m = ln.match(/Increases\s+defense(?:\s+rating)?\s+by\s+(\d+)/i))) {
        out.defense += parseFloat(m[1]);
        continue;
      }
      if ((m = ln.match(/Increases\s+the\s+block\s+value\s+of\s+your\s+shield\s+by\s+(\d+)/i))) {
        out.block_val += parseFloat(m[1]);
        continue;
      }
    }
    return out;
  }

  function getEffectiveWeights(prof, equippedTotals) {
    const w = makeWeights(prof && prof.weights);
    if (prof && prof.capAware && equippedTotals) {
      if ((Number(prof.hitCapPct) || 0) > 0) {
        const hitNeededRating = Math.max(0, (Number(prof.hitCapPct) - (Number(prof.talentHitPct) || 0)) * RATING_PER_PCT.hit);
        if ((equippedTotals.hit || 0) >= hitNeededRating) {
          w.hit = 0;
        }
      }
      if ((Number(prof.expCapPct) || 0) > 0) {
        const expNeeded = Number(prof.expCapPct) * RATING_PER_PCT.expertise;
        if ((equippedTotals.expertise || 0) >= expNeeded) {
          w.expertise = 0;
        }
      }
    }
    return w;
  }

  function scoreStatsObj(stats, weights) {
    let total = 0;
    STAT_DEFS.forEach(d => {
      const sv = Number(stats && stats[d.key]) || 0;
      const wv = Number(weights && weights[d.key]) || 0;
      if (sv !== 0 && wv !== 0) total += sv * wv;
    });
    return total;
  }

  function getItemStatsFromCache(itemObj) {
    if (!itemObj) return { stats: EMPTY_WEIGHTS(), name: "", ilvl: null, slot: "", quality: 1, cached: false };
    const idStr = itemObj.id ? String(itemObj.id) : "";
    const rec = idStr ? cacheItemsMap[idStr] : null;
    const lines = (rec && Array.isArray(rec.tooltipLines) && rec.tooltipLines.length)
      ? rec.tooltipLines
      : ((rec && Array.isArray(rec.stats) && rec.stats.length)
        ? rec.stats
        : (Array.isArray(itemObj.stats) ? itemObj.stats : (typeof itemObj.stats === "string" && itemObj.stats ? itemObj.stats.split(/\s*·\s*/) : [])));
    const ench = itemObj.enchant || (itemObj.enchantId && cacheEnchantsMap[String(itemObj.enchantId)]) || "";
    const stats = parseLinesIntoStats(lines, ench);
    return {
      stats,
      name: (rec && rec.name) || itemObj.name || (idStr ? `Item #${idStr}` : "Unknown"),
      ilvl: (rec && rec.ilvl) || itemObj.ilvl || null,
      slot: (rec && rec.slot) || itemObj.slot || "",
      quality: (rec && rec.quality != null) ? rec.quality : (itemObj.quality ?? 1),
      cached: !!(rec && lines.length > 0)
    };
  }

  function mapItemSlotToKey(rawSlot, equipLoc = "") {
    const loc = String(equipLoc || "").toUpperCase();
    if (loc === "INVTYPE_HEAD") return "head";
    if (loc === "INVTYPE_NECK") return "neck";
    if (loc === "INVTYPE_SHOULDER") return "shoulder";
    if (loc === "INVTYPE_CLOAK") return "back";
    if (loc === "INVTYPE_CHEST" || loc === "INVTYPE_ROBE") return "chest";
    if (loc === "INVTYPE_WRIST") return "wrist";
    if (loc === "INVTYPE_HAND") return "hands";
    if (loc === "INVTYPE_WAIST") return "waist";
    if (loc === "INVTYPE_LEGS") return "legs";
    if (loc === "INVTYPE_FEET") return "feet";
    if (loc === "INVTYPE_FINGER") return "ring";
    if (loc === "INVTYPE_TRINKET") return "trinket";
    if (loc === "INVTYPE_WEAPONMAINHAND" || loc === "INVTYPE_2HWEAPON" || loc === "INVTYPE_WEAPON") return "mainhand";
    if (loc === "INVTYPE_WEAPONOFFHAND" || loc === "INVTYPE_HOLDABLE" || loc === "INVTYPE_SHIELD") return "offhand";
    if (loc === "INVTYPE_RANGED" || loc === "INVTYPE_RANGEDRIGHT" || loc === "INVTYPE_RELIC") return "ranged";

    const s = String(rawSlot || "").toLowerCase();
    if (/head|helm/.test(s)) return "head";
    if (/neck/.test(s)) return "neck";
    if (/shoulder/.test(s)) return "shoulder";
    if (/back|cloak/.test(s)) return "back";
    if (/chest|robe/.test(s)) return "chest";
    if (/wrist|bracer/.test(s)) return "wrist";
    if (/hand|glove/.test(s)) return "hands";
    if (/waist|belt/.test(s)) return "waist";
    if (/leg|pant/.test(s)) return "legs";
    if (/feet|boot/.test(s)) return "feet";
    if (/finger|ring/.test(s)) return "ring";
    if (/trinket/.test(s)) return "trinket";
    if (/held in off|off[- ]?hand|shield/.test(s)) return "offhand";
    if (/two-hand|one-hand|main[- ]?hand|staff|mace|dagger|sword|axe/.test(s)) return "mainhand";
    if (/ranged|wand|relic/.test(s)) return "ranged";
    return "";
  }

  function computeEquippedTotals() {
    const ch = (typeof state === "object" && state && state.character) || {};
    const activeLk = ch.activeLoadout || "holy";
    const eqMap = (ch.loadouts && ch.loadouts[activeLk]) || {};
    const totals = EMPTY_WEIGHTS();
    const bySlot = {};
    let uncached = 0;

    Object.entries(eqMap).forEach(([slotId, item]) => {
      if (!item || (!item.id && !item.name)) return;
      const info = getItemStatsFromCache(item);
      if (!info.cached && item.id) uncached++;
      bySlot[slotId] = info;
      STAT_DEFS.forEach(d => { totals[d.key] += Number(info.stats[d.key]) || 0; });
    });

    return { totals, bySlot, uncached, activeLoadoutKey: activeLk };
  }

  function lookupTrinketHpsRef(name) {
    const nn = normName(name);
    if (!nn) return null;
    return DOUBLEZUG_TRINKET_HPS.find(t => normName(t.name) === nn || nn.includes(normName(t.name))) || null;
  }

  // Exposed for gear-lists.js EP delta badges!
  window.simGetEpDeltaBadge = function (cand, slotId) {
    try {
      if (!cacheLoaded || !cand || (!cand.id && !cand.stats)) return "";
      const prof = getActiveProfile();
      const { totals, bySlot } = computeEquippedTotals();
      const effW = getEffectiveWeights(prof, totals);

      const candInfo = getItemStatsFromCache(cand);
      if (!candInfo.cached && !cand.stats) return "";
      const candEp = scoreStatsObj(candInfo.stats, effW);

      let cmpSlot = slotId;
      if (slotId === "ring1" || slotId === "ring2") {
        const s1 = bySlot.ring1 ? scoreStatsObj(bySlot.ring1.stats, effW) : 0;
        const s2 = bySlot.ring2 ? scoreStatsObj(bySlot.ring2.stats, effW) : 0;
        cmpSlot = s1 <= s2 ? "ring1" : "ring2";
      } else if (slotId === "trinket1" || slotId === "trinket2") {
        const s1 = bySlot.trinket1 ? scoreStatsObj(bySlot.trinket1.stats, effW) : 0;
        const s2 = bySlot.trinket2 ? scoreStatsObj(bySlot.trinket2.stats, effW) : 0;
        cmpSlot = s1 <= s2 ? "trinket1" : "trinket2";
      }

      const eqInfo = bySlot[cmpSlot];
      const eqEp = eqInfo ? scoreStatsObj(eqInfo.stats, effW) : 0;
      const diff = candEp - eqEp;
      if (candEp <= 0) return "";
      if (Math.abs(diff) < 0.25) return `<span class="gl-ep-pill flat" title="${esc(prof.name)}: ${candEp.toFixed(1)} EP">≈0 EP</span>`;
      const cls = diff > 0 ? "up" : "down";
      const sign = diff > 0 ? "+" : "";
      return `<span class="gl-ep-pill ${cls}" title="${esc(prof.name)}: ${candEp.toFixed(1)} vs ${eqEp.toFixed(1)} EP">${sign}${diff.toFixed(1)} EP</span>`;
    } catch (_) {
      return "";
    }
  };

  // ---------------------------------------------------------------------------
  // 4. Pawn String Import / Export
  // ---------------------------------------------------------------------------
  const PAWN_KEY_MAP = {
    heal: "Healing", sp: "SpellDamage", shadow_sp: "ShadowSpellDamage", mp5: "Mp5",
    int: "Intellect", spi: "Spirit", str: "Strength", agi: "Agility", stam: "Stamina",
    ap: "Ap", wpn_dps: "Dps", hit: "HitRating", crit: "CritRating", haste: "HasteRating",
    expertise: "ExpertiseRating", arp: "ArmorPenetration", spell_pen: "SpellPenetration",
    defense: "DefenseRating", block_val: "BlockValue"
  };

  function exportProfileAsPawn(prof) {
    const pairs = [];
    STAT_DEFS.forEach(d => {
      const v = Number(prof.weights[d.key]) || 0;
      if (v > 0) pairs.push(`${PAWN_KEY_MAP[d.key]}=${v.toFixed(2)}`);
    });
    return `( Pawn: v1: "${prof.name}": ${pairs.join(", ")} )`;
  }

  function parsePawnString(str) {
    const s = String(str || "").trim();
    const m = s.match(/Pawn:\s*v\d+:\s*"([^"]+)"\s*:\s*([^)]+)\)/i);
    if (!m) return null;
    const revMap = {};
    Object.entries(PAWN_KEY_MAP).forEach(([k, v]) => { revMap[v.toLowerCase()] = k; });
    Object.assign(revMap, {
      healingpower: "heal", spellpower: "sp", spellhit: "hit", spellcrit: "crit",
      spellhaste: "haste", critrating: "crit", hitrating: "hit", hasterating: "haste",
      expertrating: "expertise", mp5: "mp5", manaregen: "mp5", attackpower: "ap",
      meleedps: "wpn_dps", weapondps: "wpn_dps", shadowdamage: "shadow_sp", def: "defense"
    });
    const weights = EMPTY_WEIGHTS();
    let hits = 0;
    m[2].split(",").forEach(part => {
      const kv = part.split("=").map(x => x.trim());
      if (kv.length !== 2) return;
      const key = revMap[kv[0].toLowerCase().replace(/[^a-z0-9]/g, "")];
      const val = parseFloat(kv[1]);
      if (key && !isNaN(val) && val >= 0) { weights[key] = val; hits++; }
    });
    if (!hits) return null;
    return { name: m[1].trim(), weights, hits };
  }

  // ---------------------------------------------------------------------------
  // 5. Unified MythicSim Character Export JSON (includes bags + bank swaps!)
  // ---------------------------------------------------------------------------
  function buildDefaultSimExportJson() {
    const ch = (typeof state === "object" && state && state.character) || {};
    const am = (typeof state === "object" && state && state.altMeta) || {};
    const charKey = getActiveCharKey();
    const override = (state && state.simOverrideJsonByChar && state.simOverrideJsonByChar[charKey]) || "";
    if (override.trim()) return { source: "override", json: override.trim() };

    if (typeof window.buildAutoMsimJsonFromActiveLoadout === "function") {
      try {
        const autoJson = window.buildAutoMsimJsonFromActiveLoadout();
        if (autoJson && autoJson.length > 20) {
          const parsed = JSON.parse(autoJson);
          const bagIds = new Set((parsed.bags || []).map(b => Number(b && b.id)).filter(Boolean));
          (ch.bankItems || []).forEach(b => {
            const idNum = Number(b && b.id);
            if (idNum && !bagIds.has(idNum)) {
              bagIds.add(idNum);
              if (!Array.isArray(parsed.bags)) parsed.bags = [];
              parsed.bags.push({ id: idNum });
            }
          });
          return { source: "synced", json: JSON.stringify(parsed, null, 2) };
        }
      } catch (_) {}
    }

    const activeLk = ch.activeLoadout || "holy";
    const eqMap = (ch.loadouts && ch.loadouts[activeLk]) || {};
    const orderedSlots = ["head", "neck", "shoulder", "back", "chest", "wrist", "hands", "waist", "legs", "feet", "ring1", "ring2", "trinket1", "trinket2", "mainhand", "offhand", "ranged"];
    const items = orderedSlots.map(sk => {
      const it = eqMap[sk];
      if (!it || !it.id) return null;
      const obj = { id: Number(it.id) };
      if (it.enchantId) obj.enchant = Number(it.enchantId);
      return obj;
    });

    const bagSeen = new Set();
    const bags = [];
    [...(ch.bagItems || []), ...(ch.bankItems || [])].forEach(b => {
      const idNum = Number(b && b.id);
      if (idNum && !bagSeen.has(idNum)) {
        bagSeen.add(idNum);
        bags.push({ id: idNum });
      }
    });

    const raceMatch = String(am.race || ch.raceClass || "Gnome").match(/\b(Human|Dwarf|Night Elf|Gnome|High Elf|Skyborne|Orc|Undead|Tauren|Troll)\b/i);
    const classMatch = String(am.className || ch.raceClass || "Priest").match(/\b(Priest|Warrior|Rogue|Mage|Warlock|Hunter|Paladin|Shaman|Druid)\b/i);
    const payload = {
      name: ch.name || "Character",
      race: raceMatch ? raceMatch[1] : "Gnome",
      class: classMatch ? classMatch[1] : "Priest",
      level: Number(am.level) || 60,
      talents: String(ch.talents || "").replace(/^Talents:\s*/i, "").trim(),
      gear: { items },
      bags
    };
    return { source: "synced", json: JSON.stringify(payload, null, 2) };
  }

  // ---------------------------------------------------------------------------
  // 6. Local Bag/Bank Upgrade Scanner
  // ---------------------------------------------------------------------------
  function buildBagBankComparisons(prof, eqData) {
    const ch = (typeof state === "object" && state && state.character) || {};
    const effW = getEffectiveWeights(prof, eqData.totals);
    const pool = [];
    const seenIds = new Set();

    const eqIds = new Set(Object.values((ch.loadouts && ch.loadouts[ch.activeLoadout || "holy"]) || {}).filter(x => x && x.id).map(x => Number(x.id)));

    function pushCandidate(it, origin) {
      if (!it || !it.id) return;
      const idNum = Number(it.id);
      if (eqIds.has(idNum) || seenIds.has(idNum)) return;
      seenIds.add(idNum);
      const info = getItemStatsFromCache(it);
      const slotKey = mapItemSlotToKey(info.slot, it.equipLoc);
      if (!slotKey) return;

      let cmpSlot = slotKey;
      let cmpInfo = null;
      if (slotKey === "ring") {
        const s1 = eqData.bySlot.ring1 ? scoreStatsObj(eqData.bySlot.ring1.stats, effW) : 0;
        const s2 = eqData.bySlot.ring2 ? scoreStatsObj(eqData.bySlot.ring2.stats, effW) : 0;
        cmpSlot = s1 <= s2 ? "ring1" : "ring2";
        cmpInfo = eqData.bySlot[cmpSlot];
      } else if (slotKey === "trinket") {
        const s1 = eqData.bySlot.trinket1 ? scoreStatsObj(eqData.bySlot.trinket1.stats, effW) : 0;
        const s2 = eqData.bySlot.trinket2 ? scoreStatsObj(eqData.bySlot.trinket2.stats, effW) : 0;
        cmpSlot = s1 <= s2 ? "trinket1" : "trinket2";
        cmpInfo = eqData.bySlot[cmpSlot];
      } else {
        cmpInfo = eqData.bySlot[slotKey];
      }

      const candEp = scoreStatsObj(info.stats, effW);
      const eqEp = cmpInfo ? scoreStatsObj(cmpInfo.stats, effW) : 0;
      const delta = candEp - eqEp;
      const trinkHps = slotKey === "trinket" ? lookupTrinketHpsRef(info.name) : null;
      pool.push({
        id: idNum,
        name: info.name,
        quality: info.quality,
        ilvl: info.ilvl,
        origin,
        slotLabel: cmpSlot.toUpperCase(),
        cached: info.cached,
        candEp,
        eqName: (cmpInfo && cmpInfo.name) || "Empty",
        eqEp,
        delta,
        trinkHps
      });
    }

    (ch.bagItems || []).forEach(it => pushCandidate(it, "Bag"));
    (ch.bankItems || []).forEach(it => pushCandidate(it, "Bank"));

    pool.sort((a, b) => b.delta - a.delta);
    return pool;
  }

  // ---------------------------------------------------------------------------
  // 7. Render Auto-Sim & Local Stat-Weight Scorer Pane
  // ---------------------------------------------------------------------------
  window.renderSimHubPane = async function (mountEl) {
    const mount = mountEl || document.getElementById("gp-pane-sim");
    if (!mount) return;
    if (!cacheLoaded) await loadLocalCache(false);

    const profiles = getAllProfiles();
    const prof = getActiveProfile();
    const eqData = computeEquippedTotals();
    const effW = getEffectiveWeights(prof, eqData.totals);
    const totalEp = scoreStatsObj(eqData.totals, effW);
    const bagComp = buildBagBankComparisons(prof, eqData);
    const upgradesCount = bagComp.filter(x => x.delta > 0.25).length;
    const uncachedPool = bagComp.filter(x => !x.cached).length;
    const exportInfo = buildDefaultSimExportJson();
    const history = getSimHistoryForChar();
    const overrideVal = (state && state.simOverrideJsonByChar && state.simOverrideJsonByChar[getActiveCharKey()]) || "";

    const hitCapPct = Number(prof.hitCapPct) || 0;
    const hitGearRating = Math.round(eqData.totals.hit || 0);
    const hitTalentRating = Math.round((Number(prof.talentHitPct) || 0) * RATING_PER_PCT.hit);
    const hitTotalRating = hitGearRating + hitTalentRating;
    const hitCapRating = Math.round(hitCapPct * RATING_PER_PCT.hit);
    const hitPct = hitCapRating > 0 ? Math.min(100, Math.round((hitTotalRating / hitCapRating) * 100)) : 100;
    const hitAtCap = hitCapRating > 0 && hitTotalRating >= hitCapRating;

    const expCapPct = Number(prof.expCapPct) || 0;
    const expRating = Math.round(eqData.totals.expertise || 0);
    const expCapRating = Math.round(expCapPct * RATING_PER_PCT.expertise);
    const expPct = expCapRating > 0 ? Math.min(100, Math.round((expRating / expCapRating) * 100)) : 100;

    const statPills = STAT_DEFS.filter(d => (eqData.totals[d.key] || 0) > 0 && (effW[d.key] || 0) > 0)
      .slice(0, 10)
      .map(d => `<span class="sh-stat-pill">${esc(d.label)}: <strong>${Math.round(eqData.totals[d.key] * 10) / 10}</strong></span>`)
      .join("");

    const profileOptions = Object.values(profiles).map(p =>
      `<option value="${esc(p.id)}" ${p.id === prof.id ? "selected" : ""}>${esc(p.name)}</option>`
    ).join("");

    const editorHtml = showEditor ? `
      <div class="sh-editor-card">
        <div class="sh-editor-head">
          <div>
            <strong>Editing: ${esc(prof.name)}</strong>
            <div style="font-size:11px;color:var(--muted);">${esc(prof.sourceNote || "Custom profile")} · Weights are EP per <strong>1 point</strong> of stat/rating.</div>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="mini-btn accent" onclick="simImportPawnUI()">📥 Import Pawn</button>
            <button type="button" class="mini-btn" onclick="simExportPawnUI()">📤 Export Pawn</button>
            <button type="button" class="mini-btn" onclick="simDuplicateProfileUI()">Duplicate</button>
            ${DEFAULT_PROFILES[prof.id] ? `<button type="button" class="mini-btn gold" onclick="simResetProfileUI()">↺ Reset Default</button>` : `<button type="button" class="mini-btn danger" onclick="simDeleteProfileUI()">🗑️</button>`}
          </div>
        </div>
        <div class="sh-cap-controls">
          <label><input type="checkbox" ${prof.capAware ? "checked" : ""} onchange="simUpdateProfileMeta('capAware', this.checked)" /> Cap-Aware (zero Hit/Exp past cap)</label>
          <label>Hit Cap % <input type="number" step="0.5" min="0" max="30" value="${prof.hitCapPct || 0}" onchange="simUpdateProfileMeta('hitCapPct', parseFloat(this.value)||0)" /></label>
          <label>Talent Hit % <input type="number" step="1" min="0" max="20" value="${prof.talentHitPct || 0}" onchange="simUpdateProfileMeta('talentHitPct', parseFloat(this.value)||0)" /></label>
          <label>Expertise Cap % <input type="number" step="0.5" min="0" max="20" value="${prof.expCapPct || 0}" onchange="simUpdateProfileMeta('expCapPct', parseFloat(this.value)||0)" /></label>
        </div>
        <div class="sh-weights-grid">
          ${STAT_DEFS.map(d => `
            <div class="sh-weight-cell ${Number(prof.weights[d.key]) > 0 ? "active" : ""}">
              <span class="sh-w-lbl">${esc(d.label)} <small>${esc(d.note)}</small></span>
              <input type="number" step="0.01" min="0" max="50" value="${Number(prof.weights[d.key] || 0).toFixed(2)}" onchange="simUpdateWeight('${d.key}', parseFloat(this.value)||0)" />
            </div>
          `).join("")}
        </div>
      </div>
    ` : "";

    const trinketRefHtml = showTrinketRef ? `
      <div class="sh-ref-card">
        <div style="font-size:12px;font-weight:800;color:var(--gold);margin-bottom:6px;">🏆 DoubleZug Pre-BiS Trinket HPS Benchmarks</div>
        <div class="sh-trinket-grid">
          ${DOUBLEZUG_TRINKET_HPS.map(t => `
            <div class="sh-trinket-chip">
              <strong>${esc(t.name)}</strong>
              <span class="tag green">${t.hps} HPS</span>
              <small>${esc(t.note)}</small>
            </div>
          `).join("")}
        </div>
      </div>
    ` : "";

    let simStatusHtml = "";
    if (simRunning) {
      simStatusHtml = `
        <div class="sh-progress-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong>⏳ ${esc(simProgress.stage || "Running MythicSim...")}</strong>
            <button type="button" class="mini-btn danger" onclick="simCancelAutoUI()">Cancel</button>
          </div>
          <div class="sh-prog-track"><div class="sh-prog-fill" style="width:${simProgress.pct || 10}%;"></div></div>
          <div style="font-size:11px;color:var(--muted);">${esc(simProgress.detail || "")}</div>
        </div>
      `;
    } else if (lastSimError) {
      simStatusHtml = `
        <div class="sh-error-box">
          <strong>⚠ Auto-Sim stopped:</strong> ${esc(lastSimError)}
          <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="mini-btn gold" onclick="openSite('https://mythicsim.com/wow-forever/sim')">Open MythicSim Tab ↗</button>
            <button type="button" class="mini-btn" onclick="simClearStatusUI()">Dismiss</button>
          </div>
        </div>
      `;
    } else if (lastSimResult && lastSimResult.ok) {
      const hasWeights = lastSimResult.weights && Object.keys(lastSimResult.weights).length >= 3;
      simStatusHtml = `
        <div class="sh-result-box">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <div>
              <strong style="color:#6ee7b7;">✅ ${esc(lastSimResult.mode.toUpperCase())} Complete</strong>
              ${lastSimResult.baselineScore ? `<span class="tag gold" style="margin-left:6px;">${esc(lastSimResult.baselineScore)}</span>` : ""}
              ${lastSimResult.engineHash ? `<span class="tag muted" style="margin-left:4px;">Engine ${esc(lastSimResult.engineHash)}</span>` : ""}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${hasWeights ? `<button type="button" class="mini-btn purple" onclick="simApplySimmedWeightsUI()">✨ Apply Simmed Weights</button>` : ""}
              ${lastSimResult.upgrades && lastSimResult.upgrades.length ? `<button type="button" class="mini-btn green" onclick="simPushResultsToRouteUI()">🗺️ Push ${lastSimResult.upgrades.length} → Route</button>` : ""}
              <button type="button" class="mini-btn" onclick="openSite('${esc(lastSimResult.resultUrl || "https://mythicsim.com/wow-forever/sim")}')">View ↗</button>
            </div>
          </div>
          ${lastSimResult.upgrades && lastSimResult.upgrades.length ? `
            <div class="sh-mini-table-wrap">
              <table class="gl-table">
                <thead><tr><th>Upgrade Item</th><th>Slot</th><th>Gain</th></tr></thead>
                <tbody>
                  ${lastSimResult.upgrades.slice(0, 12).map(u => `
                    <tr>
                      <td><a class="gl-item-link" href="#" onclick="event.preventDefault(); openSite('${u.itemId ? `https://www.wowhead.com/forever/item=${u.itemId}` : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(u.item)}`}')">${esc(u.item)}</a></td>
                      <td style="color:var(--muted);">${esc(u.slot || "—")}</td>
                      <td><span class="gl-delta-pill">${esc(u.gain)}</span></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div style="font-size:12px;color:var(--muted);">Quick Sim baseline saved to Sim History below.</div>`}
        </div>
      `;
    }

    const bagRowsHtml = bagComp.slice(0, 20).map(item => {
      const whUrl = `https://www.wowhead.com/forever/item=${item.id}`;
      const cls = !item.cached ? "uncached" : (item.delta > 0.25 ? "upgrade" : (item.delta < -0.25 ? "downgrade" : "sidegrade"));
      const deltaText = !item.cached
        ? `<span class="tag muted">Not Cached</span>`
        : `<span class="gl-ep-pill ${item.delta > 0.25 ? "up" : (item.delta < -0.25 ? "down" : "flat")}">${item.delta > 0 ? "+" : ""}${item.delta.toFixed(1)} EP</span>`;
      const trinkBadge = item.trinkHps ? `<span class="tag gold" title="DoubleZug sheet benchmark">DZ: ${item.trinkHps.hps} HPS</span>` : "";
      return `
        <tr class="sh-row-${cls}">
          <td>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <a class="gl-item-link q-${item.quality === 4 ? "epic" : (item.quality === 3 ? "rare" : "default")}" href="${whUrl}" data-wowhead="item=${item.id}&domain=forever" onclick="event.preventDefault(); openSite('${whUrl}')">${esc(item.name)}</a>
              ${item.ilvl ? `<span class="gl-ilvl-pill">i${item.ilvl}</span>` : ""}
              ${trinkBadge}
            </div>
            <div style="font-size:10.8px;color:var(--muted);">${esc(item.origin)} · vs. ${esc(item.eqName)} (${item.eqEp.toFixed(1)} EP)</div>
          </td>
          <td style="white-space:nowrap;"><span class="tag muted">${esc(item.slotLabel)}</span></td>
          <td style="white-space:nowrap;text-align:right;">${deltaText}</td>
        </tr>
      `;
    }).join("");

    let lookupResultHtml = "";
    if (quickLookupError) {
      lookupResultHtml = `<div style="font-size:11.5px;color:#fca5a5;margin-top:6px;">${esc(quickLookupError)}</div>`;
    } else if (quickLookupResult) {
      const r = quickLookupResult;
      const whUrl = `https://www.wowhead.com/forever/item=${r.id}`;
      lookupResultHtml = `
        <div class="sh-lookup-res ${r.delta > 0.25 ? "up" : ""}">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
            <a class="gl-item-link" href="${whUrl}" data-wowhead="item=${r.id}&domain=forever" onclick="event.preventDefault(); openSite('${whUrl}')">${esc(r.name)}</a>
            ${r.ilvl ? `<span class="gl-ilvl-pill">i${r.ilvl}</span>` : ""}
            <span class="tag muted">${esc(r.slotLabel || "Gear")}</span>
            <span class="gl-ep-pill ${r.delta > 0.25 ? "up" : (r.delta < -0.25 ? "down" : "flat")}">${r.delta > 0 ? "+" : ""}${r.delta.toFixed(1)} EP</span>
            ${r.trinkHps ? `<span class="tag gold">DZ: ${r.trinkHps.hps} HPS</span>` : ""}
          </div>
          <div style="font-size:11px;color:var(--muted);margin-top:3px;">Score: <strong>${r.candEp.toFixed(1)} EP</strong> vs equipped <strong>${esc(r.eqName)}</strong> (${r.eqEp.toFixed(1)} EP)</div>
        </div>
      `;
    }

    const histHtml = history.length ? `
      <div class="sh-history-list">
        ${history.slice(0, 6).map(h => `
          <div class="sh-hist-row">
            <span class="tag muted">${esc(new Date(h.ranAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</span>
            <span class="tag shadow">${esc((h.mode || "quick").toUpperCase())}</span>
            <strong style="color:#fff;">${esc(h.baselineScore || (h.upgradeCount + " upgrade(s)"))}</strong>
            ${h.topUpgrade ? `<span style="color:#6ee7b7;font-size:11.5px;">Top: ${esc(h.topUpgrade)}</span>` : ""}
            ${h.engineHash ? `<span style="color:var(--muted);font-size:10.5px;margin-left:auto;">${esc(h.engineHash)}</span>` : ""}
          </div>
        `).join("")}
      </div>
    ` : `<div style="font-size:11.8px;color:var(--muted);">No automated sim runs recorded yet for this character.</div>`;

    mount.innerHTML = `
      <div class="card" style="margin-bottom:14px;">
        <div class="card-head">
          <h2>⚡ Auto-Sim Runner <span class="tag shadow">Offscreen MythicSim</span></h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span class="tag ${exportInfo.source === "override" ? "green" : "muted"}" title="Source of character export JSON">${exportInfo.source === "override" ? "Using Custom /msim Export" : "Using Synced Addon Gear"}</span>
            <button type="button" class="mini-btn" onclick="simToggleOverrideBox()">${showOverrideBox ? "▾ Hide /msim Box" : "📋 /msim Override"}</button>
            <button type="button" class="mini-btn gold" onclick="openSite('https://mythicsim.com/wow-forever/sim')">Open MythicSim ↗</button>
          </div>
        </div>
        <div class="card-body">
          <div class="sh-run-bar">
            <button type="button" class="bar-btn gold" ${simRunning ? "disabled" : ""} onclick="simRunAutoUI('quick')">⚡ Run Quick Sim (Equipped)</button>
            <button type="button" class="bar-btn accent" ${simRunning ? "disabled" : ""} onclick="simRunAutoUI('bestgear')">🎯 Run Best Gear (Bags)</button>
            <button type="button" class="bar-btn green" ${simRunning ? "disabled" : ""} onclick="simRunAutoUI('droptimizer')">🗺️ Run Droptimizer</button>
            <button type="button" class="bar-btn" onclick="if(typeof pullRouteFromMythicSimTab==='function') { gpSelectSubTab('route'); pullRouteFromMythicSimTab(); }">Pull Open Tab → Route</button>
          </div>
          ${showOverrideBox ? `
            <div class="sh-override-box">
              <div style="font-size:11.3px;color:var(--muted);margin-bottom:4px;">Paste your exact in-game <code>/msim</code> JSON export for exact talents, buffs &amp; bag slots (saved per character; clear to auto-use synced Hub gear).</div>
              <textarea id="simOverrideTextarea" rows="4" placeholder='{"name":"...","gear":{"items":[...]}}' oninput="simSaveOverrideJson(this.value)">${esc(overrideVal)}</textarea>
            </div>
          ` : ""}
          ${simStatusHtml}
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="card-head">
          <h2>⚖️ Local Stat-Weight Scorer <span class="tag gold">${totalEp.toFixed(1)} Equipped EP</span></h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <select class="sh-prof-select" onchange="simSelectProfileUI(this.value)">${profileOptions}</select>
            <button type="button" class="mini-btn accent" onclick="simToggleEditor()">${showEditor ? "▾ Done Editing" : "✏️ Edit Weights"}</button>
            <button type="button" class="mini-btn" onclick="simCreateNewProfileUI()">+ Profile</button>
            ${getActiveClassLow().includes("priest") ? `<button type="button" class="mini-btn gold" onclick="simToggleTrinketRef()">🏆 DZ Trinkets</button>` : ""}
          </div>
        </div>
        <div class="card-body">
          ${editorHtml}
          ${trinketRefHtml}

          <div class="sh-caps-row">
            <div class="sh-cap-card ${hitCapRating === 0 ? "na" : (hitAtCap ? "ok" : "warn")}">
              <div class="sh-cap-head">
                <span>Hit Rating (Unified)</span>
                <strong>${hitCapRating === 0 ? "Not Needed (Healer)" : `${hitTotalRating} / ${hitCapRating} ${hitAtCap ? "✓ AT CAP" : `(Need +${hitCapRating - hitTotalRating})`}`}</strong>
              </div>
              ${hitCapRating > 0 ? `
                <div class="sh-prog-track"><div class="sh-prog-fill ${hitAtCap ? "green" : ""}" style="width:${hitPct}%;"></div></div>
                <small style="color:var(--muted);">Gear: ${hitGearRating} + Talents: ${hitTalentRating} (${prof.talentHitPct || 0}%)</small>
              ` : ""}
            </div>
            ${expCapRating > 0 ? `
              <div class="sh-cap-card ${expRating >= expCapRating ? "ok" : "warn"}">
                <div class="sh-cap-head">
                  <span>Expertise Rating</span>
                  <strong>${expRating} / ${expCapRating} ${expRating >= expCapRating ? "✓ AT CAP" : `(Need +${expCapRating - expRating})`}</strong>
                </div>
                <div class="sh-prog-track"><div class="sh-prog-fill ${expRating >= expCapRating ? "green" : ""}" style="width:${expPct}%;"></div></div>
              </div>
            ` : ""}
          </div>

          <div class="sh-stat-pills-row">${statPills || `<span style="color:var(--muted);font-size:11.8px;">No cached tooltip stats yet — click <strong>↻ Resolve Missing Cache</strong> below to populate.</span>`}</div>

          <div class="sh-lookup-bar">
            <input type="text" id="simQuickItemInput" value="${esc(quickLookupQuery)}" placeholder="🔍 Score any Wowhead Forever item URL or ID (e.g. 272439 Serenity Field)..." onkeydown="if(event.key==='Enter') simLookupItemUI()" />
            <button type="button" class="mini-btn accent" onclick="simLookupItemUI()">Score vs Equipped</button>
            ${(eqData.uncached > 0 || uncachedPool > 0) ? `<button type="button" class="mini-btn gold" onclick="simResolveAllGearCacheUI()">↻ Cache ${eqData.uncached + uncachedPool} Item(s)</button>` : ""}
          </div>
          ${lookupResultHtml}
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="card-head">
          <h2>🎒 Bag &amp; Bank Upgrade Check <span class="tag ${upgradesCount > 0 ? "green" : "muted"}">${upgradesCount} Upgrade${upgradesCount === 1 ? "" : "s"} Found</span></h2>
          <button type="button" class="mini-btn" onclick="simRefreshCacheAndRenderUI()">↻ Refresh Scores</button>
        </div>
        ${bagComp.length ? `
          <table class="gl-table">
            <thead><tr><th>Item (Bags &amp; Bank)</th><th style="width:95px;">Slot</th><th style="width:120px;text-align:right;">EP Delta</th></tr></thead>
            <tbody>${bagRowsHtml}</tbody>
          </table>
        ` : `<div class="card-body" style="color:var(--muted);font-size:12px;">No non-equipped bag or bank gear items synced yet — open your bank once with <code>WoWForeverHubSync v2.5.1</code> and <code>/reload</code>!</div>`}
      </div>

      <div class="card">
        <div class="card-head">
          <h2>🕒 Sim History</h2>
          ${history.length ? `<button type="button" class="mini-btn danger" onclick="simClearHistoryUI()">Clear</button>` : ""}
        </div>
        <div class="card-body">${histHtml}</div>
      </div>
    `;

    try {
      if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") window.$WowheadPower.refreshLinks();
    } catch (_) {}
  };

  window.simSelectProfileUI = id => {
    if (typeof state === "object" && state) {
      if (!state.activeWeightProfileByChar) state.activeWeightProfileByChar = {};
      state.activeWeightProfileByChar[getActiveCharKey()] = id;
      persist();
    }
    window.renderSimHubPane();
    if (typeof renderGearListsTab === "function") renderGearListsTab();
  };

  window.simToggleEditor = () => { showEditor = !showEditor; window.renderSimHubPane(); };
  window.simToggleTrinketRef = () => { showTrinketRef = !showTrinketRef; window.renderSimHubPane(); };
  window.simToggleOverrideBox = () => { showOverrideBox = !showOverrideBox; window.renderSimHubPane(); };
  window.simClearStatusUI = () => { lastSimError = null; lastSimResult = null; window.renderSimHubPane(); };

  window.simSaveOverrideJson = val => {
    if (typeof state !== "object" || !state) return;
    if (!state.simOverrideJsonByChar) state.simOverrideJsonByChar = {};
    state.simOverrideJsonByChar[getActiveCharKey()] = String(val || "");
    persist();
  };

  window.simUpdateProfileMeta = (field, val) => {
    const prof = getActiveProfile();
    prof[field] = val;
    saveProfileObj(prof);
    window.renderSimHubPane();
    if (typeof renderGearListsTab === "function") renderGearListsTab();
  };

  window.simUpdateWeight = (key, val) => {
    const prof = getActiveProfile();
    prof.weights[key] = Math.max(0, Number(val) || 0);
    saveProfileObj(prof);
    window.renderSimHubPane();
    if (typeof renderGearListsTab === "function") renderGearListsTab();
  };

  window.simResetProfileUI = () => {
    const prof = getActiveProfile();
    if (!DEFAULT_PROFILES[prof.id]) return;
    if (state && state.statWeightProfiles) delete state.statWeightProfiles[prof.id];
    persist();
    notify(`Reset "${prof.name}" to verified default!`);
    window.renderSimHubPane();
    if (typeof renderGearListsTab === "function") renderGearListsTab();
  };

  window.simDuplicateProfileUI = () => {
    const prof = getActiveProfile();
    const id = "custom_" + Date.now();
    const copy = { ...prof, id, name: `${prof.name} (Custom)`, sourceNote: "Custom edited profile", weights: makeWeights(prof.weights) };
    saveProfileObj(copy);
    if (!state.activeWeightProfileByChar) state.activeWeightProfileByChar = {};
    state.activeWeightProfileByChar[getActiveCharKey()] = id;
    showEditor = true;
    persist();
    notify(`Duplicated as "${copy.name}"!`);
    window.renderSimHubPane();
  };

  window.simCreateNewProfileUI = () => {
    const id = "custom_" + Date.now();
    const p = {
      id,
      name: `Custom Profile (${(state && state.character && state.character.name) || "Alt"})`,
      sourceNote: "User-created profile",
      classHint: "",
      specRole: "holy",
      epRef: "sp",
      hitCapPct: 0,
      talentHitPct: 0,
      expCapPct: 0,
      capAware: true,
      weights: EMPTY_WEIGHTS()
    };
    saveProfileObj(p);
    if (!state.activeWeightProfileByChar) state.activeWeightProfileByChar = {};
    state.activeWeightProfileByChar[getActiveCharKey()] = id;
    showEditor = true;
    persist();
    notify("Created custom profile — edit weights or Import Pawn!");
    window.renderSimHubPane();
  };

  window.simDeleteProfileUI = () => {
    const prof = getActiveProfile();
    if (DEFAULT_PROFILES[prof.id]) { notify("Built-in profiles can't be deleted (use Reset Default)."); return; }
    if (state && state.statWeightProfiles) delete state.statWeightProfiles[prof.id];
    if (state && state.activeWeightProfileByChar) delete state.activeWeightProfileByChar[getActiveCharKey()];
    persist();
    notify(`Deleted "${prof.name}".`);
    window.renderSimHubPane();
  };

  window.simExportPawnUI = () => {
    const prof = getActiveProfile();
    const str = exportProfileAsPawn(prof);
    if (window.wowHub && typeof window.wowHub.copyText === "function") {
      window.wowHub.copyText(str);
      notify(`📋 Copied Pawn string for "${prof.name}"!`);
    }
  };

  window.simImportPawnUI = () => {
    let modal = document.getElementById("simPawnModal");
    if (!modal) {
      const wrap = document.createElement("div");
      wrap.innerHTML = `
        <div class="modal-backdrop" id="simPawnModal">
          <div class="modal">
            <div class="modal-head">
              <h3>📥 Import Pawn String</h3>
              <button type="button" class="mini-btn danger" onclick="closeAllModals()">✕</button>
            </div>
            <div class="modal-body">
              <div style="font-size:12px;color:var(--muted);">Paste a Pawn string like <code>( Pawn: v1: "My Holy": Healing=1.00, Mp5=2.08, Spirit=1.53 )</code>:</div>
              <textarea id="simPawnInput" rows="4" placeholder='( Pawn: v1: "Holy": Healing=1.00, Mp5=2.08, Spirit=1.53, Intellect=0.84, CritRating=0.74 )'></textarea>
            </div>
            <div class="modal-foot">
              <button type="button" class="bar-btn" onclick="closeAllModals()">Cancel</button>
              <button type="button" class="bar-btn green" onclick="simConfirmImportPawnUI()">Import &amp; Apply</button>
            </div>
          </div>
        </div>
      `;
      modal = wrap.firstElementChild;
      document.body.appendChild(modal);
    }
    const ta = document.getElementById("simPawnInput");
    if (ta) ta.value = "";
    if (typeof openModal === "function") openModal("simPawnModal");
  };

  window.simConfirmImportPawnUI = () => {
    const raw = (document.getElementById("simPawnInput")?.value || "").trim();
    const parsed = parsePawnString(raw);
    if (!parsed) { notify('Could not parse Pawn string — expected ( Pawn: v1: "Name": Stat=Val, ... ).'); return; }
    const id = "custom_" + Date.now();
    saveProfileObj({
      id,
      name: parsed.name,
      sourceNote: `Imported Pawn (${parsed.hits} stats)`,
      hitCapPct: 0,
      talentHitPct: 0,
      expCapPct: 0,
      capAware: true,
      weights: parsed.weights
    });
    if (!state.activeWeightProfileByChar) state.activeWeightProfileByChar = {};
    state.activeWeightProfileByChar[getActiveCharKey()] = id;
    if (typeof closeAllModals === "function") closeAllModals();
    showEditor = true;
    notify(`✅ Imported "${parsed.name}" (${parsed.hits} weights)!`);
    window.renderSimHubPane();
    if (typeof renderGearListsTab === "function") renderGearListsTab();
  };

  window.simLookupItemUI = async () => {
    const inp = document.getElementById("simQuickItemInput");
    quickLookupQuery = (inp ? inp.value : "").trim();
    quickLookupError = "";
    quickLookupResult = null;
    const m = quickLookupQuery.match(/item=(\d{2,7})|\b(\d{2,7})\b/i);
    if (!m) {
      quickLookupError = "Enter a numeric Wowhead Forever item ID or URL (e.g. 272439).";
      window.renderSimHubPane();
      return;
    }
    const id = Number(m[1] || m[2]);
    if (window.wowHub && typeof window.wowHub.getCachedItem === "function") {
      const res = await window.wowHub.getCachedItem(id, "", true);
      if (!res || !res.ok || !res.item || !res.item.name) {
        quickLookupError = `Could not resolve Item #${id} from Wowhead Forever DB.`;
        window.renderSimHubPane();
        return;
      }
      cacheItemsMap[String(id)] = res.item;
    }
    const prof = getActiveProfile();
    const eqData = computeEquippedTotals();
    const effW = getEffectiveWeights(prof, eqData.totals);
    const info = getItemStatsFromCache({ id });
    const slotKey = mapItemSlotToKey(info.slot, "");
    let cmpSlot = slotKey;
    if (slotKey === "ring") {
      cmpSlot = (eqData.bySlot.ring1 ? scoreStatsObj(eqData.bySlot.ring1.stats, effW) : 0) <= (eqData.bySlot.ring2 ? scoreStatsObj(eqData.bySlot.ring2.stats, effW) : 0) ? "ring1" : "ring2";
    } else if (slotKey === "trinket") {
      cmpSlot = (eqData.bySlot.trinket1 ? scoreStatsObj(eqData.bySlot.trinket1.stats, effW) : 0) <= (eqData.bySlot.trinket2 ? scoreStatsObj(eqData.bySlot.trinket2.stats, effW) : 0) ? "trinket1" : "trinket2";
    }
    const cmpInfo = cmpSlot ? eqData.bySlot[cmpSlot] : null;
    const candEp = scoreStatsObj(info.stats, effW);
    const eqEp = cmpInfo ? scoreStatsObj(cmpInfo.stats, effW) : 0;
    quickLookupResult = {
      id,
      name: info.name,
      ilvl: info.ilvl,
      slotLabel: cmpSlot ? cmpSlot.toUpperCase() : info.slot,
      candEp,
      eqName: (cmpInfo && cmpInfo.name) || "Empty",
      eqEp,
      delta: candEp - eqEp,
      trinkHps: slotKey === "trinket" ? lookupTrinketHpsRef(info.name) : null
    };
    window.renderSimHubPane();
  };

  window.simResolveAllGearCacheUI = async () => {
    const ch = (typeof state === "object" && state && state.character) || {};
    const entries = [];
    const seen = new Set();
    const push = it => { if (it && it.id && !seen.has(Number(it.id))) { seen.add(Number(it.id)); entries.push({ id: Number(it.id), enchantId: it.enchantId || "" }); } };
    Object.values((ch.loadouts && ch.loadouts[ch.activeLoadout || "holy"]) || {}).forEach(push);
    (ch.bagItems || []).forEach(push);
    (ch.bankItems || []).forEach(push);
    if (!entries.length) return;
    notify(`⏳ Resolving ${entries.length} item tooltip(s) from Forever DB...`);
    if (window.wowHub && typeof window.wowHub.resolveItems === "function") {
      await window.wowHub.resolveItems(entries, false);
      await loadLocalCache(true);
      notify(`✅ Cached ${entries.length} item(s) — scores updated!`);
      window.renderSimHubPane();
      if (typeof renderGearListsTab === "function") renderGearListsTab();
    }
  };

  window.simRefreshCacheAndRenderUI = async () => {
    await loadLocalCache(true);
    window.renderSimHubPane();
    notify("↻ Reloaded local EP scores!");
  };

  window.simRunAutoUI = async mode => {
    if (simRunning) return;
    if (!window.wowHub || typeof window.wowHub.runMythicSimAuto !== "function") {
      notify("Auto-Sim IPC unavailable — restart app after patching.");
      return;
    }
    const { json } = buildDefaultSimExportJson();
    simRunning = true;
    lastSimError = null;
    lastSimResult = null;
    simProgress = { stage: "Launching runner...", pct: 5, detail: `Preparing ${mode}` };
    window.renderSimHubPane();

    try {
      const res = await window.wowHub.runMythicSimAuto({ mode, exportJson: json });
      if (res && res.ok) {
        lastSimResult = res;
        pushSimHistory({
          ranAt: res.ranAt || Date.now(),
          mode: res.mode,
          baselineScore: res.baselineScore || "",
          upgradeCount: (res.upgrades || []).length,
          topUpgrade: res.upgrades && res.upgrades[0] ? `${res.upgrades[0].item} (${res.upgrades[0].gain})` : "",
          engineHash: res.engineHash || ""
        });
        notify(`✅ MythicSim ${mode} finished${res.baselineScore ? `: ${res.baselineScore}` : "!"}`);
      } else if (res && res.cancelled) {
        notify("Sim cancelled.");
      } else {
        lastSimError = (res && res.error) || "MythicSim automation could not complete.";
      }
    } catch (e) {
      lastSimError = e.message || String(e);
    } finally {
      simRunning = false;
      window.renderSimHubPane();
    }
  };

  window.simCancelAutoUI = async () => {
    if (window.wowHub && typeof window.wowHub.cancelMythicSimAuto === "function") {
      await window.wowHub.cancelMythicSimAuto();
    }
    simRunning = false;
    window.renderSimHubPane();
  };

  window.simApplySimmedWeightsUI = () => {
    if (!lastSimResult || !lastSimResult.weights) return;
    const prof = getActiveProfile();
    Object.entries(lastSimResult.weights).forEach(([k, v]) => {
      if (Object.prototype.hasOwnProperty.call(prof.weights, k) && !isNaN(Number(v))) {
        prof.weights[k] = Number(v);
      }
    });
    prof.sourceNote = `Updated from MythicSim run (${new Date().toLocaleDateString()}${lastSimResult.engineHash ? ` · ${lastSimResult.engineHash}` : ""})`;
    saveProfileObj(prof);
    notify(`✨ Applied simmed weights to "${prof.name}"!`);
    window.renderSimHubPane();
    if (typeof renderGearListsTab === "function") renderGearListsTab();
  };

  window.simPushResultsToRouteUI = () => {
    if (!lastSimResult || !Array.isArray(lastSimResult.upgrades) || !lastSimResult.upgrades.length) return;
    if (typeof state !== "object" || !state) return;
    if (!state.upgradeRoutes) state.upgradeRoutes = {};
    const routeKey = getActiveProfile().specRole === "shadow" ? "shadow" : "holy";
    if (!state.upgradeRoutes[routeKey]) state.upgradeRoutes[routeKey] = { updatedAt: Date.now(), steps: [], rawNotes: "", history: [] };
    const steps = state.upgradeRoutes[routeKey].steps || [];
    state.upgradeRoutes[routeKey].steps = steps;
    let added = 0;
    lastSimResult.upgrades.forEach(u => {
      if (!u || !u.item) return;
      const nn = normName(u.item);
      if (steps.some(s => (u.itemId && s.itemId && Number(s.itemId) === Number(u.itemId)) || normName(s.item) === nn)) return;
      steps.push({
        id: "simpush_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
        item: u.item,
        itemId: u.itemId || null,
        slot: u.slot || "",
        source: u.source || "MythicSim Auto-Sim",
        category: u.category || "Raid",
        gain: u.gain || "",
        priority: steps.length + 1,
        notes: "Added from Auto-Sim Runner",
        done: false
      });
      added++;
    });
    persist();
    if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
    notify(`🗺️ Pushed ${added} upgrade(s) to Pre-BiS & Route!`);
  };

  window.simClearHistoryUI = () => {
    if (state && state.simHistoryByChar) {
      state.simHistoryByChar[getActiveCharKey()] = [];
      persist();
    }
    window.renderSimHubPane();
  };

  function bootSimHub() {
    if (window.wowHub && typeof window.wowHub.onSimProgress === "function") {
      window.wowHub.onSimProgress(p => {
        simProgress = p || simProgress;
        if (simRunning && document.getElementById("gp-pane-sim")?.classList.contains("active")) {
          window.renderSimHubPane();
        }
      });
    }
    loadLocalCache(false).then(() => {
      if (document.getElementById("gp-pane-sim")?.classList.contains("active")) {
        window.renderSimHubPane();
      }
      if (typeof renderGearListsTab === "function") renderGearListsTab();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootSimHub);
  } else {
    bootSimHub();
  }
})();
