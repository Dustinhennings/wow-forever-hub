// ==============================================================================
// Modular Upgrade Route Hub & Alt Leveling Companion (v1.15.2)
// • Eliminates all hardcoded "HOLY" / "SHADOW" Priest bleed on non-Priest alts
// • Automatic Level-Based Mode (Lv 1–54 Leveling | Lv 55–60 Endgame) + Manual Toggle
// • Leveling Mode: Weak/Empty Slot Radar, Class AH Suffix Cheat Sheet,
//   1-Click Wowhead Forever Green/Blue AH Filters, Auctionator Import Copy,
//   Forever Dungeons in Range, & Budget-Aware AI Leveling Shopping List
// • Separate state.upgradeRoutes.leveling bucket so low-level AH lists stay
//   cleanly separated from Lv 60 MythicSim Droptimizer routes
// ==============================================================================
(function () {
  const LEVELING_AUTO_CUTOFF = 55;

  // ---------------------------------------------------------------------------
  // 1. Class Knowledge Base (WoW: Forever Leveling & Phase 1 Enchants)
  // ---------------------------------------------------------------------------
  const CLASS_PROFILES = {
    warrior: {
      defaultSpecs: ["Arms / Fury", "Protection"],
      armorPre40: "mail",
      armor40Plus: "plate",
      armorLabelPre40: "Mail (Plate at Lv 40)",
      armorLabel40Plus: "Plate",
      weaponPriority: true,
      weaponTypeLabel: "Slow 2H Axe / Sword / Mace",
      weaponWhPath: "weapons/two-handed-axes:two-handed-maces:two-handed-swords:polearms",
      rangedWhPath: "weapons/bows:crossbows:guns:thrown",
      statPriority: "Weapon DPS > Strength > Stamina > Agility / Spirit",
      suffixes: [
        { term: "of the Bear", stat: "Str + Sta (Best overall)" },
        { term: "of the Tiger", stat: "Agi + Str (Crit + AP)" },
        { term: "of Strength", stat: "Pure AP" },
        { term: "of Power", stat: "Attack Power" },
        { term: "of the Boar", stat: "Str + Spi (Less downtime)" },
        { term: "of Stamina", stat: "Cheap HP filler" }
      ],
      tip: "Weapon DPS is 70% of Warrior leveling speed. Upgrade your slow 2H every 4–6 levels (cheap AH greens or dungeon quest weapons), grab cheap 'of the Bear' / 'of the Tiger' greens for empty/lagging armor slots, and save gold before Lv 40 (mount + Plate).",
      levelingEnchants: {
        mainhand: { name: "Enchant Weapon - Lesser Striking (or Fiery Weapon)", gain: "+Weapon Dmg / Proc", notes: "Huge leveling speed boost on a keeper 2H you'll use 6+ levels" },
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Best leveling QoL enchant in the game — apply on any solid boots" },
        wrist: { name: "Enchant Bracer - Minor Strength / Stamina", gain: "+Str / +Sta", notes: "Dirt cheap leveling filler" },
        chest: { name: "Enchant Chest - Minor Stats (or Armor Kit)", gain: "+Stats / Armor", notes: "Cheap Leatherworking Armor Kit or Minor Stats" },
        hands: { name: "Light / Medium / Heavy Armor Kit (or Minor Haste)", gain: "+Armor / Haste", notes: "Cheap LW kit for survivability" },
        back: { name: "Enchant Cloak - Minor Protection / Agility", gain: "+Armor / Agi", notes: "Very cheap AH scroll" }
      },
      endgameEnchants: {
        head: { name: "Lesser Arcanum of Voracity (+8 Strength)", gain: "+8 Str", notes: "Hold for keeper helm" },
        back: { name: "Enchant Cloak - Lesser Agility (+3 Agi)", gain: "+3 Agi", notes: "Standard melee DPS cloak" },
        chest: { name: "Enchant Chest - Greater Stats (+4 All Stats)", gain: "+4 All Stats", notes: "BiS melee chest enchant" },
        wrist: { name: "Enchant Bracer - Superior Strength (+9 Str)", gain: "+9 Str", notes: "BiS melee bracer enchant" },
        hands: { name: "Enchant Gloves - Greater Strength (+7 Str) / Minor Haste", gain: "+7 Str / +1% Haste", notes: "BiS melee gloves enchant" },
        legs: { name: "Lesser Arcanum of Voracity (+8 Strength)", gain: "+8 Str", notes: "Hold for keeper legs" },
        feet: { name: "Enchant Boots - Minor Speed (or +7 Agi)", gain: "+8% Run Speed", notes: "Raid survival / uptime" },
        mainhand: { name: "Enchant Weapon - Crusader", gain: "+100 Str Proc", notes: "BiS melee weapon enchant" },
        offhand: { name: "Enchant Weapon - Crusader", gain: "+100 Str Proc", notes: "BiS dual-wield off-hand enchant" }
      }
    },
    paladin: {
      defaultSpecs: ["Retribution", "Holy / Prot"],
      armorPre40: "mail",
      armor40Plus: "plate",
      armorLabelPre40: "Mail (Plate at Lv 40)",
      armorLabel40Plus: "Plate",
      weaponPriority: true,
      weaponTypeLabel: "Slow 2H Mace / Sword / Axe",
      weaponWhPath: "weapons/two-handed-maces:two-handed-swords:two-handed-axes",
      rangedWhPath: "armor/shields",
      statPriority: "Weapon DPS > Strength > Stamina > Intellect",
      suffixes: [
        { term: "of the Bear", stat: "Str + Sta" },
        { term: "of the Gorilla", stat: "Str + Int" },
        { term: "of the Tiger", stat: "Str + Agi" },
        { term: "of Strength", stat: "Pure AP" },
        { term: "of the Eagle", stat: "Int + Sta (Holy/Prot)" }
      ],
      tip: "Slow hard-hitting 2H weapons pair best with Seal of Command / Retribution leveling. Look for cheap 'of the Bear' or 'of the Gorilla' Mail greens before 40, and keep a cheap Int/Eagle set if healing dungeons.",
      levelingEnchants: {
        mainhand: { name: "Enchant Weapon - Lesser Striking / Fiery Weapon", gain: "+Weapon Dmg", notes: "Great on a multi-level 2H weapon" },
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Massive leveling time saver" },
        wrist: { name: "Enchant Bracer - Minor Strength / Stamina", gain: "+Str / +Sta", notes: "Cheap filler enchant" },
        chest: { name: "Enchant Chest - Minor Stats", gain: "+Stats", notes: "Cheap leveling enchant" }
      }
    },
    hunter: {
      defaultSpecs: ["Beast Mastery", "Marksmanship"],
      armorPre40: "leather",
      armor40Plus: "mail",
      armorLabelPre40: "Leather (Mail at Lv 40)",
      armorLabel40Plus: "Mail",
      weaponPriority: true,
      weaponTypeLabel: "Slow Bow / Gun / Crossbow",
      weaponWhPath: "weapons/bows:crossbows:guns",
      rangedWhPath: "weapons/bows:crossbows:guns",
      statPriority: "Ranged Weapon DPS > Agility > Stamina > Intellect",
      suffixes: [
        { term: "of the Monkey", stat: "Agi + Sta (Best overall)" },
        { term: "of Agility", stat: "Pure Ranged AP + Crit" },
        { term: "of the Falcon", stat: "Agi + Int (Less drinking)" },
        { term: "of the Tiger", stat: "Agi + Str" },
        { term: "of Power", stat: "Attack Power" }
      ],
      tip: "Your ranged weapon (Bow/Gun/Crossbow) + a cheap Engineering Scope is the biggest upgrade while leveling. Fill armor cheaply with 'of the Monkey' or 'of the Falcon' Leather (pre-40) / Mail (40+).",
      levelingEnchants: {
        ranged: { name: "Crude / Standard / Accurate Scope", gain: "+Ranged Dmg", notes: "Cheap Engineering scope — apply on every new Bow/Gun" },
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Stacks nicely with kiting before Cheetah" },
        back: { name: "Enchant Cloak - Minor Agility", gain: "+Agi", notes: "Cheap AH enchant" },
        wrist: { name: "Enchant Bracer - Minor Agility / Stamina", gain: "+Agi / +Sta", notes: "Cheap leveling filler" }
      }
    },
    rogue: {
      defaultSpecs: ["Combat", "Assassination / Sub"],
      armorPre40: "leather",
      armor40Plus: "leather",
      armorLabelPre40: "Leather",
      armorLabel40Plus: "Leather",
      weaponPriority: true,
      weaponTypeLabel: "Slow Main-Hand Sword/Mace + Fast Off-Hand",
      weaponWhPath: "weapons/one-handed-swords:one-handed-maces:daggers:fist-weapons",
      rangedWhPath: "weapons/bows:crossbows:guns:thrown",
      statPriority: "Main-Hand Weapon Damage > Agility > Strength > Stamina",
      suffixes: [
        { term: "of the Monkey", stat: "Agi + Sta (Best overall)" },
        { term: "of the Tiger", stat: "Agi + Str (Highest DPS)" },
        { term: "of Agility", stat: "AP + Crit + Dodge" },
        { term: "of Power", stat: "Attack Power" }
      ],
      tip: "Always prioritize a high top-end damage Main-Hand weapon (slow Sword/Mace for Combat) above everything else. Fill armor cheaply with 'of the Monkey' and 'of the Tiger' Leather greens.",
      levelingEnchants: {
        mainhand: { name: "Enchant Weapon - Lesser Striking / Fiery Weapon", gain: "+Weapon Dmg", notes: "Huge boost on a keeper main-hand sword/mace" },
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Faster questing & stealth movement" },
        wrist: { name: "Enchant Bracer - Minor Agility", gain: "+Agi", notes: "Cheap leveling enchant" }
      }
    },
    priest: {
      defaultSpecs: ["Holy", "Shadow"],
      armorPre40: "cloth",
      armor40Plus: "cloth",
      armorLabelPre40: "Cloth",
      armorLabel40Plus: "Cloth",
      weaponPriority: true,
      weaponTypeLabel: "High-DPS Wand + Spirit/Int Staff",
      weaponWhPath: "weapons/wands:staves:one-handed-maces",
      rangedWhPath: "weapons/wands",
      statPriority: "Wand DPS > Spirit > Intellect > Spell/Shadow Power > Stamina",
      suffixes: [
        { term: "of the Owl", stat: "Int + Spi (Best leveling)" },
        { term: "of Spirit", stat: "Spirit Tap synergy" },
        { term: "of the Eagle", stat: "Int + Sta (Dungeon safe)" },
        { term: "of Shadow Wrath", stat: "+Shadow Spell Dmg" },
        { term: "of Healing", stat: "+Healing (Dungeon heals)" }
      ],
      tip: "A current-level Wand (Lesser/Greater Magic Wand early, then AH/quest upgrades every 6–8 levels) plus Spirit Tap + 'of the Owl' Cloth greens means zero downtime while leveling.",
      levelingEnchants: {
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Best leveling enchant for zero-mobility clothies" },
        wrist: { name: "Enchant Bracer - Minor Spirit / Intellect", gain: "+Spi / +Int", notes: "Cheap leveling filler" },
        chest: { name: "Enchant Chest - Lesser Mana / Minor Stats", gain: "+Mana / Stats", notes: "Cheap leveling filler" }
      }
    },
    mage: {
      defaultSpecs: ["Frost", "Fire / Arcane"],
      armorPre40: "cloth",
      armor40Plus: "cloth",
      armorLabelPre40: "Cloth",
      armorLabel40Plus: "Cloth",
      weaponPriority: false,
      weaponTypeLabel: "Int/Sta Staff & Wand",
      weaponWhPath: "weapons/staves:wands:one-handed-swords",
      rangedWhPath: "weapons/wands",
      statPriority: "Intellect > Stamina > Spell/Frost Power > Spirit",
      suffixes: [
        { term: "of the Eagle", stat: "Int + Sta (Best AoE/solo)" },
        { term: "of the Owl", stat: "Int + Spi (Single target)" },
        { term: "of Frozen Wrath", stat: "+Frost Spell Dmg" },
        { term: "of Intellect", stat: "Pure Mana + Crit" }
      ],
      tip: "Look for cheap 'of the Eagle' (Int/Sta) greens for bigger mana pools and AoE pull safety, or 'of Frozen Wrath' for crisp single-target kills. Keep your Wand reasonably current for finishers.",
      levelingEnchants: {
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Huge for kiting & travel before Lv 40 mount" },
        wrist: { name: "Enchant Bracer - Minor Intellect / Stamina", gain: "+Int / +Sta", notes: "Cheap leveling filler" },
        chest: { name: "Enchant Chest - Lesser Mana", gain: "+Mana", notes: "Cheap leveling filler" }
      }
    },
    warlock: {
      defaultSpecs: ["Affliction", "Demonology / Destro"],
      armorPre40: "cloth",
      armor40Plus: "cloth",
      armorLabelPre40: "Cloth",
      armorLabel40Plus: "Cloth",
      weaponPriority: false,
      weaponTypeLabel: "Wand + Sta/Int/Shadow Staff",
      weaponWhPath: "weapons/wands:staves:one-handed-swords",
      rangedWhPath: "weapons/wands",
      statPriority: "Stamina > Shadow/Spell Power > Intellect > Spirit",
      suffixes: [
        { term: "of the Eagle", stat: "Int + Sta (Life Tap fuel)" },
        { term: "of Shadow Wrath", stat: "+Shadow Spell Dmg (Huge)" },
        { term: "of Stamina", stat: "Pure HP / Life Tap" },
        { term: "of the Owl", stat: "Int + Spi" }
      ],
      tip: "Stamina fuels Life Tap and Shadow Wrath scales all your DoTs + Drain Life. Grab cheap 'of the Eagle' and 'of Shadow Wrath' Cloth greens plus a decent Wand.",
      levelingEnchants: {
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Huge mobility boost while leveling" },
        wrist: { name: "Enchant Bracer - Minor Stamina", gain: "+Sta", notes: "Cheap Life Tap fuel" },
        chest: { name: "Enchant Chest - Minor Health", gain: "+HP", notes: "Cheap leveling filler" }
      }
    },
    shaman: {
      defaultSpecs: ["Enhancement", "Elemental / Resto"],
      armorPre40: "leather",
      armor40Plus: "mail",
      armorLabelPre40: "Leather (Mail at Lv 40)",
      armorLabel40Plus: "Mail",
      weaponPriority: true,
      weaponTypeLabel: "Slow 2H or Fast 1H + Shield",
      weaponWhPath: "weapons/two-handed-axes:two-handed-maces:one-handed-axes:one-handed-maces:staves",
      rangedWhPath: "armor/shields",
      statPriority: "Weapon DPS > Strength / Agility > Intellect > Stamina",
      suffixes: [
        { term: "of the Bear", stat: "Str + Sta (Enhance)" },
        { term: "of the Monkey", stat: "Agi + Sta (Enhance)" },
        { term: "of the Gorilla", stat: "Str + Int (Hybrid)" },
        { term: "of the Eagle", stat: "Int + Sta (Ele/Resto)" },
        { term: "of the Owl", stat: "Int + Spi (Caster/Heals)" }
      ],
      tip: "For Enhancement, keep your weapon current and grab cheap 'of the Bear' / 'of the Monkey' Leather (pre-40) or Mail (40+). Keep a few 'of the Eagle'/'of the Owl' pieces if healing dungeons.",
      levelingEnchants: {
        mainhand: { name: "Enchant Weapon - Lesser Striking / Fiery Weapon", gain: "+Weapon Dmg", notes: "Stacks with Rockbiter / Windfury" },
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Great indoor & combat movement" },
        wrist: { name: "Enchant Bracer - Minor Strength / Stamina", gain: "+Str / +Sta", notes: "Cheap leveling filler" }
      }
    },
    druid: {
      defaultSpecs: ["Feral", "Balance / Resto"],
      armorPre40: "leather",
      armor40Plus: "leather",
      armorLabelPre40: "Leather",
      armorLabel40Plus: "Leather",
      weaponPriority: false,
      weaponTypeLabel: "High-Stat Staff / Mace (Feral ignores weapon DPS)",
      weaponWhPath: "weapons/staves:two-handed-maces:one-handed-maces",
      rangedWhPath: "weapons/staves",
      statPriority: "Strength / Agility > Stamina > Spirit (Weapon = pure stat stick for Feral!)",
      suffixes: [
        { term: "of the Bear", stat: "Str + Sta (Feral BiS)" },
        { term: "of the Tiger", stat: "Str + Agi (Cat DPS)" },
        { term: "of the Monkey", stat: "Agi + Sta (Dodge + Crit)" },
        { term: "of the Owl", stat: "Int + Spi (Heals/Balance)" },
        { term: "of the Eagle", stat: "Int + Sta (Dungeon heals)" }
      ],
      tip: "Feral Druids ignore raw weapon DPS—look for high Strength/Agility/Stamina stat sticks instead! Cheap 'of the Bear' and 'of the Tiger' Leather greens carry all the way to 60.",
      levelingEnchants: {
        feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Works in caster/bear form before Feral Swiftness" },
        wrist: { name: "Enchant Bracer - Minor Strength / Agility", gain: "+Str / +Agi", notes: "Cheap leveling filler" },
        chest: { name: "Enchant Chest - Minor Stats", gain: "+Stats", notes: "Cheap leveling filler" }
      }
    }
  };

  // Verified WoW: Forever Dungeons & Level Ranges (ForeverChanges.pro)
  const FOREVER_DUNGEONS = [
    { name: "Hall of Thanes", min: 13, max: 18, faction: "Alliance", foreverNew: true, zone: "Dun Morogh / Loch Modan" },
    { name: "Ragefire Chasm", min: 13, max: 18, faction: "Horde", foreverNew: false, zone: "Orgrimmar" },
    { name: "Ruins of Lordaeron", min: 15, max: 20, faction: "Horde", foreverNew: true, zone: "Tirisfal Glades" },
    { name: "Wailing Caverns", min: 17, max: 24, faction: "Both", foreverNew: false, zone: "The Barrens" },
    { name: "The Deadmines", min: 17, max: 26, faction: "Alliance", foreverNew: false, zone: "Westfall" },
    { name: "Shadowfang Keep", min: 22, max: 30, faction: "Both", foreverNew: false, zone: "Silverpine Forest" },
    { name: "Blackfathom Deeps", min: 24, max: 32, faction: "Both", foreverNew: false, zone: "Ashenvale" },
    { name: "The Stockade", min: 24, max: 32, faction: "Alliance", foreverNew: false, zone: "Stormwind City" },
    { name: "Excavation Site: Wetlands", min: 26, max: 31, faction: "Both", foreverNew: true, zone: "Wetlands" },
    { name: "City of Dalaran", min: 28, max: 33, faction: "Both", foreverNew: true, zone: "Alterac Mountains" },
    { name: "Gnomeregan", min: 29, max: 38, faction: "Alliance", foreverNew: false, zone: "Dun Morogh" },
    { name: "Razorfen Kraul", min: 29, max: 38, faction: "Both", foreverNew: false, zone: "The Barrens" },
    { name: "SM Graveyard", min: 30, max: 38, faction: "Both", foreverNew: false, zone: "Tirisfal Glades" },
    { name: "SM Library", min: 33, max: 41, faction: "Both", foreverNew: false, zone: "Tirisfal Glades" },
    { name: "The Drowned City", min: 35, max: 40, faction: "Both", foreverNew: true, zone: "Stranglethorn Vale" },
    { name: "SM Armory", min: 36, max: 44, faction: "Both", foreverNew: false, zone: "Tirisfal Glades" },
    { name: "Razorfen Downs", min: 37, max: 46, faction: "Both", foreverNew: false, zone: "The Barrens" },
    { name: "SM Cathedral", min: 38, max: 46, faction: "Both", foreverNew: false, zone: "Tirisfal Glades" },
    { name: "Krol'dok Stronghold", min: 40, max: 45, faction: "Both", foreverNew: true, zone: "Mid-40s Forever" },
    { name: "Uldaman", min: 41, max: 51, faction: "Both", foreverNew: false, zone: "Badlands" },
    { name: "Zul'Farrak", min: 44, max: 54, faction: "Both", foreverNew: false, zone: "Tanaris" },
    { name: "Maraudon", min: 46, max: 55, faction: "Both", foreverNew: false, zone: "Desolace" },
    { name: "Alcaz Prison", min: 48, max: 53, faction: "Both", foreverNew: true, zone: "Dustwallow Marsh" },
    { name: "Sunken Temple", min: 50, max: 60, faction: "Both", foreverNew: false, zone: "Swamp of Sorrows" },
    { name: "Blackrock Depths", min: 52, max: 60, faction: "Both", foreverNew: false, zone: "Blackrock Mountain" },
    { name: "Dire Maul East", min: 54, max: 60, faction: "Both", foreverNew: false, zone: "Feralas" },
    { name: "Blackmaw Hold", min: 55, max: 60, faction: "Both", foreverNew: true, zone: "Azshara" }
  ];

  const BUDGET_OPTIONS = [
    { id: "frugal", label: "Budget: Frugal (≤ 5g)", desc: "Ultra-cheap AH greens under 1g each, quest gear & dungeon drops (≤ 5g total)" },
    { id: "normal", label: "Budget: Normal (≤ 15g)", desc: "Good-value AH greens & affordable BoEs around 1–3g per slot (≤ 15g total)" },
    { id: "comfortable", label: "Budget: Funded (≤ 50g)", desc: "Strong BoE greens/blues, key crafted items & useful leveling enchants (≤ 50g total)" },
    { id: "twink", label: "Budget: Twink (50g+)", desc: "Best-in-bracket BoE blues, BiS crafted weapons & Fiery/Speed enchants" }
  ];

  // Wowhead Forever slot numeric IDs for direct filtered AH browsing
  const WOWHEAD_SLOT_ID = {
    head: 1,
    neck: 2,
    shoulder: 3,
    chest: 5,
    waist: 6,
    legs: 7,
    feet: 8,
    wrist: 9,
    hands: 10,
    ring1: 11,
    ring2: 11,
    trinket1: 12,
    trinket2: 12,
    back: 16
  };

  // Approximate level where a slot starts being realistic to fill on AH / quests
  const SLOT_MIN_LEVEL = {
    mainhand: 1,
    chest: 1,
    legs: 1,
    feet: 1,
    hands: 1,
    waist: 1,
    wrist: 1,
    back: 5,
    ranged: 5,
    offhand: 5,
    shoulder: 15,
    ring1: 14,
    ring2: 18,
    neck: 16,
    head: 20,
    trinket1: 28,
    trinket2: 35
  };

  // ---------------------------------------------------------------------------
  // 2. Character / Class / Spec / Mode Introspection Helpers
  // ---------------------------------------------------------------------------
  function getActiveClassKey() {
    const am = (typeof state === "object" && state && state.altMeta) || {};
    const c = (typeof state === "object" && state && state.character) || {};
    const raw = String(am.className || c.raceClass || "Priest").toLowerCase();
    for (const k of Object.keys(CLASS_PROFILES)) {
      if (raw.includes(k)) return k;
    }
    return "priest";
  }

  function getActiveClassTitle() {
    const k = getActiveClassKey();
    return k.charAt(0).toUpperCase() + k.slice(1);
  }

  function getActiveClassProfile() {
    return CLASS_PROFILES[getActiveClassKey()] || CLASS_PROFILES.priest;
  }

  function getActiveCharLevel() {
    const am = (typeof state === "object" && state && state.altMeta) || {};
    if (am.level && Number(am.level) > 0) return Math.min(60, Math.max(1, Number(am.level)));
    const rc = String((state && state.character && state.character.raceClass) || "");
    const m = rc.match(/level\s*(\d+)/i) || rc.match(/\((\d{1,2})\)/);
    return m ? Math.min(60, Math.max(1, parseInt(m[1], 10))) : 60;
  }

  function isPriestActive() {
    return getActiveClassKey() === "priest";
  }

  function getRouteSpecDisplayName(specKey, shortForm = false) {
    if (specKey === "leveling") return shortForm ? "Leveling" : "Leveling AH & Gear";
    const isShadow = specKey === "shadow";
    const clsKey = getActiveClassKey();
    if (clsKey === "priest") {
      return isShadow ? (shortForm ? "Shadow" : "Shadow") : (shortForm ? "Holy" : "Holy");
    }

    const c = (typeof state === "object" && state && state.character) || {};
    const prof = getActiveClassProfile();

    // 1. Prefer Equipment Manager set linked to this role
    const setMeta = c.setMeta || {};
    const linked = Object.values(setMeta).find(m => m && m.role === (isShadow ? "shadow" : "holy") && m.name);
    if (linked && linked.name && !/^(holy|shadow)$/i.test(linked.name.trim())) {
      return linked.name.trim();
    }

    // 2. Next prefer real talent spec label (skip leaked "Holy" on non-Paladin/Priest)
    const tSpecs = Array.isArray(c.talentSpecs) ? c.talentSpecs : [];
    const targetIdx = isShadow ? 1 : 0;
    const spObj = tSpecs[targetIdx];
    if (spObj && spObj.label) {
      const lbl = String(spObj.label).trim();
      const badHoly = lbl.toLowerCase() === "holy" && clsKey !== "paladin";
      const genericSpec = /^spec\s*\d+$/i.test(lbl);
      if (lbl && !badHoly && !genericSpec) return lbl;
    }

    // 3. Clean class default
    if (shortForm) return isShadow ? "Off-Spec" : "Primary";
    return isShadow ? (prof.defaultSpecs[1] || "Off-Spec") : (prof.defaultSpecs[0] || "Primary");
  }

  function ensureRouteHubState() {
    if (typeof ensureUpgradeRoutesState === "function") {
      ensureUpgradeRoutesState();
    } else if (!state.upgradeRoutes) {
      state.upgradeRoutes = { activeSpec: "holy", viewMode: "ranked", holy: { steps: [], history: [] }, shadow: { steps: [], history: [] } };
    }
    const ur = state.upgradeRoutes;
    if (!ur.leveling || typeof ur.leveling !== "object") {
      ur.leveling = { updatedAt: 0, equippedScore: "", summary: "", sourceUrl: "", rawNotes: "", steps: [], history: [] };
    }
    if (!Array.isArray(ur.leveling.steps)) ur.leveling.steps = [];
    if (!Array.isArray(ur.leveling.history)) ur.leveling.history = [];
    if (typeof ur.modeOverride !== "string") ur.modeOverride = "auto";
    if (!ur.levelingBudget) ur.levelingBudget = "normal";
    return ur;
  }

  function getEffectiveRouteMode() {
    const ur = ensureRouteHubState();
    if (ur.modeOverride === "leveling") return "leveling";
    if (ur.modeOverride === "endgame") return "endgame";
    return getActiveCharLevel() < LEVELING_AUTO_CUTOFF ? "leveling" : "endgame";
  }

  function isLevelingModeActive() {
    return getEffectiveRouteMode() === "leveling";
  }

  function getCurrentBucketKey() {
    if (isLevelingModeActive()) return "leveling";
    const ur = ensureRouteHubState();
    return ur.activeSpec === "shadow" ? "shadow" : "holy";
  }

  function getPrimaryGearMapForActiveChar() {
    const c = (state && state.character) || {};
    const loadouts = c.loadouts || {};
    if (c.activeLoadout && loadouts[c.activeLoadout] && Object.keys(loadouts[c.activeLoadout]).length > 0) {
      return loadouts[c.activeLoadout];
    }
    if (typeof getLoadoutKeyForRouteRole === "function") {
      const k = getLoadoutKeyForRouteRole("holy", c);
      if (k && loadouts[k] && Object.keys(loadouts[k]).length > 0) return loadouts[k];
    }
    return loadouts.holy || {};
  }

  function detectFactionHint() {
    const am = (state && state.altMeta) || {};
    const c = (state && state.character) || {};
    const hay = `${am.race || ""} ${c.raceClass || ""}`.toLowerCase();
    if (/\b(orc|undead|tauren|troll|windshaper|horde)\b/.test(hay)) return "Horde";
    if (/\b(human|dwarf|gnome|night elf|high elf|high order|alliance)\b/.test(hay)) return "Alliance";
    return "Alliance";
  }

  // ---------------------------------------------------------------------------
  // 3. Wowhead Forever Filter URL & Auctionator Copy Builders
  // ---------------------------------------------------------------------------
  function buildWowheadAhUrl(slotId, lvl) {
    const level = Math.max(1, Math.min(60, Number(lvl) || getActiveCharLevel()));
    const minReq = Math.max(1, level - 4);
    const maxReq = Math.min(60, level + 2);
    const prof = getActiveClassProfile();
    const armorType = level >= 40 ? prof.armor40Plus : prof.armorPre40;

    if (slotId === "mainhand") {
      return `https://www.wowhead.com/forever/items/${prof.weaponWhPath}/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2:3`;
    }
    if (slotId === "ranged") {
      return `https://www.wowhead.com/forever/items/${prof.rangedWhPath}/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2:3`;
    }
    if (slotId === "offhand") {
      const ohPath = (armorType === "mail" || armorType === "plate")
        ? "armor/shields"
        : (getActiveClassKey() === "rogue" ? "weapons/one-handed-swords:daggers:one-handed-maces" : "armor/slot:23");
      return `https://www.wowhead.com/forever/items/${ohPath}/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2:3`;
    }
    if (slotId === "neck") {
      return `https://www.wowhead.com/forever/items/armor/amulets/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2:3`;
    }
    if (slotId === "ring1" || slotId === "ring2") {
      return `https://www.wowhead.com/forever/items/armor/rings/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2:3`;
    }
    if (slotId === "back") {
      return `https://www.wowhead.com/forever/items/armor/cloaks/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2:3`;
    }
    if (slotId === "trinket1" || slotId === "trinket2") {
      return `https://www.wowhead.com/forever/items/armor/trinkets/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2:3`;
    }
    if (slotId === "all_armor") {
      return `https://www.wowhead.com/forever/items/armor/${armorType}/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2`;
    }

    const whSlot = WOWHEAD_SLOT_ID[slotId];
    if (whSlot) {
      return `https://www.wowhead.com/forever/items/armor/${armorType}/slot:${whSlot}/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2:3`;
    }
    return `https://www.wowhead.com/forever/items/armor/${armorType}/min-req-level:${minReq}/max-req-level:${maxReq}/quality:2`;
  }

  window.routeHubOpenWowheadAh = function (slotId) {
    const url = buildWowheadAhUrl(slotId, getActiveCharLevel());
    if (typeof openSite === "function") openSite(url);
  };

  window.routeHubCopySuffix = function (term) {
    if (!term) return;
    if (window.wowHub && window.wowHub.copyText) {
      window.wowHub.copyText(term);
    }
    if (typeof showToast === "function") {
      showToast(`📋 Copied "${term}" — paste into AH / Auctionator search!`);
    }
  };

  const RANDOM_SUFFIX_RE = /\bof\s+(?:the\s+(?:bear|tiger|monkey|eagle|owl|whale|boar|gorilla|falcon|wolf|eluding|sun|moon)|strength|agility|stamina|intellect|spirit|power|healing|shadow\s+wrath|frozen\s+wrath|fiery\s+wrath|arcane\s+wrath|nature'?s?\s+wrath)\b/gi;

  const GENERIC_SLOT_PREFIX_RE = /^(?:(?:cheap|budget|any|green|blue|boe|ah|slow|fast|2h|1h|two-?hand(?:ed)?|one-?hand(?:ed)?|cloth|leather|mail|plate)\s+)*(?:helm|helmet|head|neck|amulet|necklace|shoulders?|pauldrons|spaulders|cloak|cape|back|chest|chestguard|tunic|robe|vest|bracers?|wrists?|gloves?|gauntlets?|belt|waist|girdle|sash|legs?|leggings?|pants|greaves|boots?|feet|rings?|trinkets?|weapons?|axe|sword|mace|staff|dagger|wand|bow|gun|crossbow|shield)\s+of\b/i;

  function singularizeConsumableName(str) {
    return String(str || "")
      .replace(/\bWeightstones\b/gi, "Weightstone")
      .replace(/\bSharpening Stones\b/gi, "Sharpening Stone")
      .replace(/\bArmor Kits\b/gi, "Armor Kit")
      .replace(/\bPotions\b/gi, "Potion")
      .replace(/\bElixirs\b/gi, "Elixir")
      .replace(/\bScrolls\b/gi, "Scroll")
      .replace(/\bBandages\b/gi, "Bandage")
      .replace(/\bScopes\b/gi, "Scope")
      .replace(/\bOils\b/gi, "Oil")
      .replace(/\bBags\b/gi, "Bag")
      .replace(/\bBombs\b/gi, "Bomb")
      .replace(/\bDynamites\b/gi, "Dynamite")
      .trim();
  }

  function extractAuctionatorTermsFromStep(rawItem) {
    let text = String(rawItem || "")
      .replace(/\([^)]*\)/g, " ")   // strip "(x2)", "(req Lv 14)", "(~1g)"
      .replace(/\[[^\]]*\]/g, " ")  // strip "[AH]"
      .replace(/["^;]/g, " ")       // strip Auctionator control chars
      .replace(/\s+/g, " ")
      .trim();
    if (!text) return [];

    // 1. If it contains "/" (e.g. "Ring of the Bear / of Strength / of the Tiger") or is a
    //    generic placeholder like "Mail Shoulders of the Bear", pull out any real suffixes instead!
    const suffixMatches = text.match(RANDOM_SUFFIX_RE) || [];
    if (text.includes("/") || (GENERIC_SLOT_PREFIX_RE.test(text) && suffixMatches.length > 0)) {
      if (suffixMatches.length > 0) {
        return suffixMatches.map(s => s.trim());
      }
      // Slash-separated real item names (e.g. "Minor Healing Potion / Lesser Healing Potion")
      return text.split(/\s*\/\s*/).map(p => singularizeConsumableName(p)).filter(p => p.length >= 3);
    }

    // 2. Split compound craft/consumable entries like "Coarse Weightstones & Medium Armor Kits"
    const parts = text.split(/\s*(?:&|\+|\band\b|,)\s*/i).filter(Boolean);
    const out = [];
    parts.forEach(part => {
      const cleaned = singularizeConsumableName(
        part.replace(/^(?:cheap|budget|any|buy|ah)\s+/i, "").trim()
      );
      if (!cleaned || cleaned.length < 3) return;
      const partSuffixes = cleaned.match(RANDOM_SUFFIX_RE) || [];
      if (GENERIC_SLOT_PREFIX_RE.test(cleaned) && partSuffixes.length > 0) {
        partSuffixes.forEach(s => out.push(s.trim()));
      } else {
        out.push(cleaned);
      }
    });
    return out;
  }

  function getAuctionatorBudgetCaps(budgetId, lvl) {
    const level = Math.max(1, Math.min(60, Number(lvl) || 1));
    if (budgetId === "frugal") {
      const armor = level < 25 ? 1 : level < 40 ? 2 : 4;
      return { armorMax: armor, weaponMax: armor * 2, includeRares: false };
    }
    if (budgetId === "comfortable") {
      const armor = level < 25 ? 8 : level < 40 ? 15 : 30;
      return { armorMax: armor, weaponMax: level < 25 ? 15 : level < 40 ? 25 : 50, includeRares: true };
    }
    if (budgetId === "twink") {
      return { armorMax: 0, weaponMax: 0, includeRares: true };
    }
    // Default: "normal"
    const armor = level < 25 ? 3 : level < 40 ? 6 : 12;
    return { armorMax: armor, weaponMax: level < 25 ? 5 : level < 40 ? 10 : 20, includeRares: false };
  }

  // Exact Auctionator semicolon schema verified from WoW: Forever client export:
  // searchTerm;itemClass;minIlvl;maxIlvl;minLevel;maxLevel;minCrafted;maxCrafted;minPriceG;maxPriceG;rarity;#;;
  function formatAuctionatorAdvancedTerm({
    term = "",
    itemClass = "",
    minLevel = 0,
    maxLevel = 0,
    maxPriceG = 0,
    rarity = ""
  }) {
    const cleanTerm = String(term || "").replace(/["^;]/g, "").replace(/\s+/g, " ").trim();
    return [
      cleanTerm,
      itemClass || "",
      "0",
      "0",
      String(minLevel || 0),
      String(maxLevel || 0),
      "0",
      "0",
      "0",
      String(maxPriceG || 0),
      rarity === "" || rarity === null || rarity === undefined ? "" : String(rarity),
      "#",
      "",
      ""
    ].join(";");
  }

  function isRandomSuffixTerm(str) {
    return /^of\s+(?:the\s+)?[a-z\s']+$/i.test(String(str || "").trim());
  }

  window.routeHubCopyAuctionatorList = function () {
    const c = (state && state.character) || {};
    const lvl = getActiveCharLevel();
    const cls = getActiveClassTitle();
    const prof = getActiveClassProfile();
    const ur = ensureRouteHubState();
    const budgetId = ur.levelingBudget || "normal";
    const caps = getAuctionatorBudgetCaps(budgetId, lvl);

    const minArmorLvl = Math.max(1, lvl - 4);
    const maxArmorLvl = Math.min(60, lvl + 2);
    const minWeapLvl = Math.max(1, lvl - 3);
    const maxWeapLvl = Math.min(60, lvl + 2);

    const rawArmor = lvl >= 40 ? prof.armor40Plus : prof.armorPre40;
    const armorSub = rawArmor.charAt(0).toUpperCase() + rawArmor.slice(1);
    const armorClass = `Armor/${armorSub}`;
    const listName = `${(c.name || cls).replace(/\^/g, "")} Lv${lvl} AH`;

    const entries = [];
    const seen = new Set();
    function addEntry(entryStr, dedupeKey) {
      const k = String(dedupeKey || entryStr).toLowerCase();
      if (!entryStr || seen.has(k)) return;
      seen.add(k);
      entries.push(entryStr);
    }

    const suffixQueue = [];
    const namedItems = [];

    // 1. Parse open AH / Crafted / BoE items from the alt's saved leveling route
    (ur.leveling.steps || []).forEach(s => {
      if (!s || s.done) return;
      if (!/ah|boe|craft|vendor/i.test(String(s.category || ""))) return;
      extractAuctionatorTermsFromStep(s.item).forEach(term => {
        if (isRandomSuffixTerm(term)) {
          suffixQueue.push(term);
        } else {
          namedItems.push(term);
        }
      });
    });

    // 2. Add top class random-enchant green suffixes
    (prof.suffixes || []).slice(0, 4).forEach(sfx => suffixQueue.push(sfx.term));

    // 3. Emit exact named items / consumables first (unfiltered so consumables match cleanly)
    namedItems.forEach(nm => {
      const clean = String(nm || "").replace(/["^;]/g, "").trim();
      if (clean.length >= 3) addEntry(clean, `named:${clean}`);
    });

    // 4. Emit filtered Class Armor Uncommon Green suffix searches (e.g. Armor/Mail, Lv 10-16, Uncommon, Max Gold)
    const uniqueSuffixes = [];
    const seenSfx = new Set();
    suffixQueue.forEach(s => {
      const clean = String(s || "").trim();
      const low = clean.toLowerCase();
      if (clean && !seenSfx.has(low)) {
        seenSfx.add(low);
        uniqueSuffixes.push(clean);
      }
    });

    uniqueSuffixes.slice(0, 5).forEach(sfx => {
      addEntry(
        formatAuctionatorAdvancedTerm({
          term: sfx,
          itemClass: armorClass,
          minLevel: minArmorLvl,
          maxLevel: maxArmorLvl,
          maxPriceG: caps.armorMax,
          rarity: 2 // Uncommon (Green)
        }),
        `armor:${sfx}`
      );
    });

    // 5. Weapons in level bracket (Uncommon, plus Rare on Funded/Twink budgets)
    addEntry(
      formatAuctionatorAdvancedTerm({
        term: "",
        itemClass: "Weapon",
        minLevel: minWeapLvl,
        maxLevel: maxWeapLvl,
        maxPriceG: caps.weaponMax,
        rarity: 2
      }),
      "weapon:uncommon"
    );
    if (caps.includeRares) {
      addEntry(
        formatAuctionatorAdvancedTerm({
          term: "",
          itemClass: "Weapon",
          minLevel: minWeapLvl,
          maxLevel: maxWeapLvl,
          maxPriceG: caps.weaponMax,
          rarity: 3 // Rare (Blue)
        }),
        "weapon:rare"
      );
      addEntry(
        formatAuctionatorAdvancedTerm({
          term: "",
          itemClass: armorClass,
          minLevel: minArmorLvl,
          maxLevel: maxArmorLvl,
          maxPriceG: caps.armorMax,
          rarity: 3
        }),
        "armor:rare"
      );
    }

    // 6. Rings / Necks / Trinkets (Armor/Miscellaneous) once alt is Lv 12+
    if (lvl >= 12) {
      addEntry(
        formatAuctionatorAdvancedTerm({
          term: "",
          itemClass: "Armor/Miscellaneous",
          minLevel: minArmorLvl,
          maxLevel: maxArmorLvl,
          maxPriceG: caps.armorMax,
          rarity: 2
        }),
        "misc:uncommon"
      );
    }

    const importStr = `${listName}^${entries.join("^")}`;
    if (window.wowHub && window.wowHub.copyText) {
      window.wowHub.copyText(importStr);
    }
    const priceNote = caps.armorMax > 0 ? `≤${caps.armorMax}g armor / ≤${caps.weaponMax}g weap` : "no price cap";
    if (typeof showToast === "function") {
      showToast(`📋 Copied Filtered Auctionator List (${armorClass} · Lv ${minArmorLvl}–${maxArmorLvl} · Uncommon · ${priceNote})!`);
    }
  };

  // ---------------------------------------------------------------------------
  // 4. Weak & Empty Slot Radar
  // ---------------------------------------------------------------------------
  function analyzeLevelingSlots() {
    const lvl = getActiveCharLevel();
    const clsKey = getActiveClassKey();
    const prof = getActiveClassProfile();
    const gear = getPrimaryGearMapForActiveChar();
    const is2H = typeof isTwoHandMainHand === "function" ? isTwoHandMainHand(gear) : false;
    const isCaster = clsKey === "priest" || clsKey === "mage" || clsKey === "warlock";
    const isHunter = clsKey === "hunter";

    const slotsDef = (typeof GEAR_SLOTS !== "undefined" && Array.isArray(GEAR_SLOTS)) ? GEAR_SLOTS : [];
    const flagged = [];
    let filledCount = 0;

    slotsDef.forEach(s => {
      if (s.id === "offhand" && is2H) return;
      // Melee/caster classes without ranged weapon priority don't need ranged flagged early
      if (s.id === "ranged" && !isCaster && !isHunter && lvl < 20) return;

      const eq = gear[s.id];
      const hasItem = !!(eq && (eq.id || eq.name));
      if (hasItem) filledCount++;

      const minLvl = SLOT_MIN_LEVEL[s.id] || 1;
      const isWeapon = s.id === "mainhand" || (s.id === "ranged" && (isCaster || isHunter));
      const ilvl = eq && eq.ilvl ? Number(eq.ilvl) : 0;
      const expectedIlvl = Math.max(5, lvl + 2);
      const gap = ilvl > 0 ? (expectedIlvl - ilvl) : 0;

      if (!hasItem) {
        if (lvl >= minLvl) {
          flagged.push({
            slotId: s.id,
            label: s.label,
            severity: isWeapon ? 100 : (minLvl <= 5 ? 80 : 45),
            prioClass: isWeapon ? "prio-high" : "prio-empty",
            tagClass: isWeapon ? "fire" : (minLvl <= 5 ? "holy" : "muted"),
            reason: isWeapon ? "Empty Weapon!" : (minLvl <= 5 ? "Empty Core Slot" : `Open (Lv ${minLvl}+)`),
            currentText: "Empty — cheap AH green available",
            ilvl: 0
          });
        }
        return;
      }

      const eqName = eq.name || `Item #${eq.id}`;
      // Flag weapons lagging by 4+ ilvl, or armor lagging by 7+ ilvl
      if (isWeapon && ilvl > 0 && gap >= 4) {
        flagged.push({
          slotId: s.id,
          label: s.label,
          severity: 95 + gap,
          prioClass: "prio-high",
          tagClass: "fire",
          reason: `Weapon Lagging (ilvl ${ilvl})`,
          currentText: `${eqName} (ilvl ${ilvl})`,
          ilvl
        });
      } else if (ilvl > 0 && gap >= 7) {
        flagged.push({
          slotId: s.id,
          label: s.label,
          severity: 50 + gap,
          prioClass: gap >= 12 ? "prio-high" : "prio-empty",
          tagClass: gap >= 12 ? "fire" : "holy",
          reason: `${gap} ilvls behind`,
          currentText: `${eqName} (ilvl ${ilvl})`,
          ilvl
        });
      } else if (isWeapon && prof.weaponPriority && lvl >= 10 && (!ilvl || ilvl <= lvl)) {
        flagged.push({
          slotId: s.id,
          label: s.label,
          severity: 70,
          prioClass: "prio-high",
          tagClass: "gold",
          reason: "Weapon Check",
          currentText: ilvl ? `${eqName} (ilvl ${ilvl})` : eqName,
          ilvl
        });
      }
    });

    flagged.sort((a, b) => b.severity - a.severity);
    return { flagged, filledCount, totalChecked: slotsDef.length };
  }

  function getDungeonsForLevel(lvl) {
    const level = Math.max(1, Math.min(60, Number(lvl) || getActiveCharLevel()));
    const faction = detectFactionHint();
    return FOREVER_DUNGEONS.filter(d => {
      if (d.faction !== "Both" && d.faction !== faction) return false;
      return level >= (d.min - 3) && level <= (d.max + 2);
    }).slice(0, 7);
  }

  // ---------------------------------------------------------------------------
  // 5. Mode Toggle, Budget & Leveling AI Prompt Builder
  // ---------------------------------------------------------------------------
  window.setRouteModeOverride = function (mode) {
    const ur = ensureRouteHubState();
    ur.modeOverride = (mode === "leveling" || mode === "endgame") ? mode : "auto";
    // Reset category filter to "open" when switching modes so categories don't show 0 rows
    if (typeof routeFilter !== "undefined") routeFilter = "open";
    renderUpgradeRoute();
    if (typeof scheduleSave === "function") scheduleSave();
  };

  window.setLevelingBudget = function (val) {
    const ur = ensureRouteHubState();
    ur.levelingBudget = val || "normal";
    if (typeof scheduleSave === "function") scheduleSave();
  };

  function buildLevelingAiPrompt(extraQuestion = "") {
    const c = (state && state.character) || {};
    const am = (state && state.altMeta) || {};
    const lvl = getActiveCharLevel();
    const cls = getActiveClassTitle();
    const prof = getActiveClassProfile();
    const faction = detectFactionHint();
    const armorLabel = lvl >= 40 ? prof.armorLabel40Plus : prof.armorLabelPre40;
    const ur = ensureRouteHubState();
    const budgetObj = BUDGET_OPTIONS.find(b => b.id === ur.levelingBudget) || BUDGET_OPTIONS[1];
    const gear = getPrimaryGearMapForActiveChar();
    const { flagged } = analyzeLevelingSlots();
    const dungeons = getDungeonsForLevel(lvl);

    const gearLines = (typeof formatLoadoutRich === "function")
      ? formatLoadoutRich(`Current Equipped Gear (Level ${lvl} ${cls})`, gear)
      : "";

    const weakSummary = flagged.length
      ? flagged.slice(0, 8).map(f => `- ${f.label}: ${f.reason} (${f.currentText})`).join("\n")
      : "- All core slots filled; focus on the next 3–5 levels of weapon & stat upgrades.";

    const dungSummary = dungeons.length
      ? dungeons.map(d => `${d.name} (${d.min}–${d.max}${d.foreverNew ? ", Forever Exclusive" : ""})`).join(", ")
      : "Open-world questing / AH greens";

    return [
      `=== WOW: FOREVER LEVELING GEAR & AH SHOPPING LIST (DO NOT SUGGEST LEVEL 60 RAID / PIX XIZZIX GEAR) ===`,
      `- Game: World of Warcraft: Forever (Classic Plus, Dec 2026) — leveling character, NOT endgame.`,
      `- Character: ${c.name || "Alt"} | Level ${lvl} ${faction} ${am.race ? am.race + " " : ""}${cls} (${getRouteSpecDisplayName("holy")})`,
      `- Armor Tier: ${armorLabel} | Stat Priority: ${prof.statPriority}`,
      `- Professions: ${c.profs || "None listed"} | Available Gold: ${c.gold || 0}g`,
      `- Budget Target: ${budgetObj.desc}`,
      `- Preferred Cheap AH Green Suffixes: ${prof.suffixes.map(s => `"${s.term}" (${s.stat})`).join(", ")}`,
      `- Dungeons in Level Range: ${dungSummary}`,
      ``,
      gearLines,
      ``,
      `### Flagged Weak / Empty Slots:`,
      weakSummary,
      ``,
      `**Task:** Give me a practical, cheap leveling upgrade path for the next 5–8 levels (Level ${lvl} to ${Math.min(60, lvl + 8)}):`,
      `1. **Immediate Cheap AH Greens / BoEs** around Level ${Math.max(1, lvl - 3)}–${Math.min(60, lvl + 3)} to buy right now for my weakest/empty slots (name specific cheap named greens/blues OR exact affordable random-suffix green slots to search like "Mail Chest of the Bear" with expected silver/gold budget).`,
      `2. **Top Weapon & Quest / Dungeon Upgrades** coming up in the next few levels (including any WoW: Forever-exclusive quests/dungeons in range like Hall of Thanes / Excavation Site / Dalaran if applicable).`,
      `3. **1–2 Cheap Craftables or Budget Enchants** (only if worth the silver/gold while leveling, e.g. Minor Speed boots, cheap Armor Kits, Scopes, or profession self-crafts).`,
      extraQuestion ? `**Extra Note:** ${extraQuestion}` : "",
      ``,
      `--- APP TRACKER EXPORT (INCLUDE AT THE VERY END OF YOUR REPLY) ---`,
      `After your readable guide, append ONE valid JSON code block labeled \`wowhub-route\` so my WoW Forever Hub app saves it straight into this alt's Leveling Upgrade Route checklist:`,
      "```wowhub-route",
      `{`,
      `  "spec": "leveling",`,
      `  "equippedScore": "Lv ${lvl} ${cls} (${budgetObj.label})",`,
      `  "summary": "1-2 sentence leveling priority (biggest immediate AH buy + next dungeon/quest milestone)",`,
      `  "steps": [`,
      `    {`,
      `      "priority": 1,`,
      `      "item": "Exact Item Name or e.g. Mail Chest of the Bear",`,
      `      "slot": "Main Hand",`,
      `      "source": "Auction House (~1-2g, req Lv ${lvl})",`,
      `      "category": "AH Green / BoE",`,
      `      "gain": "Req Lv ${lvl} · Big DPS Jump",`,
      `      "notes": "Short AH search tip or max price to pay",`,
      `      "classicData": false`,
      `    }`,
      `  ]`,
      `}`,
      "```",
      `Valid category values: "AH Green / BoE", "Quest", "Dungeon", "Crafted / Vendor", "Enchant". Put ONE clean singular item per step (do not combine items with "&", "/", or "(x2)" in the "item" field so Auctionator imports cleanly). Output valid JSON with no comments or trailing commas.`
    ].filter(x => x !== "").join("\n");
  }

  window.askGeminiLevelingUpgrades = async function (extraQ = "") {
    const c = (state && state.character) || {};
    const gear = getPrimaryGearMapForActiveChar();
    const needsResolve = Object.values(gear || {}).some(it => it && it.id && (!it.name || /^Item #\d+$/i.test(it.name) || !it.ilvl));
    if (needsResolve && typeof resolveAllCharacterItems === "function") {
      await resolveAllCharacterItems(true);
    }
    const prompt = buildLevelingAiPrompt(extraQ);
    if (typeof sendContextToGemini === "function") {
      sendContextToGemini(prompt, `Lv ${getActiveCharLevel()} ${getActiveClassTitle()} AH & Gear Plan`);
    }
  };

  // ---------------------------------------------------------------------------
  // 6. Category & Route Helpers (Supports Both Leveling + Endgame Buckets)
  // ---------------------------------------------------------------------------
  window.normalizeRouteCategory = function (rawCat, sourceStr, itemStr = "") {
    const raw = String(rawCat || "").trim().toLowerCase();
    const s = `${rawCat || ""} ${sourceStr || ""} ${itemStr || ""}`.toLowerCase();
    if (raw === "ah green / boe" || raw === "ah" || raw === "boe" || /\bof the (bear|tiger|monkey|eagle|owl|whale|boar|gorilla|falcon|wolf|stamina|strength|agility|intellect|spirit|power|shadow wrath|frozen wrath|fiery wrath|healing)\b/i.test(itemStr || "")) {
      return "AH Green / BoE";
    }
    if (raw === "crafted / vendor") return "Crafted / Vendor";
    if (/pix xizzix|undermine real|real vendor/i.test(s)) return "Pix Xizzix";
    if (/hyjal|barrow deeps|onyxia|raid/i.test(s)) return "Raid";
    if (/enchant|arcanum|libram|armor kit|scope\b/i.test(s)) return "Enchant";
    if (/quest|azshara|in dreams|kirtonos|tribute quest/i.test(s)) return "Quest";
    if (isLevelingModeActive()) {
      if (/auction|boe|world drop|\bah\b|green/i.test(s)) return "AH Green / BoE";
      if (/craft|blacksmith|tailor|leatherwork|engineer|alchemy|vendor|merchant/i.test(s)) return "Crafted / Vendor";
      return "Dungeon";
    }
    if (/craft|tailor|alchemy|auction|boe|world drop|\bah\b/i.test(s)) return "Crafted / AH";
    if (/reputation|honored|revered|exalted|argent|timbermaw|watchers|cenarion/i.test(s)) return "Reputation";
    return "Dungeon";
  };

  window.getCategoryTagClass = function (cat) {
    if (cat === "AH Green / BoE") return "green";
    if (cat === "Crafted / Vendor") return "gold";
    if (cat === "Pix Xizzix") return "holy";
    if (cat === "Raid") return "fire";
    if (cat === "Quest") return "green";
    if (cat === "Enchant") return "shadow";
    if (cat === "Crafted / AH") return "muted";
    return "accent";
  };

  window.getActiveRouteObj = function () {
    const ur = ensureRouteHubState();
    return ur[getCurrentBucketKey()];
  };

  window.updateRouteBadge = function () {
    const route = window.getActiveRouteObj();
    const steps = (route && route.steps) || [];
    const total = steps.length;
    const open = steps.filter(s => !s.done).length;
    const badge = document.getElementById("badge-route");
    if (badge) {
      if (isLevelingModeActive() && total === 0) {
        const { flagged } = analyzeLevelingSlots();
        badge.textContent = flagged.length ? `${flagged.length} AH` : "Lv";
      } else {
        badge.textContent = total === 0 ? "0" : (open === 0 ? "✓" : `${open}/${total}`);
      }
    }
  };

  // Sync owned gear across holy, shadow, AND leveling buckets
  const origSyncRoute = window.syncUpgradeRouteWithOwnedGear;
  window.syncUpgradeRouteWithOwnedGear = function (showFeedback = false) {
    const baseFound = typeof origSyncRoute === "function" ? origSyncRoute(false) : [];
    const ur = ensureRouteHubState();
    const newlyFound = Array.isArray(baseFound) ? [...baseFound] : [];

    // Also auto-check items in leveling route against equipped gear & bags
    const gear = getPrimaryGearMapForActiveChar();
    const c = (state && state.character) || {};
    const equippedKeys = new Set();
    const bagKeys = new Set();
    Object.values(gear || {}).forEach(it => {
      if (it && it.name && !/^Item #\d+$/i.test(it.name) && typeof normalizeItemKey === "function") {
        equippedKeys.add(normalizeItemKey(it.name));
      }
    });
    (c.bagItems || []).forEach(b => {
      if (b && b.name && !/^Item #\d+$/i.test(b.name) && typeof normalizeItemKey === "function") {
        bagKeys.add(normalizeItemKey(b.name));
      }
    });

    (ur.leveling.steps || []).forEach(step => {
      if (!step) return;
      if (step.category === "Enchant" && typeof isEnchantAppliedOnLoadout === "function") {
        if (isEnchantAppliedOnLoadout(step, gear)) {
          if (!step.done) newlyFound.push(step.item);
          step.done = true;
          step.autoChecked = true;
          step.ownedStatus = "applied";
        } else if (step.autoChecked) {
          step.done = false;
          step.autoChecked = false;
          step.ownedStatus = "";
        }
        return;
      }
      const k = typeof normalizeItemKey === "function" ? normalizeItemKey(step.item) : "";
      if (!k) return;
      if (equippedKeys.has(k)) {
        if (!step.done) newlyFound.push(step.item);
        step.done = true;
        step.autoChecked = true;
        step.ownedStatus = "equipped";
      } else if (bagKeys.has(k)) {
        if (step.autoChecked) { step.done = false; step.autoChecked = false; }
        step.ownedStatus = "bags";
      } else {
        if (step.autoChecked) { step.done = false; step.autoChecked = false; }
        step.ownedStatus = "";
      }
    });

    if (showFeedback) {
      window.renderUpgradeRoute();
      if (typeof scheduleSave === "function") scheduleSave();
      if (typeof showToast === "function") {
        if (newlyFound.length) {
          showToast(`🎉 Detected ${newlyFound.length} equipped item/enchant(s): ${newlyFound.slice(0, 3).join(", ")}`);
        } else {
          showToast("Route synced cleanly with your active character's gear & enchants.");
        }
      }
    }
    return newlyFound;
  };

  // ---------------------------------------------------------------------------
  // 7. Class-Aware Spec Labels, Modals & Enchant Audit (Zero "HOLY" Bleed!)
  // ---------------------------------------------------------------------------
  window.updateDynamicSpecLabels = function () {
    const isPriest = isPriestActive();
    const pShort = getRouteSpecDisplayName("holy", true);
    const sShort = getRouteSpecDisplayName("shadow", true);

    const lh = document.getElementById("loadout-holy");
    const ls = document.getElementById("loadout-shadow");
    const rh = document.getElementById("routeSpec-holy");
    const rs = document.getElementById("routeSpec-shadow");
    if (lh) lh.textContent = isPriest ? "Holy (Main Spec)" : `${pShort} (Main)`;
    if (ls) ls.textContent = isPriest ? "Shadow (Off-Spec)" : `${sShort}`;
    if (rh) rh.textContent = isPriest ? "Holy Route" : `${pShort} Route`;
    if (rs) rs.textContent = isPriest ? "Shadow Route" : `${sShort} Route`;

    // Update Equipment Manager role dropdown labels
    const roleSel = document.getElementById("loadoutRoleSelect");
    if (roleSel && roleSel.options && roleSel.options.length >= 2) {
      roleSel.options[0].textContent = isPriest ? "Link → Primary / Holy Route" : `Link → ${pShort} Route`;
      roleSel.options[1].textContent = isPriest ? "Link → Off-Spec / Shadow Route" : `Link → ${sShort} Route`;
    }

    // Update Route Import modal dropdown options
    const riSel = document.getElementById("riSpecSelect");
    if (riSel) {
      const prevVal = riSel.value;
      riSel.innerHTML = [
        `<option value="leveling">🌱 Leveling AH & Gear Route</option>`,
        `<option value="holy">${esc(isPriest ? "Holy Route (Main Spec)" : `${getRouteSpecDisplayName("holy")} Route (Primary)`)}</option>`,
        `<option value="shadow">${esc(isPriest ? "Shadow Route (Off-Spec)" : `${getRouteSpecDisplayName("shadow")} Route (Off-Spec)`)}</option>`
      ].join("");
      if (prevVal && ["leveling", "holy", "shadow"].includes(prevVal)) {
        riSel.value = prevVal;
      }
    }
  };

  // Fix Edit Slot modal title (never show "(HOLY)" on Warrior)
  const origOpenSlotModal = window.openSlotModal;
  if (typeof origOpenSlotModal === "function") {
    window.openSlotModal = function (slotId) {
      origOpenSlotModal.apply(this, arguments);
      const titleEl = document.getElementById("slotModalTitle");
      if (titleEl) {
        const def = (typeof GEAR_SLOTS !== "undefined") ? GEAR_SLOTS.find(s => s.id === slotId) : null;
        const c = (state && state.character) || {};
        const lbl = typeof getLoadoutDisplayName === "function"
          ? getLoadoutDisplayName(c.activeLoadout || "holy", c)
          : getRouteSpecDisplayName(c.activeLoadout || "holy", true);
        titleEl.textContent = `Edit ${def ? def.label : slotId} (${lbl})`;
      }
    };
  }

  // Fix Paste /msim or /hub target label (never show "Holy (Main Spec)" on Warrior)
  const origOpenImportModal = window.openImportModal;
  if (typeof origOpenImportModal === "function") {
    window.openImportModal = function () {
      origOpenImportModal.apply(this, arguments);
      const lblEl = document.getElementById("importTargetLabel");
      if (lblEl) {
        const c = (state && state.character) || {};
        lblEl.textContent = typeof getLoadoutDisplayName === "function"
          ? getLoadoutDisplayName(c.activeLoadout || "holy", c)
          : getRouteSpecDisplayName(c.activeLoadout || "holy");
      }
    };
  }

  // Fix Talent Specs modal heading & labels for non-Priests
  const origOpenTalentSpecsModal = window.openTalentSpecsModal;
  if (typeof origOpenTalentSpecsModal === "function") {
    window.openTalentSpecsModal = function () {
      origOpenTalentSpecsModal.apply(this, arguments);
      const modal = document.getElementById("talentSpecsModal");
      if (!modal) return;
      const isPriest = isPriestActive();
      const h3 = modal.querySelector(".modal-head h3");
      const labels = modal.querySelectorAll(".modal-body .field label");
      if (h3) {
        h3.textContent = isPriest
          ? "✨ Dual-Spec Talent Strings (Holy vs. Shadow)"
          : `✨ Dual-Spec Talent Strings (${getActiveClassTitle()})`;
      }
      if (labels[0]) labels[0].textContent = isPriest ? "Holy Talent String (Spec 1 / Holy)" : `${getRouteSpecDisplayName("holy")} Talent String (Spec 1)`;
      if (labels[1]) labels[1].textContent = isPriest ? "Shadow Talent String (Spec 2 / Shadow)" : `${getRouteSpecDisplayName("shadow")} Talent String (Spec 2)`;
    };
  }

  // Class- and Level-Aware Enchant Audit
  window.auditMissingEnchantsToRouteUI = function () {
    const ur = ensureRouteHubState();
    const isLvl = isLevelingModeActive();
    const bucketKey = getCurrentBucketKey();
    const route = ur[bucketKey];
    const clsKey = getActiveClassKey();
    const prof = getActiveClassProfile();

    // Priest at Endgame keeps original verified Phase 1 Holy/Shadow enchants
    if (!isLvl && clsKey === "priest" && typeof buildAutoEnchantStepsForSpec === "function") {
      const sp = bucketKey === "shadow" ? "shadow" : "holy";
      const existingKeys = new Set((route.steps || []).filter(s => s.category === "Enchant").map(s => normalizeItemKey(s.slot || s.item)));
      const fresh = buildAutoEnchantStepsForSpec(sp).filter(s => !existingKeys.has(normalizeItemKey(s.slot || s.item)));
      if (!fresh.length) {
        showToast("All missing equipped enchants are already tracked (or every slot is enchanted)!");
        return;
      }
      route.steps = [...(route.steps || []), ...fresh];
      route.updatedAt = Date.now();
      window.renderUpgradeRoute();
      scheduleSave();
      showToast(`✨ Added ${fresh.length} missing ${getRouteSpecDisplayName(sp)} Phase 1 enchant(s)!`);
      return;
    }

    // Leveling Mode OR Non-Priest Endgame: use class-appropriate enchants!
    const recs = isLvl
      ? (prof.levelingEnchants || {})
      : (prof.endgameEnchants || prof.levelingEnchants || {});
    const gearMap = getPrimaryGearMapForActiveChar();
    const is2H = typeof isTwoHandMainHand === "function" ? isTwoHandMainHand(gearMap) : false;
    const existingKeys = new Set((route.steps || []).filter(s => s.category === "Enchant").map(s => normalizeItemKey(s.slot || s.item)));
    const fresh = [];
    let idx = 0;

    (typeof GEAR_SLOTS !== "undefined" ? GEAR_SLOTS : []).forEach(slotDef => {
      if (!recs[slotDef.id]) return;
      if (slotDef.id === "offhand" && is2H) return;
      const eq = gearMap[slotDef.id];
      if (!eq || (!eq.name && !eq.id)) return;
      if (eq.enchant && String(eq.enchant).trim()) return;
      if (existingKeys.has(normalizeItemKey(slotDef.label))) return;
      const rec = recs[slotDef.id];
      fresh.push({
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

    if (!fresh.length) {
      showToast(isLvl
        ? "All budget leveling enchants for your equipped gear are already added (or slots are empty/enchanted)!"
        : `All missing ${getActiveClassTitle()} enchants are already tracked!`);
      return;
    }
    route.steps = [...(route.steps || []), ...fresh];
    route.updatedAt = Date.now();
    window.renderUpgradeRoute();
    scheduleSave();
    showToast(`✨ Added ${fresh.length} ${isLvl ? "budget leveling" : getActiveClassTitle()} enchant(s) to your route!`);
  };

  // Override Gear Review modal to adapt cleanly for Leveling Alts & Non-Priest Lv 60s
  const origOpenGearReviewModal = window.openGearReviewModal;
  const origSubmitGearReviewPrompt = window.submitGearReviewPrompt;

  window.openGearReviewModal = function () {
    const grid = document.getElementById("reviewPresetGrid");
    const modal = document.getElementById("gearReviewModal");
    if (grid && modal) {
      const h3 = modal.querySelector(".modal-head h3");
      const lvl = getActiveCharLevel();
      const cls = getActiveClassTitle();
      if (isLevelingModeActive()) {
        if (h3) h3.textContent = `🧠 AI Leveling Gear & AH Review (Lv ${lvl} ${cls})`;
        grid.innerHTML = `
          <button type="button" class="preset-btn selected" data-preset="lvl_ah" onclick="selectReviewPreset('lvl_ah', this)">
            <strong>🛒 Cheap AH Greens &amp; BoEs</strong>
            <span>Find cheap upgrades around Lv ${lvl} for my empty &amp; weak slots</span>
          </button>
          <button type="button" class="preset-btn" data-preset="lvl_weapon" onclick="selectReviewPreset('lvl_weapon', this)">
            <strong>⚔️ Next Weapon &amp; Dungeon Drops</strong>
            <span>Highest-impact weapon &amp; Forever dungeon targets for Lv ${lvl}–${Math.min(60, lvl + 8)}</span>
          </button>
          <button type="button" class="preset-btn" data-preset="lvl_enchants" onclick="selectReviewPreset('lvl_enchants', this)">
            <strong>✨ Budget Enchants &amp; Craftables</strong>
            <span>Only cheap, high-ROI leveling enchants, armor kits &amp; profession crafts</span>
          </button>
          <button type="button" class="preset-btn" data-preset="lvl_full" onclick="selectReviewPreset('lvl_full', this)">
            <strong>🗺️ Full 5-Level Gearing Plan</strong>
            <span>Combined AH, quest, dungeon &amp; gold-saving roadmap</span>
          </button>
        `;
        if (typeof selectedReviewPreset !== "undefined") selectedReviewPreset = "lvl_ah";
      } else if (!isPriestActive()) {
        if (h3) h3.textContent = `🧠 AI Endgame Gear Review (Lv ${lvl} ${cls})`;
        grid.innerHTML = `
          <button type="button" class="preset-btn selected" data-preset="alt_roadmap" onclick="selectReviewPreset('alt_roadmap', this)">
            <strong>🎯 Full ${esc(cls)} Upgrade Roadmap</strong>
            <span>Top 5 upgrades across dungeons, quests, Pix Xizzix &amp; Phase 1 raids</span>
          </button>
          <button type="button" class="preset-btn" data-preset="alt_reals" onclick="selectReviewPreset('alt_reals', this)">
            <strong>💰 Next Undermine Real Buy</strong>
            <span>Best Pix Xizzix purchase for ${esc(cls)} based on current Reals &amp; slots</span>
          </button>
          <button type="button" class="preset-btn" data-preset="alt_enchants" onclick="selectReviewPreset('alt_enchants', this)">
            <strong>✨ Missing ${esc(cls)} Enchants</strong>
            <span>Audit unenchanted slots using verified WoW: Forever Phase 1 enchants</span>
          </button>
          <button type="button" class="preset-btn" data-preset="alt_offspec" onclick="selectReviewPreset('alt_offspec', this)">
            <strong>🔄 ${esc(getRouteSpecDisplayName("shadow"))} Off-Spec Check</strong>
            <span>Easiest off-spec upgrades &amp; shared gear pieces</span>
          </button>
        `;
        if (typeof selectedReviewPreset !== "undefined") selectedReviewPreset = "alt_roadmap";
      } else {
        if (h3) h3.textContent = `🧠 Send Gear & Context to Gemini AI`;
        grid.innerHTML = `
          <button type="button" class="preset-btn selected" data-preset="roadmap" onclick="selectReviewPreset('roadmap', this)">
            <strong>🎯 Full Upgrade Roadmap</strong>
            <span>Top 5 upgrades across Reals, dungeons, quests &amp; P1 raids</span>
          </button>
          <button type="button" class="preset-btn" data-preset="reals" onclick="selectReviewPreset('reals', this)">
            <strong>💰 Next Undermine Real Buy</strong>
            <span>Best Pix Xizzix purchase based on my current Reals &amp; slots</span>
          </button>
          <button type="button" class="preset-btn" data-preset="enchants" onclick="selectReviewPreset('enchants', this)">
            <strong>✨ Missing Enchants &amp; Raid Prep</strong>
            <span>Spot missing/weak enchants, professions &amp; quick pre-raid fixes</span>
          </button>
          <button type="button" class="preset-btn" data-preset="shadow" onclick="selectReviewPreset('shadow', this)">
            <strong>🟣 Shadow Off-Spec Check</strong>
            <span>Hit cap audit (70 Hit target) &amp; cheapest Shadow upgrades</span>
          </button>
        `;
        if (typeof selectedReviewPreset !== "undefined") selectedReviewPreset = "roadmap";
      }
    }
    if (typeof origOpenGearReviewModal === "function") origOpenGearReviewModal();
  };

  window.submitGearReviewPrompt = async function () {
    const customQ = (document.getElementById("reviewCustomQuestion")?.value || "").trim();
    const preset = (typeof selectedReviewPreset !== "undefined") ? selectedReviewPreset : "roadmap";

    if (isLevelingModeActive() || String(preset).startsWith("lvl_")) {
      if (typeof closeAllModals === "function") closeAllModals();
      const extraMap = {
        lvl_ah: "Focus primarily on cheap AH green / BoE upgrades I can buy right now around my level.",
        lvl_weapon: "Focus primarily on my next major weapon upgrade and Forever dungeons / quest rewards in my level range.",
        lvl_enchants: "Focus primarily on high-ROI cheap leveling enchants, armor kits, scopes, or crafted items worth the gold.",
        lvl_full: "Give a balanced 5-to-8 level plan mixing cheap AH greens, quest weapons, and dungeons."
      };
      const combined = [extraMap[preset] || "", customQ].filter(Boolean).join(" ");
      await window.askGeminiLevelingUpgrades(combined);
      return;
    }

    if (!isPriestActive()) {
      if (typeof closeAllModals === "function") closeAllModals();
      const c = state.character || {};
      const cls = getActiveClassTitle();
      const lvl = getActiveCharLevel();
      const gear = getPrimaryGearMapForActiveChar();
      const specName = getRouteSpecDisplayName(preset === "alt_offspec" ? "shadow" : "holy");
      const targetKey = preset === "alt_offspec" ? "shadow" : "holy";

      const taskMap = {
        alt_roadmap: `Give me a prioritized WoW: Forever Phase 1 upgrade roadmap for my Level ${lvl} ${cls} (${specName}): top 5 realistic upgrades across dungeons, quests, Pix Xizzix Reals, and Phase 1 raids (Barrow Deeps / Hyjal Summit / Onyxia).`,
        alt_reals: `Focus on my Tarnished Undermine Reals (${c.reals || 0} held, 250 cap). What are the best verified WoW: Forever Pix Xizzix items for a ${cls} (${specName})?`,
        alt_enchants: `Audit every [NO ENCHANT] or weak enchant slot on my ${cls} (${specName}) using ONLY verified WoW: Forever Phase 1 enchants.`,
        alt_offspec: `Review upgrade targets for my ${cls} ${specName} off-spec and note crossover pieces I can share with my primary spec.`
      };

      const prompt = [
        `=== WOW: FOREVER PHASE 1 RULES ===`,
        `- Current Phase: Barrow Deeps (10p), Hyjal Summit (20p), Onyxia's Lair (40p). Do NOT recommend unavailable Classic MC/BWL/ZG/AQ items or SoD Tier tokens.`,
        `- Character: ${c.name || cls} | Level ${lvl} ${detectFactionHint()} ${cls} (${specName})`,
        `- Professions: ${c.profs || "None"} | Currencies: ${c.reals || 0} Reals, ${c.gold || 0}g`,
        ``,
        typeof formatLoadoutRich === "function" ? formatLoadoutRich(`${specName} Gear`, gear) : "",
        ``,
        `**Task:** ${taskMap[preset] || taskMap.alt_roadmap}`,
        customQ ? `**Extra Constraint:** ${customQ}` : "",
        typeof buildRouteJsonInstruction === "function" ? buildRouteJsonInstruction(targetKey, true) : ""
      ].filter(Boolean).join("\n");

      if (typeof sendContextToGemini === "function") {
        sendContextToGemini(prompt, `${cls} Gear Review`);
      }
      return;
    }

    if (typeof origSubmitGearReviewPrompt === "function") {
      return origSubmitGearReviewPrompt.apply(this, arguments);
    }
  };

  // Fix Route Import / Paste / Capture to support "leveling" bucket cleanly
  const origCaptureRoute = window.captureRouteFromGemini;
  window.captureRouteFromGemini = async function () {
    window.updateDynamicSpecLabels();
    if (typeof origCaptureRoute === "function") {
      await origCaptureRoute.apply(this, arguments);
    }
    const sel = document.getElementById("riSpecSelect");
    const raw = (document.getElementById("riRawInput")?.value || "").toLowerCase();
    if (sel) {
      if (isLevelingModeActive() || raw.includes('"spec": "leveling"') || raw.includes('"spec":"leveling"')) {
        sel.value = "leveling";
      } else {
        sel.value = getCurrentBucketKey();
      }
    }
  };

  const origOpenPasteRouteModal = window.openPasteRouteModal;
  window.openPasteRouteModal = function () {
    window.updateDynamicSpecLabels();
    if (typeof origOpenPasteRouteModal === "function") origOpenPasteRouteModal.apply(this, arguments);
    const sel = document.getElementById("riSpecSelect");
    if (sel) sel.value = getCurrentBucketKey();
  };

  window.confirmSaveRouteImport = function () {
    const raw = (document.getElementById("riRawInput")?.value || "").trim();
    if (!raw) {
      if (typeof showToast === "function") showToast("Paste or capture a Gemini response first.");
      return;
    }
    const ur = ensureRouteHubState();
    const selVal = document.getElementById("riSpecSelect")?.value || getCurrentBucketKey();
    const targetBucket = (selVal === "leveling" || selVal === "shadow") ? selVal : "holy";
    const mode = document.getElementById("riModeSelect")?.value || "overwrite";
    const extraBlocks = (typeof pendingRouteCodeBlocks !== "undefined" && Array.isArray(pendingRouteCodeBlocks)) ? pendingRouteCodeBlocks : [];
    const parsed = typeof parseAiRoutePayload === "function" ? parseAiRoutePayload(raw, extraBlocks) : { steps: [], rawNotes: raw };
    const slotObj = ur[targetBucket];

    // Re-normalize categories cleanly for target bucket
    (parsed.steps || []).forEach(st => {
      st.category = window.normalizeRouteCategory(st.category, st.source, st.item);
    });

    if (slotObj.steps.length > 0 || slotObj.rawNotes) {
      slotObj.history = slotObj.history || [];
      slotObj.history.unshift({
        savedAt: slotObj.updatedAt || Date.now(),
        equippedScore: slotObj.equippedScore || "",
        summary: slotObj.summary || "",
        stepCount: slotObj.steps.length,
        doneCount: slotObj.steps.filter(s => s.done).length,
        rawNotes: slotObj.rawNotes || "",
        steps: JSON.parse(JSON.stringify(slotObj.steps))
      });
      slotObj.history = slotObj.history.slice(0, 3);
    }

    if (mode === "merge" && slotObj.steps.length > 0) {
      const existingByKey = new Map();
      slotObj.steps.forEach(s => existingByKey.set(normalizeItemKey(s.item), s));
      parsed.steps.forEach(ns => {
        const k = normalizeItemKey(ns.item);
        if (existingByKey.has(k)) {
          const old = existingByKey.get(k);
          old.priority = ns.priority;
          if (ns.gain) old.gain = ns.gain;
          if (ns.source && ns.source !== "Unspecified") old.source = ns.source;
          if (ns.notes) old.notes = ns.notes;
        } else {
          slotObj.steps.push(ns);
        }
      });
      slotObj.steps.sort((a, b) => (a.priority || 99) - (b.priority || 99));
    } else {
      slotObj.steps = parsed.steps;
    }

    slotObj.updatedAt = Date.now();
    slotObj.equippedScore = parsed.equippedScore || slotObj.equippedScore || "";
    slotObj.summary = parsed.summary || (parsed.steps.length ? `Top target: ${parsed.steps[0].item} (${parsed.steps[0].source})` : "Saved AI upgrade notes");
    slotObj.rawNotes = parsed.rawNotes || raw;

    if (targetBucket === "leveling") {
      if (!isLevelingModeActive()) ur.modeOverride = "leveling";
    } else {
      ur.activeSpec = targetBucket;
      if (isLevelingModeActive()) ur.modeOverride = "endgame";
    }

    window.syncUpgradeRouteWithOwnedGear(false);
    if (typeof pendingRouteCodeBlocks !== "undefined") pendingRouteCodeBlocks = [];
    if (typeof closeAllModals === "function") closeAllModals();
    window.renderUpgradeRoute();
    if (typeof scheduleSave === "function") scheduleSave();
    if (typeof switchMode === "function") switchMode("route");
    const bucketLabel = getRouteSpecDisplayName(targetBucket);
    if (typeof showToast === "function") showToast(`🗺️ Saved ${slotObj.steps.length} target(s) to ${bucketLabel} Route!`);
  };

  // Update Add Manual Target modal categories for Leveling vs Endgame
  const origOpenAddRouteStepModal = window.openAddRouteStepModal;
  window.openAddRouteStepModal = function () {
    const catSel = document.getElementById("rsCategoryInput");
    if (catSel) {
      if (isLevelingModeActive()) {
        catSel.innerHTML = `
          <option value="AH Green / BoE">AH Green / BoE</option>
          <option value="Quest">Quest</option>
          <option value="Dungeon">Dungeon</option>
          <option value="Crafted / Vendor">Crafted / Vendor</option>
          <option value="Enchant">Budget Enchant</option>
        `;
      } else {
        catSel.innerHTML = `
          <option value="Dungeon">Dungeon</option>
          <option value="Quest">Quest</option>
          <option value="Pix Xizzix">Pix Xizzix</option>
          <option value="Raid">Raid</option>
          <option value="Crafted / AH">Crafted / AH</option>
          <option value="Enchant">Enchant</option>
          <option value="Reputation">Reputation</option>
        `;
      }
    }
    if (typeof origOpenAddRouteStepModal === "function") origOpenAddRouteStepModal.apply(this, arguments);
    if (catSel && isLevelingModeActive()) catSel.value = "AH Green / BoE";
  };

  // ---------------------------------------------------------------------------
  // 8. Inject Mode Toggle & Dynamic Category Filter Bars
  // ---------------------------------------------------------------------------
  function ensureModeToggleInRouteHeader() {
    const routePanel = document.getElementById("panel-route");
    if (!routePanel) return;
    const head = routePanel.querySelector(".card .card-head");
    if (!head) return;

    let toggleWrap = document.getElementById("rhModeToggleWrap");
    if (!toggleWrap) {
      toggleWrap = document.createElement("div");
      toggleWrap.id = "rhModeToggleWrap";
      toggleWrap.className = "rh-mode-toggle-wrap";
      const h2 = head.querySelector("h2");
      if (h2 && h2.nextSibling) {
        head.insertBefore(toggleWrap, h2.nextSibling);
      } else {
        head.appendChild(toggleWrap);
      }
    }

    const ur = ensureRouteHubState();
    const effMode = getEffectiveRouteMode();
    const isAuto = !ur.modeOverride || ur.modeOverride === "auto";
    const lvl = getActiveCharLevel();

    toggleWrap.innerHTML = `
      <button type="button" class="rh-mode-btn ${effMode === "leveling" ? "active leveling" : ""}" onclick="setRouteModeOverride('leveling')" title="Switch to Alt Leveling Mode (cheap AH greens, weak slot radar, Forever leveling dungeons)">🌱 Leveling</button>
      <button type="button" class="rh-mode-btn ${effMode === "endgame" ? "active endgame" : ""}" onclick="setRouteModeOverride('endgame')" title="Switch to Endgame Mode (MythicSim Droptimizer, Pre-BiS, Pix Xizzix &amp; Phase 1 Raids)">⚔️ Endgame</button>
      <button type="button" class="rh-mode-auto-pill ${isAuto ? "" : "pinned"}" onclick="setRouteModeOverride('auto')" title="${isAuto ? `Auto-selected from Level ${lvl} (<${LEVELING_AUTO_CUTOFF} = Leveling, ${LEVELING_AUTO_CUTOFF}+ = Endgame)` : "Manually pinned for this character — click to return to Auto by level"}">${isAuto ? `Auto · Lv ${lvl}` : "Pinned (Reset)"}</button>
    `;
  }

  function syncRouteToolbarForMode(isLvl) {
    const routePanel = document.getElementById("panel-route");
    if (!routePanel) return;

    // Show/hide endgame-only Spec pill tabs & MythicSim button
    const specTabs = document.getElementById("routeSpec-holy")?.parentElement;
    if (specTabs) specTabs.style.display = isLvl ? "none" : "inline-flex";

    const headButtons = routePanel.querySelectorAll(".card:first-child .card-head button");
    headButtons.forEach(btn => {
      const oc = btn.getAttribute("onclick") || "";
      if (oc.includes("pullRouteFromMythicSimTab")) {
        btn.style.display = isLvl ? "none" : "";
      }
      if (oc.includes("auditMissingEnchantsToRouteUI")) {
        btn.textContent = isLvl ? "✨ Budget Enchants" : "✨ Audit Enchants";
        btn.title = isLvl
          ? "Add cheap, high-ROI leveling enchants for your equipped gear"
          : "Scan your equipped gear for unenchanted slots and add verified Phase 1 enchants";
      }
    });

    // Show/hide Min Gain dropdown (only applies to Endgame HPS/DPS sims)
    const minSel = document.getElementById("routeMinGainSelect");
    if (minSel) minSel.style.display = isLvl ? "none" : "";

    // Rebuild Category Filter Pills cleanly for the active mode
    const filterBar = document.getElementById("routeCategoryFilters");
    if (filterBar) {
      const activeF = (typeof routeFilter !== "undefined" && routeFilter) || "open";
      const pills = isLvl
        ? [
            { val: "open", label: "Open" },
            { val: "all", label: "All" },
            { val: "AH Green / BoE", label: "AH Greens / BoE" },
            { val: "Quest", label: "Quests" },
            { val: "Dungeon", label: "Dungeons" },
            { val: "Crafted / Vendor", label: "Crafted / Vendor" },
            { val: "Enchant", label: "Enchants", id: "routeEnchFilterBtn" }
          ]
        : [
            { val: "open", label: "Open" },
            { val: "all", label: "All" },
            { val: "Dungeon", label: "Dungeons" },
            { val: "Quest", label: "Quests" },
            { val: "Pix Xizzix", label: "Pix Xizzix" },
            { val: "Raid", label: "Raids" },
            { val: "Crafted / AH", label: "Crafted / AH" },
            { val: "Reputation", label: "Reputation" },
            { val: "Enchant", label: "Enchants", id: "routeEnchFilterBtn" }
          ];

      const validVals = new Set(pills.map(p => p.val));
      const effectiveFilter = validVals.has(activeF) ? activeF : "open";
      if (typeof routeFilter !== "undefined" && routeFilter !== effectiveFilter) {
        routeFilter = effectiveFilter;
      }

      filterBar.innerHTML = pills.map(p =>
        `<button class="pill-tab ${p.val === effectiveFilter ? "active" : ""}" ${p.id ? `id="${p.id}"` : ""} onclick="setRouteFilter('${p.val}', this)">${esc(p.label)}</button>`
      ).join("");
    }
  }

  // ---------------------------------------------------------------------------
  // 9. Build Leveling Mode Companion UI (Hero + Radar + Suffixes + Dungeons)
  // ---------------------------------------------------------------------------
  function buildLevelingCompanionHtml(route) {
    const c = (state && state.character) || {};
    const lvl = getActiveCharLevel();
    const cls = getActiveClassTitle();
    const prof = getActiveClassProfile();
    const armorLabel = lvl >= 40 ? prof.armorLabel40Plus : prof.armorLabelPre40;
    const ur = ensureRouteHubState();
    const curBudget = ur.levelingBudget || "normal";
    const minReq = Math.max(1, lvl - 4);
    const maxReq = Math.min(60, lvl + 2);
    const { flagged } = analyzeLevelingSlots();
    const dungeons = getDungeonsForLevel(lvl);

    const budgetOptsHtml = BUDGET_OPTIONS.map(b =>
      `<option value="${b.id}" ${b.id === curBudget ? "selected" : ""}>${esc(b.label)}</option>`
    ).join("");

    const radarHtml = flagged.length
      ? `<div class="rh-radar-list">${flagged.slice(0, 8).map(f => `
          <div class="rh-radar-item ${f.prioClass}">
            <div class="rh-radar-top">
              <span class="rh-radar-slot">${esc(f.label)}</span>
              <span class="tag ${f.tagClass}">${esc(f.reason)}</span>
            </div>
            <div class="rh-radar-cur" title="${esc(f.currentText)}">${esc(f.currentText)}</div>
            <div class="rh-radar-actions">
              <button type="button" class="mini-btn green" onclick="routeHubOpenWowheadAh('${f.slotId}')" title="Browse Lv ${minReq}–${maxReq} greens &amp; blues for ${esc(f.label)} on Wowhead Forever">🔍 AH Greens (${minReq}–${maxReq})</button>
              <button type="button" class="mini-btn" onclick="routeHubCopySuffix('${esc(prof.suffixes[0]?.term || "of the Bear")}')" title="Copy top suffix for Auctionator">📋 Suffix</button>
            </div>
          </div>
        `).join("")}</div>`
      : `<div class="rh-tip-box" style="color:var(--green);">✅ Every core gear slot looks solid for Level ${lvl}! Focus on keeping your ${esc(prof.weaponTypeLabel)} current or ask Gemini for your next 5-level dungeon &amp; quest targets.</div>`;

    const suffixChipsHtml = (prof.suffixes || []).map(sfx => `
      <button type="button" class="rh-suffix-chip" onclick="routeHubCopySuffix('${esc(sfx.term)}')" title="Click to copy &quot;${esc(sfx.term)}&quot; for the in-game AH / Auctionator">
        <span>"${esc(sfx.term)}"</span>
        <span class="rh-sfx-stat">${esc(sfx.stat)}</span>
      </button>
    `).join("");

    const dungHtml = dungeons.length
      ? `<div class="rh-dungeon-strip">
          <span style="font-size:11px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:0.04em;">🏰 Dungeons Near Lv ${lvl}:</span>
          ${dungeons.map(d => {
            const whUrl = `https://www.wowhead.com/forever/search?q=${encodeURIComponent(d.name)}`;
            return `<button type="button" class="rh-dungeon-chip ${d.foreverNew ? "forever-new" : ""}" onclick="openSite('${esc(whUrl)}')" title="${esc(d.zone)} · Click to inspect loot &amp; quests on Wowhead Forever">
              <strong>${esc(d.name)}</strong>
              <span style="color:var(--gold);font-weight:700;">${d.min}–${d.max}</span>
              ${d.foreverNew ? `<span class="forever-pill" style="margin-left:1px;">FOREVER</span>` : ""}
            </button>`;
          }).join("")}
          <button type="button" class="mini-btn accent" style="margin-left:auto;" onclick="openSite('https://foreverchanges.pro/dungeons')">All Dungeons ↗</button>
        </div>`
      : "";

    const savedNote = (route && route.steps && route.steps.length)
      ? `<div style="margin-top:6px;font-size:11.5px;color:#a7f3d0;"><strong>Saved Shopping List:</strong> ${esc(route.summary || `${route.steps.length} leveling targets tracked below`)}</div>`
      : "";

    return `
      <div class="rh-lvl-hero">
        <div class="rh-lvl-hero-left">
          <div class="rh-lvl-hero-title">
            <span>🌱 ${esc(c.name || cls)} — Level ${lvl} ${esc(cls)} Leveling Path</span>
            <span class="tag green">${esc(armorLabel)}</span>
            <span class="tag gold">${Number(c.gold || 0).toLocaleString()}g Available</span>
          </div>
          <p class="rh-lvl-hero-sub">
            <strong>Stat Priority:</strong> ${esc(prof.statPriority)} · Showing cheap AH greens &amp; upgrades for <strong>Lv ${minReq}–${maxReq}</strong> (no endgame MythicSim clutter).
          </p>
          ${savedNote}
        </div>
        <div class="rh-lvl-hero-actions">
          <select class="rh-budget-select" onchange="setLevelingBudget(this.value)" title="Gold budget for AI AH shopping recommendations">
            ${budgetOptsHtml}
          </select>
          <button type="button" class="bar-btn purple" onclick="askGeminiLevelingUpgrades()" title="Generate a cheap AH green + quest/dungeon shopping list in Gemini and save it with 💾 Route">✨ AI AH Shopping List</button>
          <button type="button" class="bar-btn accent" onclick="openSite('https://timesaver.gg/tools/wow-forever/upgrade-finder')" title="Open Timesaver's live WoW: Forever Lv 10–59 Upgrade Finder">🎯 Timesaver Finder</button>
          <button type="button" class="bar-btn" onclick="openSite('https://timesaver.gg/tools/wow-forever/leveling-gear')" title="Open Timesaver's 1–60 Leveling Gear by class/spec">📚 1–60 Gear</button>
        </div>
      </div>

      <div class="rh-lvl-grid">
        <div class="rh-panel-box">
          <div class="rh-panel-head">
            <strong>🎯 Weak &amp; Empty Slot Radar <span class="tag ${flagged.length ? "holy" : "green"}" style="margin-left:5px;">${flagged.length} Slot${flagged.length === 1 ? "" : "s"} to Upgrade</span></strong>
            <div class="rh-browse-row">
              <button type="button" class="mini-btn green" onclick="routeHubOpenWowheadAh('mainhand')" title="Browse Lv ${minReq}–${maxReq} weapons on Wowhead Forever">⚔️ Weapons (${minReq}–${maxReq})</button>
              <button type="button" class="mini-btn accent" onclick="routeHubOpenWowheadAh('all_armor')" title="Browse all Lv ${minReq}–${maxReq} ${esc(armorLabel)} greens on Wowhead Forever">🛡️ All ${esc(lvl >= 40 ? prof.armor40Plus.toUpperCase() : prof.armorPre40.toUpperCase())} Greens</button>
            </div>
          </div>
          ${radarHtml}
        </div>

        <div class="rh-panel-box">
          <div class="rh-panel-head">
            <strong>🏷️ Cheap AH Suffixes (${esc(cls)})</strong>
            <button type="button" class="mini-btn gold" onclick="routeHubCopyAuctionatorList()" title="Copies a level-, armor-, weapon-, Uncommon-, and budget-filtered Auctionator Shopping List (Import in Auctionator → Shopping)">📋 Copy Auctionator List</button>
          </div>
          <div style="font-size:11.3px;color:var(--muted);">Click any suffix to copy it straight for the AH search bar (filter to <strong>Uncommon</strong> &amp; <strong>Lv ${minReq}–${maxReq}</strong>):</div>
          <div class="rh-suffix-chips">${suffixChipsHtml}</div>
          <div class="rh-tip-box"><strong>💡 ${esc(cls)} Leveling Tip:</strong> ${esc(prof.tip)}</div>
        </div>
      </div>

      ${dungHtml}
    `;
  }

  // ---------------------------------------------------------------------------
  // 10. Unified renderUpgradeRoute() — Cleanly Powers Both Leveling & Endgame
  // ---------------------------------------------------------------------------
  const origRenderUpgradeRoute = window.renderUpgradeRoute;

  window.renderUpgradeRoute = function () {
    const ur = ensureRouteHubState();
    const isLvl = isLevelingModeActive();

    window.updateDynamicSpecLabels();
    ensureModeToggleInRouteHeader();
    syncRouteToolbarForMode(isLvl);

    // ENDGAME MODE: run original renderer, then scrub any remaining "HOLY" / "SHADOW" bleed!
    if (!isLvl) {
      if (typeof origRenderUpgradeRoute === "function") {
        origRenderUpgradeRoute.apply(this, arguments);
      }

      // Fix "No HOLY Upgrade Route Saved Yet" & "Active HOLY Upgrade Route" for non-Priest characters
      if (!isPriestActive()) {
        const sp = ur.activeSpec === "shadow" ? "shadow" : "holy";
        const displaySpec = getRouteSpecDisplayName(sp);
        const sumMount = document.getElementById("routeSummaryMount");
        if (sumMount) {
          const strong = sumMount.querySelector(".route-summary-banner strong");
          if (strong) {
            if (/^No\s+(HOLY|SHADOW)\s+Upgrade Route Saved Yet$/i.test(strong.textContent.trim())) {
              strong.textContent = `No ${displaySpec.toUpperCase()} Upgrade Route Saved Yet`;
            } else if (/^Active\s+(HOLY|SHADOW)\s+Upgrade Route$/i.test(strong.textContent.trim())) {
              strong.textContent = `Active ${displaySpec.toUpperCase()} Upgrade Route`;
            }
          }
        }
      }
      window.updateRouteBadge();
      return;
    }

    // LEVELING MODE: render Leveling Companion + Leveling Checklist Table
    const route = ur.leveling;
    const viewMode = ["ranked", "byslot", "grouped"].includes(ur.viewMode) ? ur.viewMode : "ranked";
    ["ranked", "byslot", "grouped"].forEach(m => {
      const el = document.getElementById(`routeView-${m}`);
      if (el) el.classList.toggle("active", viewMode === m);
    });

    const steps = route.steps || [];
    const doneCount = steps.filter(s => s.done).length;
    const progTag = document.getElementById("routeProgressTag");
    if (progTag) {
      progTag.textContent = steps.length
        ? `${doneCount} / ${steps.length} obtained`
        : `Leveling Mode · Lv ${getActiveCharLevel()}`;
    }

    const enchBtn = document.getElementById("routeEnchFilterBtn");
    if (enchBtn) {
      const openEnch = steps.filter(s => s.category === "Enchant" && !s.done).length;
      const totalEnch = steps.filter(s => s.category === "Enchant").length;
      enchBtn.textContent = totalEnch > 0 ? `Enchants (${openEnch}/${totalEnch})` : "Enchants";
    }
    window.updateRouteBadge();

    // Mount Leveling Hero + Radar + Suffixes + Dungeons
    const sumMount = document.getElementById("routeSummaryMount");
    if (sumMount) {
      sumMount.innerHTML = buildLevelingCompanionHtml(route);
    }

    // Filter & render saved leveling checklist steps
    const activeF = (typeof routeFilter !== "undefined" && routeFilter) || "open";
    const routeQ = ((document.getElementById("routeSearchInput")?.value) || "").trim().toLowerCase();
    const filtered = steps.filter(s => {
      if (activeF === "open" && s.done) return false;
      if (activeF !== "all" && activeF !== "open" && s.category !== activeF) return false;
      if (routeQ) {
        const hay = `${s.item} ${s.source} ${s.slot} ${s.notes} ${s.category}`.toLowerCase();
        if (!hay.includes(routeQ)) return false;
      }
      return true;
    });

    const slotRankMap = typeof computeSlotRanks === "function" ? computeSlotRanks(steps) : new Map();
    const mount = document.getElementById("routeStepsMount");
    if (!mount) return;

    if (!filtered.length) {
      mount.innerHTML = `
        <div class="card">
          <div class="card-body" style="text-align:center;color:var(--muted);padding:20px;line-height:1.55;">
            ${steps.length
              ? `No leveling targets match this filter (switch to <strong>All</strong> or clear search).`
              : `No saved AH / leveling shopping list yet. Click <strong style="color:var(--shadow);">✨ AI AH Shopping List</strong> above → once Gemini replies, click <strong style="color:var(--green);">💾 Route</strong> in the Gemini header (or use <strong>⚙️ More → ➕ Add Manual Target</strong>) to track cheap items as you level!`}
          </div>
        </div>
      `;
    } else if (viewMode === "ranked") {
      mount.innerHTML = `
        <div class="card">
          <table>
            <thead>
              <tr>
                <th style="width:36px;text-align:center;">Got</th>
                <th style="width:48px;">Prio</th>
                <th>Item / AH Target &amp; Tip</th>
                <th>Type</th>
                <th>Source / Price</th>
                <th>Level / Impact</th>
                <th style="text-align:right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(s => renderRouteRowHtml(s, slotRankMap)).join("")}
            </tbody>
          </table>
        </div>
      `;
    } else if (viewMode === "byslot") {
      const slotGroups = new Map();
      filtered.forEach(s => {
        const sl = (s.slot || (s.category === "Enchant" ? "Enchants" : "Other")).trim();
        if (!slotGroups.has(sl)) slotGroups.set(sl, []);
        slotGroups.get(sl).push(s);
      });
      const loadoutMap = getPrimaryGearMapForActiveChar();
      mount.innerHTML = `<div class="slot-upgrade-grid">` + [...slotGroups.entries()].map(([slotLabel, list]) => {
        const slotKey = typeof mapSlotName === "function" ? mapSlotName(slotLabel) : null;
        const eq = slotKey ? loadoutMap[slotKey] : null;
        const eqName = eq && (eq.name || (eq.id ? `Item #${eq.id}` : "")) || "";
        const eqIlvl = eq && eq.ilvl ? ` (ilvl ${eq.ilvl})` : "";
        return `
          <div class="slot-upgrade-card">
            <div class="slot-upgrade-head">
              <strong style="color:#fff;font-size:13.5px;">🛡️ ${esc(slotLabel)}</strong>
              <span class="tag green">${list.length} Target${list.length === 1 ? "" : "s"}</span>
            </div>
            ${eqName ? `<div class="slot-equipped-bar"><span>Equipped: <strong>${esc(eqName)}</strong>${esc(eqIlvl)}</span></div>` : `<div class="slot-equipped-bar"><span style="color:var(--gold);">Currently Empty</span></div>`}
            <table>
              <tbody>
                ${list.slice(0, 5).map(s => {
                  const whUrl = s.itemId
                    ? `https://www.wowhead.com/forever/item=${s.itemId}`
                    : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(s.item)}`;
                  return `
                    <tr class="${s.done ? "done" : ""}">
                      <td style="width:32px;text-align:center;" class="keep-bright"><input type="checkbox" ${s.done ? "checked" : ""} onchange="toggleRouteStep('${s.id}', this.checked)" /></td>
                      <td>
                        ${renderRouteItemTitleHtml(s)}
                        <div style="font-size:11px;color:var(--muted);margin-top:1px;">${esc(s.source || "—")}</div>
                      </td>
                      <td class="route-gain" style="text-align:right;">${esc(s.gain || "—")}</td>
                      <td class="keep-bright" style="text-align:right;white-space:nowrap;">
                        <button class="mini-btn accent" onclick="openSite('${esc(whUrl)}')" title="Look up on Wowhead Forever">🔍</button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `;
      }).join("") + `</div>`;
    } else {
      const groups = new Map();
      filtered.forEach(s => {
        const baseSrc = String(s.source || s.category || "Other").split(/\s+[—–-]\s+/)[0].trim() || "Other";
        if (!groups.has(baseSrc)) groups.set(baseSrc, []);
        groups.get(baseSrc).push(s);
      });
      mount.innerHTML = [...groups.entries()].map(([srcName, list]) => {
        const openCnt = list.filter(x => !x.done).length;
        return `
          <div class="route-group-card">
            <div class="route-group-head">
              <strong style="color:#fff;font-size:13.5px;">📍 ${esc(srcName)}</strong>
              <span class="tag ${openCnt === 0 ? "green" : "gold"}">${openCnt} open / ${list.length} total</span>
            </div>
            <table>
              <tbody>
                ${list.map(s => renderRouteRowHtml(s, slotRankMap)).join("")}
              </tbody>
            </table>
          </div>
        `;
      }).join("");
    }

    // Raw AI notes & History for leveling bucket
    const notesCard = document.getElementById("routeRawNotesCard");
    if (notesCard) {
      if (route.rawNotes && route.rawNotes.trim().length > 40) {
        notesCard.style.display = "block";
        const pre = document.getElementById("routeRawNotesPre");
        if (pre) pre.textContent = route.rawNotes;
      } else {
        notesCard.style.display = "none";
      }
    }

    const hist = route.history || [];
    const histCard = document.getElementById("routeHistoryCard");
    if (histCard) {
      if (hist.length) {
        histCard.style.display = "block";
        const cntEl = document.getElementById("routeHistoryCount");
        if (cntEl) cntEl.textContent = String(hist.length);
        const listEl = document.getElementById("routeHistoryList");
        if (listEl) {
          listEl.innerHTML = hist.map((h, idx) => {
            const dt = h.savedAt ? new Date(h.savedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Earlier";
            return `
              <div class="route-history-row">
                <div>
                  <strong style="color:#fff;">${esc(dt)}</strong>
                  ${h.equippedScore ? `<span class="tag accent" style="margin-left:6px;">${esc(h.equippedScore)}</span>` : ""}
                  <span class="tag muted" style="margin-left:6px;">${h.doneCount || 0}/${h.stepCount || 0} obtained</span>
                  ${h.summary ? `<div style="color:var(--muted);font-size:11.5px;margin-top:2px;">${esc(h.summary)}</div>` : ""}
                </div>
                <button class="mini-btn accent" onclick="restoreRouteHistory(${idx})">Restore</button>
              </div>
            `;
          }).join("");
        }
      } else {
        histCard.style.display = "none";
      }
    }

    if (typeof refreshWowhead === "function") setTimeout(refreshWowhead, 60);
  };

  // Re-run cleanly once app.js finishes init()
  function bootstrapRouteHub() {
    if (typeof state === "object" && state) {
      ensureRouteHubState();
      window.updateDynamicSpecLabels();
      window.renderUpgradeRoute();
    }
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", () => setTimeout(bootstrapRouteHub, 260));
  } else {
    setTimeout(bootstrapRouteHub, 260);
  }
})();
