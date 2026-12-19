// ==============================================================================
// Custom Gear Lists & BiS Planner Tab (v1.16.0)
// • Create, duplicate, rename & delete custom 17-slot gear sets per character
// • Auto-detects Equipped & Bag/Alt-Set ownership from synced /msim & addon data
// • Live Wowhead Forever (dataEnv=16) ID, quality, ilvl & tooltip resolution
// • Smart Import modal: paste directly from Google Sheets (TSV/CSV), JSON, or Gemini
// • 1-click Push missing targets to Upgrade Route & 1-click Gemini Set Audit
// • Strictly uses HTML modals + setViewsSuspended(true/false) — zero native dialogs
// ==============================================================================
(function () {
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

  let glStatusFilter = "all"; // all | missing | obtained
  let glCategoryFilter = "all";
  let glSearchText = "";
  let glEditingSlotId = null;
  let glSetModalMode = "create"; // create | edit
  let glLastParsedImport = null;

  // ---------------------------------------------------------------------------
  // Starter Presets (WoW: Forever Phase 1 Verified — Non-Tailor Friendly!)
  // ---------------------------------------------------------------------------
  function buildPresetSlots(templateKey) {
    if (templateKey === "holy_p1_raid") {
      return {
        head: { name: "Halo of Conviction", source: "Onyxia's Lair — Onyxia (T1 Token)", category: "Raid", enchant: "Arcanum of Focus (+8 Healing/SP)", alt: "Virtuous Crown (T0.5)", notes: "5pc T1 bonus (-1s PoM & Penance CD)" },
        neck: { name: "Whisperchain Amulet", source: "Hyjal Summit — Kathris", category: "Raid", enchant: "Enchant Necklace - Healing Power", alt: "Shockseed Amulet (Hyjal) / Animated Chain Necklace", notes: "Check DoubleZug/MythicSim vs Shockseed" },
        shoulder: { name: "Pauldrons of Conviction", source: "Hyjal Summit — Kathris (T1 / Tailoring)", category: "Raid", enchant: "", alt: "Spritewing Mantle / Shoulders of the First Priestess", notes: "5pc T1 core slot" },
        back: { name: "Shroud of Vitality", source: "Hyjal Summit — Elder Minderel", category: "Raid", enchant: "Enchant Cloak - Superior Defense (+70 Armor)", alt: "Hide of the Wild (BoE LW)", notes: "Strongest Phase 1 healer cloak" },
        chest: { name: "Robes of Conviction", source: "Hyjal Summit — Old Gloomlurker / Wild King (T1)", category: "Raid", enchant: "Enchant Chest - Greater Stats (+4 All) / Major Int", alt: "Robe of Unseen Whispers (Hyjal)", notes: "Best non-Tailor chest to lock 5pc T1" },
        wrist: { name: "Shackles of Lost Sisters", source: "Hyjal Summit — Kathris", category: "Raid", enchant: "Enchant Bracer - Healing Power (+24)", alt: "Specterskin Bracers (Hyjal — Gharalis)", notes: "High throughput + regen bracers" },
        hands: { name: "Handguards of Conviction", source: "Barrow Deeps / Hyjal (T1 / Tailoring)", category: "Raid", enchant: "Enchant Gloves - Minor Haste (+1%)", alt: "Last Seer's Handwraps (Hyjal)", notes: "5pc T1 core slot" },
        waist: { name: "Belt of Restorative Gales", source: "Hyjal Summit — Sylvestris Dusksong", category: "Raid", enchant: "", alt: "Stagspeaker Sash (Hyjal) / Penitent's Cinch (Pix)", notes: "Clear upgrade over Pix belt" },
        legs: { name: "Lucid Slumber Leggings", source: "Hyjal Summit — Nythus", category: "Raid", enchant: "Arcanum of Focus (+8 Healing/SP)", alt: "Leggings of Conviction (T1) / Moonwoven Leggings", notes: "Swap to T1 Legs if using Blackthorne Boots" },
        feet: { name: "Boots of Conviction", source: "Hyjal Summit — Tracker Stillwind (T1 / Tailoring)", category: "Raid", enchant: "Enchant Boots - Speed (+8% Move Speed)", alt: "Blackthorne Boots / Moonstep Slippers (Hyjal)", notes: "Completes 5pc T1 while keeping Lucid Slumber Legs" },
        ring1: { name: "Astraea's Promise", source: "Hyjal Summit — Time-Lost Battalion (ilvl 75)", category: "Raid", enchant: "", alt: "Warden's Signet of Resolve (Watchers)", notes: "Top Phase 1 healer ring" },
        ring2: { name: "Votive Ring", source: "Hyjal Summit — Bandalar", category: "Raid", enchant: "", alt: "Blessed Band of Light (Pix Xizzix, 75 Reals)", notes: "Pairs with Astraea's Promise" },
        trinket1: { id: 272439, name: "Serenity Field", source: "Pix Xizzix (Booty Bay — 125 Undermine Reals)", category: "Pix Xizzix", enchant: "", alt: "Royal Seal of Eldre'Thalas", notes: "True Phase 1 BiS (ilvl 65, Unique-Equipped)" },
        trinket2: { name: "Shard of the Scale", source: "Onyxia's Lair — Onyxia", category: "Raid", enchant: "", alt: "Mindtap Talisman (DMW) / DMC: Blue Dragon", notes: "Swap Mindtap/Royal Seal for shorter fights" },
        mainhand: { name: "Gallowsbough", source: "Barrow Deeps — Khalith the Dreadspinner (2H Staff)", category: "Raid", enchant: "Enchant Weapon - Healing Power (+55)", alt: "Matron's Call (Onyxia, post-Dec 14 buff)", notes: "ilvl 70 (+174 Heal, +31 Int, +21 Spi) — Endgame P1 staff" },
        offhand: { name: "(2H Staff Equipped — Gallowsbough)", source: "Only needed if swapping to 1H Matron's Call", category: "Raid", enchant: "", alt: "Despair's End (Hyjal — Nythus) / Lei of the Lifegiver", notes: "Keep clear unless running 1H + OH combo" },
        ranged: { name: "Sorrow's Reflection", source: "Barrow Deeps — Well of Sorrow (ilvl 70)", category: "Raid", enchant: "", alt: "Wand of Pale Light (Hyjal — Anara)", notes: "+22 Heal, +1% Crit" }
      };
    }
    if (templateKey === "holy_p1_preraid") {
      return {
        head: { name: "Virtuous Crown", source: "Tier 0.5 Questline", category: "Quest", enchant: "Arcanum of Focus (+8 Healing/SP)", alt: "Cassandra's Grace", notes: "Huge pre-raid HPS upgrade" },
        neck: { name: "Jeweled Amulet of Cainwyn", source: "World Drop / AH (BoE)", category: "Crafted / AH", enchant: "Enchant Necklace - Healing Power", alt: "Animated Chain Necklace (Strat UD)", notes: "Verify Forever stats before buying" },
        shoulder: { name: "Virtuous Mantle", source: "Tier 0.5 Questline", category: "Quest", enchant: "", alt: "Mooncloth Shoulders (Tailoring BoE)", notes: "Solid T0.5 piece" },
        back: { name: "Hide of the Wild", source: "Leatherworking (BoE / Commission)", category: "Crafted / AH", enchant: "Enchant Cloak - Superior Defense", alt: "Drape of Recovery (Pix Xizzix, 75 Reals)", notes: "Beats Pix cloak on HPS — save Reals!" },
        chest: { name: "Virtuous Robe", source: "Tier 0.5 Questline", category: "Quest", enchant: "Enchant Chest - Greater Stats (+4 All)", alt: "Robes of the Exalted (Strat UD)", notes: "Best non-Tailor pre-raid chest" },
        wrist: { name: "Virtuous Bracers", source: "Tier 0.5 Questline", category: "Quest", enchant: "Enchant Bracer - Healing Power (+24)", alt: "Loomguard Armbraces", notes: "Easy early T0.5 step" },
        hands: { name: "Virtuous Mitts", source: "Tier 0.5 Questline", category: "Quest", enchant: "Enchant Gloves - Minor Haste (+1%)", alt: "Hands of the Exalted Herald (BRD)", notes: "T0.5 core" },
        waist: { id: 272394, name: "Penitent's Cinch", source: "Pix Xizzix (Booty Bay — 100 Undermine Reals)", category: "Pix Xizzix", enchant: "", alt: "Whipvine Cord (DME)", notes: "Best pre-raid waist" },
        legs: { name: "Virtuous Skirt", source: "Tier 0.5 Questline", category: "Quest", enchant: "Arcanum of Focus (+8 Healing/SP)", alt: "Devout Skirt (Scholo) / Senior Designer's Pantaloons", notes: "Hold expensive arcanum until keeper legs" },
        feet: { name: "Virtuous Sandals", source: "Tier 0.5 Questline", category: "Quest", enchant: "Enchant Boots - Speed (+8% Move Speed)", alt: "Omnicast Boots (BRD)", notes: "T0.5 core" },
        ring1: { name: "Warden's Signet of Resolve", source: "The Watchers Reputation", category: "Reputation", enchant: "", alt: "Blessed Band of Light (Pix Xizzix, 75 Reals)", notes: "Huge pre-raid ring" },
        ring2: { name: "Fordring's Seal", source: "Quest: In Dreams (EPL)", category: "Quest", enchant: "", alt: "Band of Mending (Strat Live)", notes: "Guaranteed quest reward" },
        trinket1: { id: 272439, name: "Serenity Field", source: "Pix Xizzix (Booty Bay — 125 Undermine Reals)", category: "Pix Xizzix", enchant: "", alt: "Burst of Knowledge (BRD)", notes: "Priority #1 Pix purchase" },
        trinket2: { name: "Mindtap Talisman", source: "Dire Maul West — Magister Kalendris", category: "Dungeon", enchant: "", alt: "Royal Seal of Eldre'Thalas / DMC: Blue Dragon", notes: "28 HPS in DoubleZug math" },
        mainhand: { name: "Gallowsbough", source: "Barrow Deeps — Khalith", category: "Raid", enchant: "Enchant Weapon - Healing Power (+55)", alt: "The Hammer of Grace + Lei of the Lifegiver", notes: "Already obtained!" },
        offhand: { name: "(2H Staff Equipped)", source: "Skip while using Gallowsbough", category: "Dungeon", enchant: "", alt: "Brightly Glowing Stone / Penelope's Rose", notes: "" },
        ranged: { name: "Lunar Wand of the Prophet", source: "Dungeon / AH", category: "Dungeon", enchant: "", alt: "Banshee Finger (Strat UD) / Mana Channeling Wand", notes: "Until Sorrow's Reflection drops" }
      };
    }
    if (templateKey === "shadow_p1_raid") {
      return {
        head: { name: "Crown of the Shadowed Mind", source: "Phase 1 Raid (Verify T1 Shadow / Onyxia)", category: "Raid", enchant: "Arcanum of Focus (+8 SP)", alt: "Virtuous Shadow Crown (T0.5)", notes: "Target 70 Hit Rating cap (+5/5 Shadow Focus)" },
        neck: { name: "Choker of the Fire Lord / Hyjal Shadow Neck", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "", alt: "Star of Mystaria (Hit)", notes: "Prioritize Hit until 70 Rating" },
        shoulder: { name: "Virtuous Shadow Mantle", source: "Tier 0.5 Questline / Hyjal T1", category: "Quest", enchant: "", alt: "Burial Shawl (Scholo)", notes: "T0.5 Shadow shoulders are strong early" },
        back: { id: 272411, name: "Arcanoweave Cloak", source: "Pix Xizzix (Booty Bay — 75 Undermine Reals)", category: "Pix Xizzix", enchant: "Enchant Cloak - Subtlety / Resistance", alt: "Amplifying Cloak (DMW)", notes: "Great Shadow cloak from Reals" },
        chest: { name: "Tier 1 Shadow Chest / Hyjal Drop", source: "Hyjal Summit", category: "Raid", enchant: "Enchant Chest - Greater Stats (+4 All)", alt: "Robe of Winter Night (Tailoring BoE)", notes: "High Shadow SP" },
        wrist: { name: "Hyjal Caster Bracers", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "Enchant Bracer - Healing/MP5", alt: "Dryad's Wrist Bindings (WSG)", notes: "" },
        hands: { name: "Felcloth Gloves", source: "Tailoring (BoE / AH)", category: "Crafted / AH", enchant: "Enchant Gloves - Shadow Power / Minor Haste", alt: "T1 Shadow Hands", notes: "Easy Shadow SP craft" },
        waist: { id: 272393, name: "Magician's Cord", source: "Pix Xizzix (Booty Bay — 100 Undermine Reals)", category: "Pix Xizzix", enchant: "", alt: "Ban'thok Sash (BRD — Hit)", notes: "Strong Shadow belt" },
        legs: { name: "Hyjal Shadow Leggings / T1 Shadow", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "Arcanum of Focus (+8 SP)", alt: "Skyshroud Leggings (LBRS)", notes: "" },
        feet: { name: "T1 Shadow Boots / Hyjal Drop", source: "Hyjal Summit", category: "Raid", enchant: "Enchant Boots - Speed (+8% Move Speed)", alt: "Maleki's Footwraps (Strat UD)", notes: "" },
        ring1: { id: 272406, name: "Channeler's Ring", source: "Pix Xizzix (Booty Bay — 75 Undermine Reals)", category: "Pix Xizzix", enchant: "", alt: "Maiden's Circle", notes: "75 Reals ilvl 65 Shadow ring" },
        ring2: { name: "Hyjal Caster Ring", source: "Hyjal Summit", category: "Raid", enchant: "", alt: "Songstone of Ironforge / Eye of Orgrimmar", notes: "" },
        trinket1: { id: 272438, name: "Weakness Analyzer", source: "Pix Xizzix (Booty Bay — 125 Undermine Reals)", category: "Pix Xizzix", enchant: "", alt: "Briarwood Reed (UBRS)", notes: "BiS Shadow Real trinket" },
        trinket2: { name: "Burst of Knowledge / Raid DPS Trinket", source: "BRD / Phase 1 Raid", category: "Dungeon", enchant: "", alt: "Eye of the Beast (Quest)", notes: "" },
        mainhand: { name: "Phase 1 Raid Caster Staff / Dagger", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "Enchant Weapon - Spell Power (+30 SP)", alt: "Rod of the Ogre Magi (DMN)", notes: "" },
        offhand: { name: "Raid Caster Off-Hand (if 1H)", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "", alt: "Tome of Shadow Force (AV)", notes: "" },
        ranged: { name: "Skul's Ghastly Touch / Raid Shadow Wand", source: "Stratholme / Barrow Deeps", category: "Dungeon", enchant: "", alt: "Bonecreeper Stylus (Scholo)", notes: "" }
      };
    }
    if (templateKey === "from_equipped") {
      const out = {};
      const ch = (typeof state === "object" && state && state.character) || {};
      const activeLk = ch.activeLoadout || "holy";
      const eqMap = (ch.loadouts && ch.loadouts[activeLk]) || {};
      SLOTS.forEach(s => {
        const it = eqMap[s.id];
        if (it && (it.name || it.id)) {
          out[s.id] = {
            id: it.id ? Number(it.id) : null,
            name: it.name || (it.id ? `Item #${it.id}` : ""),
            ilvl: it.ilvl || "",
            quality: it.quality || "",
            stats: it.stats || "",
            source: "Copied from Equipped Gear",
            category: "PvP / Other",
            enchant: it.enchant || "",
            alt: "",
            notes: ""
          };
        }
      });
      return out;
    }
    return {};
  }

  // ---------------------------------------------------------------------------
  // Helpers & Per-Character State Storage
  // ---------------------------------------------------------------------------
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

  function getActiveCharKey() {
    if (typeof state !== "object" || !state) return "default";
    if (state.activeCharKey) return String(state.activeCharKey);
    const nm = (state.character && state.character.name) ? String(state.character.name).trim() : "default";
    return nm.toLowerCase().replace(/[^a-z0-9_-]+/g, "_") || "default";
  }

  function isActiveCharPriest() {
    if (typeof state !== "object" || !state) return true;
    const rc = String((state.character && state.character.raceClass) || "").toLowerCase();
    const cls = String((state.altMeta && state.altMeta.className) || "").toLowerCase();
    if (!rc && !cls) return true;
    return rc.includes("priest") || cls.includes("priest");
  }

  function getCharBucket() {
    if (typeof state !== "object" || !state) return { activeSetId: null, sets: [] };
    if (!state.gearListsByChar || typeof state.gearListsByChar !== "object") {
      state.gearListsByChar = {};
    }
    const key = getActiveCharKey();
    if (!state.gearListsByChar[key]) {
      const sets = [];
      if (isActiveCharPriest()) {
        sets.push({
          id: "gl_holy_p1_raid",
          name: "Holy — Phase 1 Raid BiS",
          specRole: "holy",
          description: "Non-Tailor 5pc Tier 1 (Vestments of Conviction: -1s PoM & Penance CD) + Gallowsbough + Serenity Field. Edit any slot or paste from Discord sheets anytime.",
          updatedAt: Date.now(),
          slots: buildPresetSlots("holy_p1_raid")
        });
        sets.push({
          id: "gl_holy_p1_preraid",
          name: "Holy — Pre-Raid / T0.5",
          specRole: "holy",
          description: "Realistic Phase 1 stepping stones (T0.5 Virtuous core, Hide of the Wild, Pix Xizzix Serenity Field & Penitent's Cinch, Watchers rep ring).",
          updatedAt: Date.now(),
          slots: buildPresetSlots("holy_p1_preraid")
        });
      }
      state.gearListsByChar[key] = {
        activeSetId: sets[0] ? sets[0].id : null,
        sets
      };
      persist();
    }
    const bucket = state.gearListsByChar[key];
    if (!Array.isArray(bucket.sets)) bucket.sets = [];
    if (bucket.sets.length > 0 && !bucket.sets.some(s => s.id === bucket.activeSetId)) {
      bucket.activeSetId = bucket.sets[0].id;
    }
    return bucket;
  }

  function getActiveSet() {
    const bucket = getCharBucket();
    if (!bucket.sets.length) return null;
    return bucket.sets.find(s => s.id === bucket.activeSetId) || bucket.sets[0];
  }

  // ---------------------------------------------------------------------------
  // Owned / Equipped Auto-Detection Engine
  // ---------------------------------------------------------------------------
  function buildOwnedIndex() {
    const equippedIds = new Set();
    const equippedNames = new Set();
    const equippedBySlot = {};
    const allOwnedIds = new Set();
    const allOwnedNames = new Set();

    const ch = (typeof state === "object" && state && state.character) || {};
    const loadouts = ch.loadouts || {};
    const activeLk = ch.activeLoadout || "holy";
    const activeMap = loadouts[activeLk] || {};

    function addToSet(it, idSet, nameSet) {
      if (!it) return;
      if (it.id) idSet.add(Number(it.id));
      const nm = normName(it.name);
      if (nm && !/^item \d+$/.test(nm)) nameSet.add(nm);
    }

    SLOTS.forEach(s => {
      const eq = activeMap[s.id];
      if (eq) {
        equippedBySlot[s.id] = eq;
        addToSet(eq, equippedIds, equippedNames);
        addToSet(eq, allOwnedIds, allOwnedNames);
      }
    });

    Object.entries(loadouts).forEach(([lk, map]) => {
      if (!map || typeof map !== "object") return;
      Object.values(map).forEach(it => addToSet(it, allOwnedIds, allOwnedNames));
    });

    (ch.bagItems || []).forEach(it => addToSet(it, allOwnedIds, allOwnedNames));

    // Also inspect Pix Xizzix fallback IDs if item name wasn't resolved yet
    if (typeof PIX_XIZZIX_CASTER_ITEMS !== "undefined" && Array.isArray(PIX_XIZZIX_CASTER_ITEMS)) {
      PIX_XIZZIX_CASTER_ITEMS.forEach(p => {
        if (equippedIds.has(Number(p.id))) equippedNames.add(normName(p.name));
        if (allOwnedIds.has(Number(p.id))) allOwnedNames.add(normName(p.name));
      });
    }

    return { equippedIds, equippedNames, equippedBySlot, allOwnedIds, allOwnedNames };
  }

  function evaluateSlotStatus(slotId, entry, owned) {
    if (!entry || (!entry.name && !entry.id)) {
      return { state: "empty", label: "Empty", obtained: false, equippedItem: owned.equippedBySlot[slotId] || null };
    }
    const nm = normName(entry.name);
    const idNum = entry.id ? Number(entry.id) : 0;

    // Special placeholder detection like "(2H Staff Equipped...)"
    if (/^\(2h staff/i.test(String(entry.name || "").trim())) {
      const mh = owned.equippedBySlot.mainhand;
      const hasMh = !!(mh && (mh.name || mh.id));
      return { state: hasMh ? "equipped" : "missing", label: hasMh ? "2H Covered" : "Optional", obtained: hasMh, equippedItem: owned.equippedBySlot[slotId] || null };
    }

    const isEq = (idNum > 0 && owned.equippedIds.has(idNum)) || (nm && owned.equippedNames.has(nm));
    if (isEq) {
      return { state: "equipped", label: "Equipped", obtained: true, equippedItem: owned.equippedBySlot[slotId] || null };
    }
    const isBag = (idNum > 0 && owned.allOwnedIds.has(idNum)) || (nm && owned.allOwnedNames.has(nm));
    if (isBag) {
      return { state: "bags", label: "In Bags / Set", obtained: true, equippedItem: owned.equippedBySlot[slotId] || null };
    }
    if (entry.manualObtained) {
      return { state: "manual", label: "Obtained", obtained: true, equippedItem: owned.equippedBySlot[slotId] || null };
    }

    // Check if any listed Alt item is owned
    let altOwned = false;
    if (entry.alt) {
      const parts = String(entry.alt).split(/[\/,|;]+/).map(x => normName(x)).filter(Boolean);
      altOwned = parts.some(p => p.length >= 4 && (owned.equippedNames.has(p) || owned.allOwnedNames.has(p)));
    }
    if (altOwned) {
      return { state: "alt-owned", label: "Alt Owned", obtained: false, equippedItem: owned.equippedBySlot[slotId] || null };
    }
    return { state: "missing", label: "Missing", obtained: false, equippedItem: owned.equippedBySlot[slotId] || null };
  }

  function computeSetProgress(setObj, owned) {
    if (!setObj || !setObj.slots) return { obtained: 0, total: 0, missingByCat: {} };
    let obtained = 0;
    let total = 0;
    const missingByCat = {};
    SLOTS.forEach(s => {
      const entry = setObj.slots[s.id];
      if (!entry || (!entry.name && !entry.id)) return;
      if (/^\(2h staff/i.test(String(entry.name || "").trim())) return;
      total += 1;
      const st = evaluateSlotStatus(s.id, entry, owned);
      if (st.obtained) {
        obtained += 1;
      } else {
        const cat = entry.category || "PvP / Other";
        missingByCat[cat] = (missingByCat[cat] || 0) + 1;
      }
    });
    return { obtained, total, missingByCat };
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

  // ---------------------------------------------------------------------------
  // Modal Open / Close Helpers (Respects WebContentsView Suspension!)
  // ---------------------------------------------------------------------------
  function showGlModal(id) {
    if (typeof openModal === "function") {
      openModal(id);
      return;
    }
    if (window.wowHub && typeof window.wowHub.setViewsSuspended === "function") {
      window.wowHub.setViewsSuspended(true);
    }
    const el = document.getElementById(id);
    if (el) el.classList.add("open");
  }

  function hideGlModals() {
    if (typeof closeAllModals === "function") {
      closeAllModals();
      return;
    }
    document.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
    if (window.wowHub && typeof window.wowHub.setViewsSuspended === "function") {
      window.wowHub.setViewsSuspended(false);
    }
    if (typeof pushLayoutBounds === "function") pushLayoutBounds();
  }

  // ---------------------------------------------------------------------------
  // DOM Injection (Sidebar Button, Main Panel, 3 HTML Modals)
  // ---------------------------------------------------------------------------
  function ensureDomMounted() {
    // 1. Sidebar Nav Item (right after nav-route)
    if (!document.getElementById("nav-gearlists")) {
      const navRoute = document.getElementById("nav-route");
      if (navRoute && navRoute.parentNode) {
        const btn = document.createElement("button");
        btn.className = "side-item";
        btn.id = "nav-gearlists";
        btn.setAttribute("onclick", "switchMode('gearlists')");
        btn.innerHTML = `<span class="side-item-left"><span>🎯</span><span class="side-item-label">Gear Lists</span></span><span class="side-badge" id="badge-gearlists">0/17</span>`;
        navRoute.parentNode.insertBefore(btn, navRoute.nextSibling);
      }
    }

    // 2. Main Local Panel (right after panel-route)
    if (!document.getElementById("panel-gearlists")) {
      const panelRoute = document.getElementById("panel-route");
      const mainStage = document.querySelector("main.main-stage");
      if (mainStage) {
        const sec = document.createElement("section");
        sec.className = "local-panel";
        sec.id = "panel-gearlists";
        sec.innerHTML = `<div class="panel-inner" id="gearListsPanelMount"></div>`;
        if (panelRoute && panelRoute.parentNode === mainStage) {
          mainStage.insertBefore(sec, panelRoute.nextSibling);
        } else {
          mainStage.appendChild(sec);
        }
      }
    }

    // 3. Modals
    if (!document.getElementById("glSlotModal")) {
      const wrap = document.createElement("div");
      wrap.innerHTML = `
        <!-- MODAL: EDIT GEAR LIST SLOT -->
        <div class="modal-backdrop" id="glSlotModal">
          <div class="modal">
            <div class="modal-head">
              <h3 id="glSlotModalTitle">Edit Gear List Slot</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <form onsubmit="glSaveSlotForm(event)">
              <div class="modal-body">
                <div class="field">
                  <label>Wowhead Forever Item URL or Item ID (Optional — auto-resolves ilvl &amp; stats)</label>
                  <input type="text" id="glSlotIdInput" placeholder="e.g. 272439 or https://www.wowhead.com/forever/item=272439" />
                </div>
                <div class="field">
                  <label>Target Item Name *</label>
                  <input type="text" id="glSlotNameInput" placeholder="e.g. Halo of Conviction" required />
                </div>
                <div class="form-grid">
                  <div class="field">
                    <label>Source / Boss / Cost</label>
                    <input type="text" id="glSlotSourceInput" placeholder="e.g. Hyjal Summit — Old Gloomlurker" />
                  </div>
                  <div class="field">
                    <label>Category</label>
                    <select id="glSlotCategoryInput">
                      ${CATEGORIES.map(c => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join("")}
                    </select>
                  </div>
                </div>
                <div class="field">
                  <label>Target Enchant (Optional)</label>
                  <input type="text" id="glSlotEnchantInput" placeholder="e.g. Enchant Bracer - Healing Power (+24)" />
                </div>
                <div class="field">
                  <label>Alternative / Backup Item(s)</label>
                  <input type="text" id="glSlotAltInput" placeholder="e.g. Robe of Unseen Whispers (Hyjal) / Virtuous Robe" />
                </div>
                <div class="field">
                  <label>Notes</label>
                  <input type="text" id="glSlotNotesInput" placeholder="e.g. 5pc T1 bonus, priority token, check MythicSim..." />
                </div>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">
                  <input type="checkbox" id="glSlotManualObtained" /> Mark as Obtained (manual override — e.g. stored in bank)
                </label>
              </div>
              <div class="modal-foot">
                <button type="button" class="bar-btn" style="margin-right:auto;color:#fca5a5;" onclick="glClearEditingSlot()">Clear Slot</button>
                <button type="button" class="bar-btn" onclick="glCloseModals()">Cancel</button>
                <button type="submit" class="bar-btn green">Save Slot</button>
              </div>
            </form>
          </div>
        </div>

        <!-- MODAL: CREATE / EDIT GEAR SET -->
        <div class="modal-backdrop" id="glSetModal">
          <div class="modal">
            <div class="modal-head">
              <h3 id="glSetModalTitle">➕ New Custom Gear List</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <form onsubmit="glSaveSetForm(event)">
              <div class="modal-body">
                <div class="form-grid">
                  <div class="field">
                    <label>Gear List Name *</label>
                    <input type="text" id="glSetNameInput" required placeholder="e.g. Holy P1 Raid BiS (DoubleZug)" />
                  </div>
                  <div class="field">
                    <label>Spec / Role Color</label>
                    <select id="glSetRoleInput">
                      <option value="holy">Holy / Healer (Gold)</option>
                      <option value="shadow">Shadow / DPS (Purple)</option>
                      <option value="utility">Utility / Tank / Resist (Blue)</option>
                    </select>
                  </div>
                </div>
                <div class="field" id="glSetTemplateWrap">
                  <label>Starting Template</label>
                  <select id="glSetTemplateInput">
                    <option value="blank">Blank 17-Slot Gear List</option>
                    <option value="from_equipped">Snapshot My Currently Equipped Gear</option>
                    <option value="holy_p1_raid">Priest Preset: Holy Phase 1 Raid BiS (5pc T1)</option>
                    <option value="holy_p1_preraid">Priest Preset: Holy Pre-Raid / T0.5</option>
                    <option value="shadow_p1_raid">Priest Preset: Shadow Phase 1 Raid BiS</option>
                  </select>
                </div>
                <div class="field">
                  <label>Description / Goal Notes</label>
                  <textarea id="glSetDescInput" rows="3" placeholder="e.g. Working toward 5pc Vestments of Conviction + Serenity Field + Shard of the Scale..."></textarea>
                </div>
              </div>
              <div class="modal-foot">
                <button type="button" class="bar-btn" onclick="glCloseModals()">Cancel</button>
                <button type="submit" class="bar-btn green" id="glSetSubmitBtn">Create Gear List</button>
              </div>
            </form>
          </div>
        </div>

        <!-- MODAL: IMPORT / PASTE FROM GOOGLE SHEETS OR JSON -->
        <div class="modal-backdrop" id="glImportModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3>📥 Import Gear List (Google Sheets / Discord / JSON / Gemini)</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                <button type="button" class="bar-btn purple" onclick="glCaptureFromGemini()">📥 Capture from Gemini Drawer</button>
                <span style="font-size:11.5px;color:var(--muted);">Or copy-paste rows directly from a Google Sheet (<code>Slot [Tab] Item [Tab] Source [Tab] Enchant</code>) or a <code>wowhub-gearlist</code> JSON block!</span>
              </div>
              <div class="form-grid">
                <div class="field">
                  <label>Import Target</label>
                  <select id="glImportModeSelect" onchange="glToggleImportNewName()">
                    <option value="new">Create a New Gear List</option>
                    <option value="overwrite">Overwrite Active Gear List Slots</option>
                    <option value="fill_empty">Fill Only Empty Slots in Active List</option>
                  </select>
                </div>
                <div class="field" id="glImportNewNameWrap">
                  <label>New Gear List Name</label>
                  <input type="text" id="glImportNewNameInput" placeholder="e.g. Priest Discord BiS Sheet" />
                </div>
              </div>
              <div class="gl-import-preview" id="glImportPreviewBox">Paste spreadsheet rows or JSON below to preview parsed slots...</div>
              <div class="field">
                <label>Paste Sheet Rows or JSON</label>
                <textarea id="glImportRawInput" rows="10" placeholder="Example (Google Sheets copy-paste):
Head	Halo of Conviction	Onyxia	Arcanum of Focus
Neck	Whisperchain Amulet	Hyjal Summit — Kathris	Enchant Necklace - Healing Power
Back	Shroud of Vitality	Hyjal Summit — Elder Minderel" oninput="glPreviewImportText()"></textarea>
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="bar-btn" onclick="glCloseModals()">Cancel</button>
              <button type="button" class="bar-btn green" onclick="glConfirmImport()">💾 Import Gear List</button>
            </div>
          </div>
        </div>
      `;
      while (wrap.firstElementChild) {
        document.body.appendChild(wrap.firstElementChild);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Smart Parser for Google Sheets TSV/CSV & wowhub-gearlist JSON
  // ---------------------------------------------------------------------------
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

  function guessCategoryFromSource(src) {
    const s = String(src || "").toLowerCase();
    if (/hyjal|barrow|onyxia|raid|t1|conviction|token/.test(s)) return "Raid";
    if (/pix|xizzix|real/.test(s)) return "Pix Xizzix";
    if (/quest|t0\.5|0\.5|virtuous|in dreams/.test(s)) return "Quest";
    if (/craft|tailor|leatherwork|blacksmith|boe|ah|auction|world drop/.test(s)) return "Crafted / AH";
    if (/rep|watcher|revered|exalted|honored|argent|thorium|cenarion/.test(s)) return "Reputation";
    if (/scholo|strat|dire maul|dm[ewn]?|brd|ubrs|lbrs|sunken|blackmaw|shaper|dungeon/.test(s)) return "Dungeon";
    return "PvP / Other";
  }

  function extractWowheadId(str) {
    const m = String(str || "").match(/item=(\d+)|\b(\d{4,7})\b/);
    if (!m) return null;
    return Number(m[1] || m[2]) || null;
  }

  function parseGearListImport(raw) {
    const text = String(raw || "").trim();
    if (!text) return null;

    // 1. Try JSON (fenced ```wowhub-gearlist or ```json or raw JSON object)
    const fenced = text.match(/```(?:wowhub-gearlist|json)?\s*([\s\S]*?)```/i);
    const jsonCandidate = fenced ? fenced[1].trim() : (text.startsWith("{") ? text : "");
    if (jsonCandidate) {
      try {
        const obj = JSON.parse(jsonCandidate);
        if (obj && typeof obj === "object") {
          const slots = {};
          const used = new Set();
          if (obj.slots && typeof obj.slots === "object" && !Array.isArray(obj.slots)) {
            Object.entries(obj.slots).forEach(([k, v]) => {
              const sk = mapSlotToken(k, used) || (SLOTS.some(x => x.id === k) ? k : null);
              if (!sk || !v) return;
              used.add(sk);
              if (typeof v === "string") {
                slots[sk] = { name: v.trim(), source: "", category: "PvP / Other", enchant: "", alt: "", notes: "" };
              } else {
                slots[sk] = {
                  id: v.id ? Number(v.id) : extractWowheadId(v.url || ""),
                  name: String(v.name || v.item || "").trim(),
                  source: String(v.source || "").trim(),
                  category: v.category || guessCategoryFromSource(v.source),
                  enchant: String(v.enchant || "").trim(),
                  alt: String(v.alt || v.alternative || "").trim(),
                  notes: String(v.notes || "").trim()
                };
              }
            });
          } else if (Array.isArray(obj.items)) {
            obj.items.forEach(v => {
              const sk = mapSlotToken(v && v.slot, used);
              if (!sk) return;
              used.add(sk);
              slots[sk] = {
                id: v.id ? Number(v.id) : extractWowheadId(v.url || ""),
                name: String(v.name || v.item || "").trim(),
                source: String(v.source || "").trim(),
                category: v.category || guessCategoryFromSource(v.source),
                enchant: String(v.enchant || "").trim(),
                alt: String(v.alt || v.alternative || "").trim(),
                notes: String(v.notes || "").trim()
              };
            });
          }
          if (Object.keys(slots).length > 0) {
            return {
              format: "JSON",
              name: String(obj.name || obj.title || "").trim(),
              specRole: obj.specRole || "holy",
              description: String(obj.description || "").trim(),
              slots
            };
          }
        }
      } catch (_) {}
    }

    // 2. Parse Spreadsheet TSV / Pipe / Colon / CSV rows
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const slots = {};
    const used = new Set();

    lines.forEach(line => {
      // Clean markdown table borders or bullets
      let clean = line.replace(/^[\-\*\•]\s*/, "").trim();
      if (/^\|?[\s\-:]+\|/.test(clean)) return; // markdown separator row

      let cols = [];
      if (clean.includes("\t")) {
        cols = clean.split("\t").map(c => c.trim());
      } else if (clean.includes("|")) {
        cols = clean.replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      } else if (/^([A-Za-z0-9 /]+):\s+(.+)$/.test(clean)) {
        const m = clean.match(/^([A-Za-z0-9 /]+):\s+(.+)$/);
        cols = [m[1].trim(), ...m[2].split(/\s+[—–-]\s+/).map(c => c.trim())];
      } else if (clean.includes(",")) {
        cols = clean.split(",").map(c => c.replace(/^"|"$/g, "").trim());
      }

      if (cols.length < 2) return;
      // Strip markdown bold/backticks
      cols = cols.map(c => c.replace(/\*\*/g, "").replace(/`/g, "").trim());

      const sk = mapSlotToken(cols[0], used);
      if (!sk) return;

      const rawItem = cols[1] || "";
      if (!rawItem || /^(item|name|bis|gear)$/i.test(rawItem)) return;

      // Extract markdown link [Name](url) if present
      let itemName = rawItem;
      let itemId = null;
      const mdLink = rawItem.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (mdLink) {
        itemName = mdLink[1].trim();
        itemId = extractWowheadId(mdLink[2]);
      } else {
        itemId = extractWowheadId(rawItem);
      }

      const source = cols[2] || "";
      const col3 = cols[3] || "";
      const col4 = cols[4] || "";

      let enchant = "";
      let alt = "";
      let notes = "";

      if (/enchant|arcanum|libram|kit|oil|signet/i.test(col3)) {
        enchant = col3;
        alt = col4;
      } else if (/enchant|arcanum|libram|kit|oil|signet/i.test(col4)) {
        alt = col3;
        enchant = col4;
      } else {
        alt = col3;
        notes = col4;
      }

      used.add(sk);
      slots[sk] = {
        id: itemId,
        name: itemName,
        source,
        category: guessCategoryFromSource(source),
        enchant,
        alt,
        notes
      };
    });

    if (Object.keys(slots).length === 0) return null;
    return {
      format: "Spreadsheet / Text",
      name: "",
      specRole: "holy",
      description: `Imported ${Object.keys(slots).length} slots on ${new Date().toLocaleDateString()}`,
      slots
    };
  }

  // ---------------------------------------------------------------------------
  // Main Render Function
  // ---------------------------------------------------------------------------
  function renderGearListsTab() {
    ensureDomMounted();
    const bucket = getCharBucket();
    const activeSet = getActiveSet();
    const owned = buildOwnedIndex();

    // Update sidebar badge
    const badge = document.getElementById("badge-gearlists");
    if (badge) {
      if (activeSet) {
        const prog = computeSetProgress(activeSet, owned);
        badge.textContent = `${prog.obtained}/${prog.total || 17}`;
      } else {
        badge.textContent = "0/17";
      }
    }

    const mount = document.getElementById("gearListsPanelMount");
    if (!mount) return;

    const prog = activeSet ? computeSetProgress(activeSet, owned) : { obtained: 0, total: 0, missingByCat: {} };
    const pct = prog.total > 0 ? Math.round((prog.obtained / prog.total) * 100) : 0;

    // Build set pill tabs
    const setTabsHtml = bucket.sets.map(s => {
      const p = computeSetProgress(s, owned);
      const isAct = activeSet && s.id === activeSet.id;
      const roleCls = `spec-${s.specRole || "holy"}`;
      return `
        <button type="button" class="gl-set-tab ${isAct ? "active " + roleCls : ""}" onclick="glSelectSet('${escHtml(s.id)}')">
          <span>${escHtml(s.name)}</span>
          <span class="gl-set-tab-count">${p.obtained}/${p.total || 17}</span>
        </button>
      `;
    }).join("");

    const missingSrcChips = Object.entries(prog.missingByCat)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, cnt]) => `<span class="gl-src-chip">${escHtml(cat)}: <strong>${cnt}</strong></span>`)
      .join("");

    // Filter rows
    const q = glSearchText.trim().toLowerCase();
    const rowsHtml = activeSet ? SLOTS.map(slot => {
      const entry = (activeSet.slots && activeSet.slots[slot.id]) || null;
      const st = evaluateSlotStatus(slot.id, entry, owned);

      if (glStatusFilter === "missing" && (st.obtained || st.state === "empty")) return "";
      if (glStatusFilter === "obtained" && !st.obtained) return "";
      if (glCategoryFilter !== "all") {
        const eCat = (entry && entry.category) || "";
        if (eCat !== glCategoryFilter) return "";
      }
      if (q) {
        const hay = [
          slot.label,
          entry && entry.name,
          entry && entry.source,
          entry && entry.alt,
          entry && entry.enchant,
          entry && entry.notes
        ].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return "";
      }

      const eqCur = st.equippedItem;
      const curName = eqCur && eqCur.name ? eqCur.name : "Empty";
      const rowCls = st.obtained ? "gl-row-obtained" : "";

      let itemCellHtml = `<span class="gl-empty-slot">Not set — click ✏️ Edit to assign target</span>`;
      if (entry && (entry.name || entry.id)) {
        const displayTitle = entry.name || `Item #${entry.id}`;
        const whUrl = entry.id
          ? `https://www.wowhead.com/forever/item=${entry.id}`
          : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(displayTitle)}`;
        const whData = entry.id ? `data-wowhead="item=${entry.id}&domain=forever"` : "";
        const qCls = qualityClass(entry.quality);
        const ilvlHtml = entry.ilvl ? `<span class="gl-ilvl-pill">iLvl ${escHtml(entry.ilvl)}</span>` : "";
        const statsHtml = entry.stats ? `<div class="gl-item-stats">${escHtml(entry.stats)}</div>` : "";
        const altHtml = entry.alt ? `<div class="gl-alt-line"><strong>Alt:</strong> ${escHtml(entry.alt)}</div>` : "";
        const noteHtml = entry.notes ? `<div class="gl-note-line">💡 ${escHtml(entry.notes)}</div>` : "";

        itemCellHtml = `
          <div class="gl-item-title">
            <a class="gl-item-link ${qCls}" href="${escHtml(whUrl)}" ${whData} onclick="event.preventDefault(); openSite('${escHtml(whUrl)}')">${escHtml(displayTitle)}</a>
            ${ilvlHtml}
          </div>
          ${statsHtml}
          ${altHtml}
          ${noteHtml}
        `;
      }

      const catTag = entry && entry.category
        ? `<div><span class="gl-cat-badge ${catBadgeClass(entry.category)}">${escHtml(entry.category)}</span></div>`
        : "";
      const sourceText = entry && entry.source
        ? `<div style="font-size:11.8px;color:var(--text);">${escHtml(entry.source)}</div>`
        : `<span style="color:var(--muted);font-size:11.5px;">—</span>`;

      let enchantCellHtml = `<span style="color:var(--muted);font-size:11px;">—</span>`;
      if (slot.enchantable) {
        const tgtEnch = entry && entry.enchant ? `<div class="gl-enchant-target">${escHtml(entry.enchant)}</div>` : `<div style="color:var(--muted);font-size:11px;">No target enchant</div>`;
        let curEnchHtml = "";
        if (st.state === "equipped" && eqCur) {
          curEnchHtml = eqCur.enchant
            ? `<div class="gl-enchant-cur">Current: ${escHtml(eqCur.enchant)}</div>`
            : `<div class="gl-enchant-missing">⚠ Equipped item unenchanted</div>`;
        }
        enchantCellHtml = tgtEnch + curEnchHtml;
      }

      const statusIcon = st.state === "equipped" ? "✓ " : st.state === "bags" ? "🎒 " : st.state === "manual" ? "☑ " : st.state === "alt-owned" ? "★ " : "";
      const canPushRoute = entry && entry.name && !st.obtained && !/^\(2h staff/i.test(entry.name);

      return `
        <tr class="${rowCls}">
          <td style="width:36px;text-align:center;">
            <input type="checkbox" ${st.obtained ? "checked" : ""} ${st.state === "equipped" || st.state === "bags" ? 'title="Auto-detected from your synced gear (click to toggle manual flag)"' : 'title="Manually mark obtained"'} onchange="glToggleManualObtained('${slot.id}', this.checked)" />
          </td>
          <td>
            <div class="gl-slot-name">${escHtml(slot.label)}</div>
            <div class="gl-slot-cur" title="Currently equipped: ${escHtml(curName)}">Now: ${escHtml(curName)}</div>
          </td>
          <td>
            <span class="gl-status-pill ${st.state}">${statusIcon}${escHtml(st.label)}</span>
          </td>
          <td>${itemCellHtml}</td>
          <td>${catTag}${sourceText}</td>
          <td>${enchantCellHtml}</td>
          <td class="gl-actions-cell">
            <button type="button" class="mini-btn accent" onclick="glOpenSlotModal('${slot.id}')" title="Edit target item, source, alt & enchant">✏️</button>
            ${entry && entry.name ? `<button type="button" class="mini-btn" onclick="openSite('https://www.wowhead.com/forever/search?q=${encodeURIComponent(entry.name)}')" title="Search on Wowhead Forever">🔍</button>` : ""}
            ${canPushRoute ? `<button type="button" class="mini-btn green" onclick="glPushSlotToRoute('${slot.id}')" title="Add this missing item to your Upgrade Route">🗺️</button>` : ""}
          </td>
        </tr>
      `;
    }).join("") : "";

    mount.innerHTML = `
      <div class="card">
        <div class="card-head gl-top-bar">
          <h2>🎯 Custom Gear Lists &amp; BiS Sets <span class="tag gold">${escHtml((state && state.character && state.character.name) || "Character")}</span></h2>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
            <button type="button" class="bar-btn green" onclick="glOpenNewSetModal()">+ New Set</button>
            <button type="button" class="bar-btn accent" onclick="glOpenImportModal()">📥 Import Sheet / JSON</button>
            ${activeSet ? `
              <button type="button" class="bar-btn" onclick="glResolveActiveSetIds()" id="btnGlResolveIds" title="Look up live WoW: Forever (dataEnv=16) item IDs, quality & stats">📘 Resolve Forever IDs</button>
              <button type="button" class="bar-btn purple" onclick="glAskGeminiAuditSet()" title="Send this Gear List + your current gear to Gemini for advice">✨ Ask Gemini</button>
            ` : ""}
          </div>
        </div>
        <div class="card-body">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <div class="gl-set-tabs">${setTabsHtml || `<span style="font-size:12px;color:var(--muted);">No gear lists yet for this character — click <strong>+ New Set</strong> or <strong>📥 Import Sheet</strong> to start!</span>`}</div>
            ${activeSet ? `
              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                <button type="button" class="mini-btn" onclick="glOpenEditSetModal()" title="Rename or edit set description">✏️ Rename</button>
                <button type="button" class="mini-btn" onclick="glDuplicateActiveSet()" title="Duplicate this gear list to test variations">📋 Duplicate</button>
                <button type="button" class="mini-btn gold" onclick="glPushAllMissingToRoute()" title="Push all missing items in this set into Upgrade Route">🗺️ All Missing → Route</button>
                <button type="button" class="mini-btn accent" onclick="glExportActiveSet('discord')" title="Copy Discord checklist to clipboard">📤 Copy Discord</button>
                <button type="button" class="mini-btn" onclick="glExportActiveSet('json')" title="Copy wowhub-gearlist JSON to clipboard">{} JSON</button>
                <button type="button" class="mini-btn danger" onclick="glDeleteActiveSet()" title="Delete this gear list">🗑️</button>
              </div>
            ` : ""}
          </div>

          ${activeSet ? `
            <div class="gl-hero">
              <div class="gl-hero-left">
                <div class="gl-hero-title">
                  <span>${escHtml(activeSet.name)}</span>
                  <span class="tag ${activeSet.specRole === "shadow" ? "shadow" : activeSet.specRole === "utility" ? "accent" : "holy"}">${escHtml((activeSet.specRole || "holy").toUpperCase())}</span>
                </div>
                <p class="gl-hero-desc">${escHtml(activeSet.description || "Track every target slot, backup drop, and Phase 1 enchant. Equipped & bag items auto-check whenever you sync from WoW.")}</p>
                ${missingSrcChips ? `<div class="gl-source-chips"><span style="font-size:11px;color:var(--muted);align-self:center;">Still hunting:</span> ${missingSrcChips}</div>` : `<div class="gl-source-chips"><span class="tag green">🎉 Set Complete!</span></div>`}
              </div>
              <div class="gl-hero-progress">
                <div class="gl-prog-row">
                  <span>Set Progress</span>
                  <strong>${prog.obtained} / ${prog.total || 17} (${pct}%)</strong>
                </div>
                <div class="gl-prog-track"><div class="gl-prog-fill" style="width:${pct}%;"></div></div>
                <div style="font-size:10.8px;color:var(--muted);text-align:right;">Auto-synced with equipped gear &amp; bags</div>
              </div>
            </div>

            <div class="gl-filter-bar">
              <div class="pill-tabs">
                <button type="button" class="pill-tab ${glStatusFilter === "all" ? "active" : ""}" onclick="glSetStatusFilter('all')">All Slots (${SLOTS.length})</button>
                <button type="button" class="pill-tab ${glStatusFilter === "missing" ? "active" : ""}" onclick="glSetStatusFilter('missing')">Missing (${Math.max(0, prog.total - prog.obtained)})</button>
                <button type="button" class="pill-tab ${glStatusFilter === "obtained" ? "active" : ""}" onclick="glSetStatusFilter('obtained')">Obtained (${prog.obtained})</button>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                <select onchange="glSetCategoryFilter(this.value)" style="padding:5px 8px;border-radius:7px;border:1px solid var(--border);background:#0a0d15;color:var(--text);font-size:12px;">
                  <option value="all" ${glCategoryFilter === "all" ? "selected" : ""}>All Sources</option>
                  ${CATEGORIES.map(c => `<option value="${escHtml(c)}" ${glCategoryFilter === c ? "selected" : ""}>${escHtml(c)}</option>`).join("")}
                </select>
                <input type="text" class="gl-search" value="${escHtml(glSearchText)}" placeholder="🔍 Search item, boss, enchant..." oninput="glSetSearch(this.value)" />
              </div>
            </div>
          ` : ""}
        </div>

        ${activeSet ? `
          <table class="gl-table">
            <thead>
              <tr>
                <th style="width:36px;text-align:center;">Got</th>
                <th style="width:140px;">Slot &amp; Current</th>
                <th style="width:110px;">Status</th>
                <th>Target Item, Stats &amp; Backup Alt</th>
                <th style="width:210px;">Source / Boss</th>
                <th style="width:210px;">Target Enchant</th>
                <th style="width:115px;text-align:right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:18px;">No slots match your current filter.</td></tr>`}
            </tbody>
          </table>
        ` : ""}
      </div>
    `;

    // Refresh Wowhead mouseover tooltips if loaded
    try {
      if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") {
        window.$WowheadPower.refreshLinks();
      }
    } catch (_) {}
  }

  // ---------------------------------------------------------------------------
  // Interactive UI Actions (Exposed on window)
  // ---------------------------------------------------------------------------
  window.renderGearListsTab = renderGearListsTab;
  window.glCloseModals = hideGlModals;

  window.glSelectSet = function (setId) {
    const bucket = getCharBucket();
    bucket.activeSetId = setId;
    persist();
    renderGearListsTab();
  };

  window.glSetStatusFilter = function (f) {
    glStatusFilter = f || "all";
    renderGearListsTab();
  };

  window.glSetCategoryFilter = function (c) {
    glCategoryFilter = c || "all";
    renderGearListsTab();
  };

  window.glSetSearch = function (val) {
    glSearchText = val || "";
    renderGearListsTab();
  };

  window.glToggleManualObtained = function (slotId, checked) {
    const activeSet = getActiveSet();
    if (!activeSet) return;
    if (!activeSet.slots) activeSet.slots = {};
    if (!activeSet.slots[slotId]) {
      activeSet.slots[slotId] = { name: "", source: "", category: "PvP / Other", enchant: "", alt: "", notes: "" };
    }
    activeSet.slots[slotId].manualObtained = !!checked;
    activeSet.updatedAt = Date.now();
    persist();
    renderGearListsTab();
  };

  // --- Slot Editor Modal ---
  window.glOpenSlotModal = function (slotId) {
    ensureDomMounted();
    const activeSet = getActiveSet();
    if (!activeSet) return;
    glEditingSlotId = slotId;
    const slotMeta = SLOTS.find(s => s.id === slotId) || { label: slotId };
    const entry = (activeSet.slots && activeSet.slots[slotId]) || {};

    document.getElementById("glSlotModalTitle").textContent = `Edit ${slotMeta.label} — ${activeSet.name}`;
    document.getElementById("glSlotIdInput").value = entry.id ? String(entry.id) : "";
    document.getElementById("glSlotNameInput").value = entry.name || "";
    document.getElementById("glSlotSourceInput").value = entry.source || "";
    document.getElementById("glSlotCategoryInput").value = CATEGORIES.includes(entry.category) ? entry.category : "Raid";
    document.getElementById("glSlotEnchantInput").value = entry.enchant || "";
    document.getElementById("glSlotAltInput").value = entry.alt || "";
    document.getElementById("glSlotNotesInput").value = entry.notes || "";
    document.getElementById("glSlotManualObtained").checked = !!entry.manualObtained;

    showGlModal("glSlotModal");
  };

  window.glSaveSlotForm = async function (ev) {
    ev.preventDefault();
    const activeSet = getActiveSet();
    if (!activeSet || !glEditingSlotId) return;
    if (!activeSet.slots) activeSet.slots = {};

    const idRaw = document.getElementById("glSlotIdInput").value.trim();
    const parsedId = extractWowheadId(idRaw);
    const prev = activeSet.slots[glEditingSlotId] || {};

    activeSet.slots[glEditingSlotId] = {
      ...prev,
      id: parsedId,
      name: document.getElementById("glSlotNameInput").value.trim(),
      source: document.getElementById("glSlotSourceInput").value.trim(),
      category: document.getElementById("glSlotCategoryInput").value,
      enchant: document.getElementById("glSlotEnchantInput").value.trim(),
      alt: document.getElementById("glSlotAltInput").value.trim(),
      notes: document.getElementById("glSlotNotesInput").value.trim(),
      manualObtained: document.getElementById("glSlotManualObtained").checked
    };
    activeSet.updatedAt = Date.now();
    hideGlModals();
    persist();
    renderGearListsTab();

    // Auto-resolve item stats immediately if an ID was supplied
    if (parsedId && window.wowHub && typeof window.wowHub.resolveItems === "function") {
      try {
        const res = await window.wowHub.resolveItems([{ id: parsedId }]);
        const info = res && (res[String(parsedId)] || (res.items && res.items[String(parsedId)]));
        if (info && activeSet.slots[glEditingSlotId]) {
          if (info.name && !activeSet.slots[glEditingSlotId].name) activeSet.slots[glEditingSlotId].name = info.name;
          if (info.ilvl) activeSet.slots[glEditingSlotId].ilvl = info.ilvl;
          if (info.quality != null) activeSet.slots[glEditingSlotId].quality = info.quality;
          if (info.stats) activeSet.slots[glEditingSlotId].stats = info.stats;
          persist();
          renderGearListsTab();
        }
      } catch (_) {}
    }
    notify("Saved slot target!");
  };

  window.glClearEditingSlot = function () {
    const activeSet = getActiveSet();
    if (!activeSet || !glEditingSlotId) return;
    if (activeSet.slots) delete activeSet.slots[glEditingSlotId];
    activeSet.updatedAt = Date.now();
    hideGlModals();
    persist();
    renderGearListsTab();
    notify("Cleared slot target.");
  };

  // --- Create / Rename / Duplicate / Delete Set ---
  window.glOpenNewSetModal = function () {
    ensureDomMounted();
    glSetModalMode = "create";
    document.getElementById("glSetModalTitle").textContent = "➕ New Custom Gear List";
    document.getElementById("glSetSubmitBtn").textContent = "Create Gear List";
    document.getElementById("glSetTemplateWrap").style.display = "block";
    document.getElementById("glSetNameInput").value = "";
    document.getElementById("glSetRoleInput").value = "holy";
    document.getElementById("glSetTemplateInput").value = "blank";
    document.getElementById("glSetDescInput").value = "";
    showGlModal("glSetModal");
  };

  window.glOpenEditSetModal = function () {
    ensureDomMounted();
    const activeSet = getActiveSet();
    if (!activeSet) return;
    glSetModalMode = "edit";
    document.getElementById("glSetModalTitle").textContent = "✏️ Edit Gear List Details";
    document.getElementById("glSetSubmitBtn").textContent = "Save Changes";
    document.getElementById("glSetTemplateWrap").style.display = "none";
    document.getElementById("glSetNameInput").value = activeSet.name || "";
    document.getElementById("glSetRoleInput").value = activeSet.specRole || "holy";
    document.getElementById("glSetDescInput").value = activeSet.description || "";
    showGlModal("glSetModal");
  };

  window.glSaveSetForm = function (ev) {
    ev.preventDefault();
    const bucket = getCharBucket();
    const name = document.getElementById("glSetNameInput").value.trim();
    if (!name) return;
    const specRole = document.getElementById("glSetRoleInput").value || "holy";
    const description = document.getElementById("glSetDescInput").value.trim();

    if (glSetModalMode === "edit") {
      const activeSet = getActiveSet();
      if (activeSet) {
        activeSet.name = name;
        activeSet.specRole = specRole;
        activeSet.description = description;
        activeSet.updatedAt = Date.now();
      }
      notify(`Updated "${name}"`);
    } else {
      const tpl = document.getElementById("glSetTemplateInput").value || "blank";
      const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
      bucket.sets.push({
        id: newId,
        name,
        specRole,
        description,
        updatedAt: Date.now(),
        slots: buildPresetSlots(tpl)
      });
      bucket.activeSetId = newId;
      notify(`Created Gear List "${name}"!`);
    }
    hideGlModals();
    persist();
    renderGearListsTab();
  };

  window.glDuplicateActiveSet = function () {
    const bucket = getCharBucket();
    const activeSet = getActiveSet();
    if (!activeSet) return;
    const copy = JSON.parse(JSON.stringify(activeSet));
    copy.id = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    copy.name = `${activeSet.name} (Copy)`;
    copy.updatedAt = Date.now();
    bucket.sets.push(copy);
    bucket.activeSetId = copy.id;
    persist();
    renderGearListsTab();
    notify(`Duplicated "${activeSet.name}"!`);
  };

  window.glDeleteActiveSet = function () {
    const bucket = getCharBucket();
    const activeSet = getActiveSet();
    if (!activeSet) return;
    bucket.sets = bucket.sets.filter(s => s.id !== activeSet.id);
    bucket.activeSetId = bucket.sets[0] ? bucket.sets[0].id : null;
    persist();
    renderGearListsTab();
    notify(`Deleted Gear List "${activeSet.name}".`);
  };

  // --- Import / Paste Sheet Modal ---
  window.glOpenImportModal = function () {
    ensureDomMounted();
    glLastParsedImport = null;
    document.getElementById("glImportModeSelect").value = "new";
    document.getElementById("glImportNewNameWrap").style.display = "block";
    document.getElementById("glImportNewNameInput").value = "";
    document.getElementById("glImportRawInput").value = "";
    const box = document.getElementById("glImportPreviewBox");
    box.className = "gl-import-preview";
    box.textContent = "Paste spreadsheet rows (Slot, Item, Source, Enchant) or a wowhub-gearlist JSON block below...";
    showGlModal("glImportModal");
  };

  window.glToggleImportNewName = function () {
    const mode = document.getElementById("glImportModeSelect").value;
    document.getElementById("glImportNewNameWrap").style.display = mode === "new" ? "block" : "none";
  };

  window.glPreviewImportText = function () {
    const raw = document.getElementById("glImportRawInput").value;
    const box = document.getElementById("glImportPreviewBox");
    const parsed = parseGearListImport(raw);
    glLastParsedImport = parsed;
    if (!parsed) {
      box.className = "gl-import-preview warn";
      box.textContent = raw.trim()
        ? "Could not recognize any slot rows yet. Make sure each row starts with a slot name (e.g. Head, Neck, Chest, Ring 1, Main Hand) separated by Tab, |, comma, or colon."
        : "Paste spreadsheet rows or JSON below to preview parsed slots...";
      return;
    }
    const keys = Object.keys(parsed.slots);
    const nameInput = document.getElementById("glImportNewNameInput");
    if (parsed.name && nameInput && !nameInput.value.trim()) {
      nameInput.value = parsed.name;
    }
    const previewList = keys.slice(0, 6).map(k => `${k}: ${parsed.slots[k].name}`).join(" · ");
    box.className = "gl-import-preview ok";
    box.innerHTML = `<strong>✓ Parsed ${keys.length} slot(s)</strong> (${escHtml(parsed.format)}): ${escHtml(previewList)}${keys.length > 6 ? ` … +${keys.length - 6} more` : ""}`;
  };

  window.glCaptureFromGemini = async function () {
    if (!window.wowHub || typeof window.wowHub.captureGeminiResponse !== "function") {
      notify("Gemini capture unavailable — copy & paste the JSON block directly.");
      return;
    }
    try {
      const res = await window.wowHub.captureGeminiResponse();
      const text = (res && (res.text || res.content)) || (typeof res === "string" ? res : "");
      if (!text) {
        notify("No Gemini reply found in the drawer — paste it manually.");
        return;
      }
      document.getElementById("glImportRawInput").value = text;
      glPreviewImportText();
      notify("Captured latest Gemini response!");
    } catch (_) {
      notify("Could not read Gemini drawer — copy & paste the response directly.");
    }
  };

  window.glConfirmImport = function () {
    glPreviewImportText();
    if (!glLastParsedImport || !Object.keys(glLastParsedImport.slots).length) {
      notify("Nothing valid to import yet — check the format preview.");
      return;
    }
    const bucket = getCharBucket();
    const mode = document.getElementById("glImportModeSelect").value;

    if (mode === "new" || !getActiveSet()) {
      const customName = document.getElementById("glImportNewNameInput").value.trim()
        || glLastParsedImport.name
        || `Imported Set (${new Date().toLocaleDateString()})`;
      const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
      bucket.sets.push({
        id: newId,
        name: customName,
        specRole: glLastParsedImport.specRole || "holy",
        description: glLastParsedImport.description || "Imported custom gear list.",
        updatedAt: Date.now(),
        slots: glLastParsedImport.slots
      });
      bucket.activeSetId = newId;
      notify(`Imported "${customName}" (${Object.keys(glLastParsedImport.slots).length} slots)!`);
    } else {
      const activeSet = getActiveSet();
      if (!activeSet.slots) activeSet.slots = {};
      Object.entries(glLastParsedImport.slots).forEach(([sk, val]) => {
        if (mode === "fill_empty" && activeSet.slots[sk] && activeSet.slots[sk].name) return;
        activeSet.slots[sk] = val;
      });
      activeSet.updatedAt = Date.now();
      notify(`Updated "${activeSet.name}" with ${Object.keys(glLastParsedImport.slots).length} imported slots!`);
    }

    hideGlModals();
    persist();
    renderGearListsTab();
  };

  // --- Resolve Live Forever Item IDs & Stats ---
  window.glResolveActiveSetIds = async function () {
    const activeSet = getActiveSet();
    if (!activeSet || !activeSet.slots) return;
    const btn = document.getElementById("btnGlResolveIds");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Resolving..."; }

    try {
      const slotsToEnrich = [];
      const idsToResolve = [];
      SLOTS.forEach(s => {
        const entry = activeSet.slots[s.id];
        if (!entry || !entry.name || /^\(2h staff/i.test(entry.name)) return;
        if (entry.id) {
          idsToResolve.push({ slotId: s.id, id: Number(entry.id) });
        } else {
          slotsToEnrich.push({ slotId: s.id, item: entry.name, slot: s.label });
        }
      });

      // Step 1: Enrich missing item IDs by name using main.js enrichRouteItems
      if (slotsToEnrich.length > 0 && window.wowHub && typeof window.wowHub.enrichRouteItems === "function") {
        const res = await window.wowHub.enrichRouteItems(slotsToEnrich.map(x => ({ item: x.item, slot: x.slot })));
        const list = (res && (res.items || res)) || [];
        if (Array.isArray(list)) {
          list.forEach((enr, idx) => {
            const target = slotsToEnrich[idx];
            if (!target || !enr) return;
            const entry = activeSet.slots[target.slotId];
            if (!entry) return;
            const foundId = Number(enr.itemId || enr.id || 0);
            if (foundId > 0) {
              entry.id = foundId;
              idsToResolve.push({ slotId: target.slotId, id: foundId });
            }
          });
        }
      }

      // Step 2: Resolve live WoW: Forever (dataEnv=16) ilvl, quality & stats
      if (idsToResolve.length > 0 && window.wowHub && typeof window.wowHub.resolveItems === "function") {
        const resolved = await window.wowHub.resolveItems(idsToResolve.map(x => ({ id: x.id })));
        const map = (resolved && resolved.items) || resolved || {};
        idsToResolve.forEach(({ slotId, id }) => {
          const info = map[String(id)];
          const entry = activeSet.slots[slotId];
          if (info && entry) {
            if (info.ilvl) entry.ilvl = info.ilvl;
            if (info.quality != null) entry.quality = info.quality;
            if (info.stats) entry.stats = info.stats;
          }
        });
      }

      activeSet.updatedAt = Date.now();
      persist();
      renderGearListsTab();
      notify("📘 Resolved live WoW: Forever IDs & stats for this Gear List!");
    } catch (e) {
      notify("Could not resolve all items — check connection or edit IDs manually.");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "📘 Resolve Forever IDs"; }
    }
  };

  // --- Push Missing Slot(s) to Upgrade Route ---
  function pushEntryIntoUpgradeRoute(slotMeta, entry, specRole) {
    if (typeof state !== "object" || !state) return false;
    if (!state.upgradeRoutes) state.upgradeRoutes = {};
    const routeKey = specRole === "shadow" ? "shadow" : "holy";
    if (!state.upgradeRoutes[routeKey]) {
      state.upgradeRoutes[routeKey] = { updatedAt: Date.now(), items: [], rawNotes: "", history: [] };
    }
    const items = state.upgradeRoutes[routeKey].items;
    const normTarget = normName(entry.name);
    const exists = items.some(it =>
      (entry.id && it.itemId && Number(it.itemId) === Number(entry.id)) ||
      (normTarget && normName(it.item) === normTarget)
    );
    if (exists) return false;

    items.push({
      id: "glpush_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
      item: entry.name,
      itemId: entry.id || null,
      slot: slotMeta.label,
      source: entry.source || "Gear List Target",
      category: entry.category === "PvP / Other" ? "Dungeon" : (entry.category || "Raid"),
      gain: "BiS Target",
      priority: items.length + 1,
      notes: [entry.notes, entry.alt ? `Alt: ${entry.alt}` : ""].filter(Boolean).join(" · "),
      obtained: false
    });
    return true;
  }

  window.glPushSlotToRoute = function (slotId) {
    const activeSet = getActiveSet();
    if (!activeSet || !activeSet.slots || !activeSet.slots[slotId]) return;
    const slotMeta = SLOTS.find(s => s.id === slotId) || { label: slotId };
    const added = pushEntryIntoUpgradeRoute(slotMeta, activeSet.slots[slotId], activeSet.specRole);
    if (added) {
      persist();
      if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
      notify(`🗺️ Added ${activeSet.slots[slotId].name} to Upgrade Route!`);
    } else {
      notify(`${activeSet.slots[slotId].name} is already on your Upgrade Route.`);
    }
  };

  window.glPushAllMissingToRoute = function () {
    const activeSet = getActiveSet();
    if (!activeSet || !activeSet.slots) return;
    const owned = buildOwnedIndex();
    let count = 0;
    SLOTS.forEach(s => {
      const entry = activeSet.slots[s.id];
      if (!entry || !entry.name || /^\(2h staff/i.test(entry.name)) return;
      const st = evaluateSlotStatus(s.id, entry, owned);
      if (!st.obtained && pushEntryIntoUpgradeRoute(s, entry, activeSet.specRole)) {
        count += 1;
      }
    });
    if (count > 0) {
      persist();
      if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
      notify(`🗺️ Added ${count} missing Gear List target(s) to Upgrade Route!`);
    } else {
      notify("All missing targets from this set are already in your Upgrade Route!");
    }
  };

  // --- Export (Discord / JSON) ---
  window.glExportActiveSet = function (fmt) {
    const activeSet = getActiveSet();
    if (!activeSet) return;
    const owned = buildOwnedIndex();
    let out = "";

    if (fmt === "json") {
      const payload = {
        name: activeSet.name,
        specRole: activeSet.specRole || "holy",
        description: activeSet.description || "",
        slots: activeSet.slots || {}
      };
      out = "```wowhub-gearlist\n" + JSON.stringify(payload, null, 2) + "\n```";
    } else {
      const prog = computeSetProgress(activeSet, owned);
      const lines = [`**${activeSet.name}** (${prog.obtained}/${prog.total || 17} obtained)`];
      SLOTS.forEach(s => {
        const e = activeSet.slots && activeSet.slots[s.id];
        if (!e || !e.name) return;
        const st = evaluateSlotStatus(s.id, e, owned);
        const mark = st.obtained ? "✅" : "⬜";
        const src = e.source ? ` — *${e.source}*` : "";
        const ench = e.enchant ? ` [${e.enchant}]` : "";
        lines.push(`${mark} **${s.label}:** ${e.name}${src}${ench}`);
      });
      out = lines.join("\n");
    }

    if (window.wowHub && typeof window.wowHub.copyText === "function") {
      window.wowHub.copyText(out);
      notify(fmt === "json" ? "Copied wowhub-gearlist JSON to clipboard!" : "Copied Discord Gear List checklist!");
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(out);
      notify("Copied to clipboard!");
    }
  };

  // --- 1-Click Ask Gemini to Audit Active Gear List ---
  window.glAskGeminiAuditSet = function () {
    const activeSet = getActiveSet();
    if (!activeSet) return;
    const owned = buildOwnedIndex();
    const ch = (typeof state === "object" && state && state.character) || {};
    const lines = [
      `@wow-forever-hub Review my custom Gear List "${activeSet.name}" (${activeSet.specRole || "holy"}) for ${ch.name || "my character"} (${ch.raceClass || "Level 60"}, ${ch.profs || ""}, ${ch.reals || 0} Undermine Reals, ${ch.gold || 0}g).`,
      `Use verified WoW: Forever Phase 1 rules (Hyjal Summit, Barrow Deeps, Onyxia's Lair, Pix Xizzix 250 Real cap — no Classic/SoD drift).`,
      ``,
      `Slot-by-Slot Comparison (Target vs Currently Equipped):`
    ];
    SLOTS.forEach(s => {
      const e = activeSet.slots && activeSet.slots[s.id];
      const st = evaluateSlotStatus(s.id, e, owned);
      const cur = st.equippedItem && st.equippedItem.name ? st.equippedItem.name : "Empty";
      if (!e || !e.name) {
        lines.push(`- ${s.label}: [Unassigned] (Currently: ${cur})`);
      } else {
        lines.push(`- ${s.label}: [${st.label}] Target: ${e.name}${e.source ? ` (${e.source})` : ""}${e.alt ? ` | Alt: ${e.alt}` : ""} — Currently: ${cur}`);
      }
    });
    lines.push(``, `1) Flag any weak/outdated picks or better Phase 1 alternatives. 2) Tell me the highest-impact 3 missing slots to chase first. 3) If you suggest edits, include a clean \`\`\`wowhub-gearlist JSON block so I can import it back in 1 click.`);

    const prompt = lines.join("\n");
    if (window.wowHub && typeof window.wowHub.sendPromptToGemini === "function") {
      if (typeof toggleGemini === "function") toggleGemini(true);
      window.wowHub.sendPromptToGemini(prompt, (state && state.pinnedGeminiUrl) || "");
      notify("✨ Sent Gear List audit to Gemini drawer!");
    } else if (window.wowHub && typeof window.wowHub.copyText === "function") {
      window.wowHub.copyText(prompt);
      notify("Copied Gemini Gear List audit prompt!");
    }
  };

  // ---------------------------------------------------------------------------
  // Hook switchMode & switchCharacter Cleanly (No app.js Edits Needed!)
  // ---------------------------------------------------------------------------
  function installHooks() {
    ensureDomMounted();

    if (typeof window.switchMode === "function" && !window.switchMode._gearListsHooked) {
      const origSwitchMode = window.switchMode;
      const wrapped = function (mode) {
        const navBtn = document.getElementById("nav-gearlists");
        const panel = document.getElementById("panel-gearlists");
        if (mode === "gearlists") {
          document.querySelectorAll(".side-item").forEach(el => el.classList.remove("active"));
          document.querySelectorAll(".local-panel").forEach(el => el.classList.remove("active"));
          if (navBtn) navBtn.classList.add("active");
          if (panel) panel.classList.add("active");
          const wv = document.getElementById("webViewport");
          if (wv) wv.style.display = "none";
          const tb = document.getElementById("browserTabBar");
          if (tb) tb.style.display = "none";
          if (window.wowHub && window.wowHub.setWebVisible) {
            window.wowHub.setWebVisible(false);
          }
          if (typeof state === "object" && state) {
            state.activeMode = "gearlists";
            persist();
          }
          renderGearListsTab();
          return;
        }
        if (navBtn) navBtn.classList.remove("active");
        if (panel) panel.classList.remove("active");
        return origSwitchMode.apply(this, arguments);
      };
      wrapped._gearListsHooked = true;
      window.switchMode = wrapped;
    }

    if (typeof window.switchCharacter === "function" && !window.switchCharacter._gearListsHooked) {
      const origSwitchChar = window.switchCharacter;
      const wrappedChar = function () {
        const out = origSwitchChar.apply(this, arguments);
        setTimeout(() => renderGearListsTab(), 30);
        return out;
      };
      wrappedChar._gearListsHooked = true;
      window.switchCharacter = wrappedChar;
    }

    if (typeof window.renderCharacter === "function" && !window.renderCharacter._gearListsHooked) {
      const origRenderChar = window.renderCharacter;
      const wrappedRC = function () {
        const out = origRenderChar.apply(this, arguments);
        // Keep badge & live equipped status synced when gear changes
        const panel = document.getElementById("panel-gearlists");
        if (panel && panel.classList.contains("active")) {
          renderGearListsTab();
        } else {
          // Light badge refresh
          try {
            const activeSet = getActiveSet();
            const badge = document.getElementById("badge-gearlists");
            if (badge && activeSet) {
              const p = computeSetProgress(activeSet, buildOwnedIndex());
              badge.textContent = `${p.obtained}/${p.total || 17}`;
            }
          } catch (_) {}
        }
        return out;
      };
      wrappedRC._gearListsHooked = true;
      window.renderCharacter = wrappedRC;
    }
  }

  function boot() {
    installHooks();
    renderGearListsTab();
    // Restore active tab if user closed app while on Gear Lists
    setTimeout(() => {
      installHooks();
      renderGearListsTab();
      if (typeof state === "object" && state && state.activeMode === "gearlists") {
        if (typeof window.switchMode === "function") window.switchMode("gearlists");
      }
    }, 500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
