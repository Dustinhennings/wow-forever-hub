// ==============================================================================
// Gear Lists & Multi-Source BiS Engine (v1.18.0)
// • Wowhead-style ranked candidate ladders (#1 BiS, #2 Alt, #3 Pre-Raid/Budget)
// • Pluggable BiS Source Registry (MythicSim, Zockify, Mobalytics + Custom URL/Sheet/JSON)
// • Live Fetch & Update Checker with Upstream Slot Diff Modal
// • 3 Views: By Slot (Ranked Ladder) | By Boss (Raid Drop Matrix) | Consensus Diff
// • Full Equipped / In Bags / 🏦 In Bank auto-detection + ForeverChanges Δ FC links
// • 100% backward-compatible with existing save.json gearListsByChar schema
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

  let glViewMode = "slot"; // slot | boss | diff
  let glStatusFilter = "all"; // all | missing | obtained
  let glCategoryFilter = "all";
  let glSearchText = "";
  let glEditingSlotId = null;
  let glEditingCandidates = [];
  let glSetModalMode = "create"; // create | edit
  let glLastParsedImport = null;
  let glLastDiffState = null; // { sourceId, oldNameMap, newSnapshot }
  let glIsFetchingSourceId = "";

  // Verified live WoW: Forever BiS source templates (Dec 2026)
  function getDefaultSourcesForClass(classNameRaw) {
    const cls = String(classNameRaw || "priest").toLowerCase();
    if (cls.includes("priest")) {
      return [
        { id: "src_ms_holy_pre", name: "MythicSim (Holy Pre-Raid)", shortName: "MythicSim", provider: "mythicsim", specRole: "holy", phase: "preraid", url: "https://mythicsim.com/wow-forever/bis/holy-priest", specLabel: "Holy", notes: "Simmed pre-raid HPS baseline (healer Tier 1 raid sim provisional)" },
        { id: "src_zk_holy", name: "Zockify (Holy BiS)", shortName: "Zockify", provider: "zockify", specRole: "holy", phase: "raid", url: "https://www.zockify.com/forever/priest/holy/", specLabel: "Holy", notes: "Alliance/Horde curated Raid & Pre-Raid Holy list w/ enchants" },
        { id: "src_mb_holy", name: "Mobalytics (Holy BiS)", shortName: "Mobalytics", provider: "mobalytics", specRole: "holy", phase: "raid", url: "https://mobalytics.gg/wow-forever/bis-lists/holy-priest", specLabel: "Holy", notes: "Community/creator Holy Priest BiS tracker" },
        { id: "src_ms_shadow", name: "MythicSim (Shadow T1)", shortName: "MythicSim", provider: "mythicsim", specRole: "shadow", phase: "raid", url: "https://mythicsim.com/wow-forever/bis/shadow-priest", specLabel: "Shadow", notes: "10,000-iteration Rust sim (Tier 1 & Pre-Raid)" },
        { id: "src_mb_shadow", name: "Mobalytics (Shadow BiS)", shortName: "Mobalytics", provider: "mobalytics", specRole: "shadow", phase: "raid", url: "https://mobalytics.gg/wow-forever/bis-lists/shadow-priest", specLabel: "Shadow", notes: "Shadow Priest Phase 1 & Pre-Raid guide list" }
      ];
    }
    if (cls.includes("warrior")) {
      return [
        { id: "src_ms_arms", name: "MythicSim (Arms T1)", shortName: "MythicSim", provider: "mythicsim", specRole: "holy", phase: "raid", url: "https://mythicsim.com/wow-forever/bis/arms-warrior", specLabel: "Arms", notes: "10,000-iteration Rust sim (Tier 1 & Pre-Raid)" },
        { id: "src_zk_warr", name: "Zockify (Warrior BiS)", shortName: "Zockify", provider: "zockify", specRole: "holy", phase: "raid", url: "https://www.zockify.com/forever/warrior/bis/", specLabel: "Arms", notes: "Arms, Fury & Protection Raid/Pre-Raid lists" },
        { id: "src_mb_arms", name: "Mobalytics (Arms BiS)", shortName: "Mobalytics", provider: "mobalytics", specRole: "holy", phase: "raid", url: "https://mobalytics.gg/wow-forever/bis-lists/arms-warrior", specLabel: "Arms", notes: "Arms Warrior Phase 1 & Pre-Raid" },
        { id: "src_mb_fury", name: "Mobalytics (Fury BiS)", shortName: "Mobalytics", provider: "mobalytics", specRole: "shadow", phase: "raid", url: "https://mobalytics.gg/wow-forever/bis-lists/fury-warrior", specLabel: "Fury", notes: "Fury Warrior Phase 1 & Pre-Raid" },
        { id: "src_mb_prot", name: "Mobalytics (Prot BiS)", shortName: "Mobalytics", provider: "mobalytics", specRole: "utility", phase: "raid", url: "https://mobalytics.gg/wow-forever/bis-lists/protection-warrior", specLabel: "Protection", notes: "Protection Tank BiS list" }
      ];
    }
    if (cls.includes("rogue")) {
      return [
        { id: "src_zk_rogue", name: "Zockify (Rogue BiS)", shortName: "Zockify", provider: "zockify", specRole: "holy", phase: "raid", url: "https://www.zockify.com/forever/rogue/bis/", specLabel: "Combat", notes: "Assassination, Combat & Subtlety Raid/Pre-Raid" },
        { id: "src_mb_combat", name: "Mobalytics (Combat BiS)", shortName: "Mobalytics", provider: "mobalytics", specRole: "holy", phase: "raid", url: "https://mobalytics.gg/wow-forever/bis-lists/combat-rogue", specLabel: "Combat", notes: "Combat Rogue Phase 1 BiS" },
        { id: "src_mb_sub", name: "Mobalytics (Subtlety BiS)", shortName: "Mobalytics", provider: "mobalytics", specRole: "shadow", phase: "raid", url: "https://mobalytics.gg/wow-forever/bis-lists/subtlety-rogue", specLabel: "Subtlety", notes: "Subtlety Rogue Phase 1 BiS" }
      ];
    }
    return [
      { id: "src_ms_hub", name: "MythicSim BiS Hub", shortName: "MythicSim", provider: "mythicsim", specRole: "holy", phase: "raid", url: "https://mythicsim.com/wow-forever/bis", specLabel: "", notes: "Pick your spec page URL and edit this source" },
      { id: "src_zk_hub", name: "Zockify BiS Hub", shortName: "Zockify", provider: "zockify", specRole: "holy", phase: "raid", url: "https://www.zockify.com/forever/bis/", specLabel: "", notes: "Pick your class/spec BiS URL" },
      { id: "src_mb_hub", name: "Mobalytics BiS Hub", shortName: "Mobalytics", provider: "mobalytics", specRole: "holy", phase: "raid", url: "https://mobalytics.gg/wow-forever/bis-lists", specLabel: "", notes: "Pick your class/spec BiS URL" }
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
    if (/hyjal|barrow|onyxia|raid|t1\b|conviction|wild king|kathris|gloomlurker|gharalis|anara|minderel|stillwind|nythus|bandalar|chillhowl|tangleclaw|khalith|well of sorrow|amethrax|umbrinoth|darkhallow/.test(s)) return "Raid";
    if (/pix|xizzix|real|serenity field|weakness analyzer|blessed band of light|channeler's ring|drape of recovery|arcanoweave cloak|penitent's cinch|magician's cord/.test(s)) return "Pix Xizzix";
    if (/quest|t0\.5|0\.5|virtuous|in dreams/.test(s)) return "Quest";
    if (/craft|tailor|leatherwork|blacksmith|boe|ah\b|auction|world drop|darkmoon/.test(s)) return "Crafted / AH";
    if (/rep|watcher|revered|exalted|honored|argent|thorium|cenarion|pvp|marshal|warlord/.test(s)) return "Reputation";
    if (/scholo|strat|dire maul|dm[ewn]?|brd|ubrs|lbrs|sunken|blackmaw|shaper|dungeon/.test(s)) return "Dungeon";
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
  // Slot Entry Normalizer (Upgrades Legacy Single-Item to Ranked Ladder!)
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
    // Keep top-level name/id/source/alt synced with #1/#2+ for backward compatibility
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

  // ---------------------------------------------------------------------------
  // Starter Presets (WoW: Forever Phase 1 Verified IDs Only)
  // ---------------------------------------------------------------------------
  function buildPresetSlots(templateKey) {
    if (templateKey === "holy_p1_raid") {
      return {
        head: { name: "Halo of Conviction", source: "Onyxia's Lair — Onyxia (T1 Token)", category: "Raid", enchant: "Arcanum of Focus (+8 Healing/SP)", alt: "Virtuous Crown (T0.5)", notes: "5pc T1 bonus (-1s PoM & Penance CD)" },
        neck: { name: "Whisperchain Amulet", source: "Hyjal Summit — Kathris", category: "Raid", enchant: "Enchant Necklace - Healing Power", alt: "Shockseed Amulet (Hyjal) / Animated Chain Necklace (Strat UD)", notes: "Compare against Shockseed in MythicSim" },
        shoulder: { name: "Pauldrons of Conviction", source: "Hyjal Summit — Kathris (T1 / Tailoring)", category: "Raid", enchant: "", alt: "Spritewing Mantle / Shoulders of the First Priestess", notes: "5pc T1 core slot" },
        back: { name: "Shroud of Vitality", source: "Hyjal Summit — Elder Minderel", category: "Raid", enchant: "Enchant Cloak - Superior Defense (+70 Armor)", alt: "Hide of the Wild (BoE LW)", notes: "Strongest Phase 1 healer cloak" },
        chest: { name: "Robes of Conviction", source: "Hyjal Summit — Old Gloomlurker / Wild King (T1)", category: "Raid", enchant: "Enchant Chest - Greater Stats (+4 All) / Major Int", alt: "Robe of Unseen Whispers (Hyjal)", notes: "Locks 5pc T1 cleanly" },
        wrist: { name: "Shackles of Lost Sisters", source: "Hyjal Summit — Kathris", category: "Raid", enchant: "Enchant Bracer - Healing Power (+24)", alt: "Specterskin Bracers (Hyjal — Gharalis)", notes: "High throughput + regen bracers" },
        hands: { name: "Handguards of Conviction", source: "Barrow Deeps / Hyjal (T1 / Tailoring)", category: "Raid", enchant: "Enchant Gloves - Minor Haste (+1%)", alt: "Last Seer's Handwraps (Hyjal)", notes: "5pc T1 core slot" },
        waist: { name: "Belt of Restorative Gales", source: "Hyjal Summit — Sylvestris Dusksong", category: "Raid", enchant: "", alt: "Stagspeaker Sash (Hyjal) / Penitent's Cinch (Pix Xizzix)", notes: "Upgrade over Pix belt" },
        legs: { name: "Lucid Slumber Leggings", source: "Hyjal Summit — Nythus", category: "Raid", enchant: "Arcanum of Focus (+8 Healing/SP)", alt: "Leggings of Conviction (T1) / Moonwoven Leggings", notes: "Swap to T1 Legs if using Blackthorne Boots" },
        feet: { name: "Boots of Conviction", source: "Hyjal Summit — Tracker Stillwind (T1 / Tailoring)", category: "Raid", enchant: "Enchant Boots - Speed (+8% Move Speed)", alt: "Blackthorne Boots / Moonstep Slippers (Hyjal)", notes: "Completes 5pc T1 while keeping Lucid Slumber Legs" },
        ring1: { name: "Astraea's Promise", source: "Hyjal Summit — Time-Lost Battalion (ilvl 75)", category: "Raid", enchant: "", alt: "Warden's Signet of Resolve (The Watchers)", notes: "Top Phase 1 healer ring" },
        ring2: { name: "Votive Ring", source: "Hyjal Summit — Bandalar", category: "Raid", enchant: "", alt: "Blessed Band of Light (Pix Xizzix — 75 Reals)", notes: "Pairs with Astraea's Promise" },
        trinket1: { id: 272439, name: "Serenity Field", source: "Pix Xizzix (Booty Bay — 125 Reals)", category: "Pix Xizzix", enchant: "", alt: "Royal Seal of Eldre'Thalas (Dire Maul)", notes: "True Phase 1 BiS (Unique-Equipped)" },
        trinket2: { name: "Shard of the Scale", source: "Onyxia's Lair — Onyxia", category: "Raid", enchant: "", alt: "Mindtap Talisman (Dire Maul West) / Darkmoon Card: Blue Dragon", notes: "Swap Mindtap/Royal Seal for shorter fights" },
        mainhand: { name: "Gallowsbough", source: "Barrow Deeps — Khalith the Dreadspinner (2H Staff)", category: "Raid", enchant: "Enchant Weapon - Healing Power (+55)", alt: "Matron's Call (Onyxia)", notes: "2H Staff; clear OH unless running 1H + OH" },
        offhand: { name: "(2H Staff Equipped — Gallowsbough)", source: "Only needed if swapping to 1H Matron's Call", category: "Raid", enchant: "", alt: "Despair's End (Hyjal — Nythus) / Penelope's Rose", notes: "Keep clear unless running 1H + OH combo" },
        ranged: { name: "Sorrow's Reflection", source: "Barrow Deeps — Well of Sorrow", category: "Raid", enchant: "", alt: "Wand of Pale Light (Hyjal — Anara) / Torch of Light (Crafted)", notes: "Check Zockify vs Wand of Forgotten Wails" }
      };
    }
    if (templateKey === "holy_p1_preraid") {
      return {
        head: { name: "Virtuous Crown", source: "Tier 0.5 Questline", category: "Quest", enchant: "Arcanum of Focus (+8 Healing/SP)", alt: "Cassandra's Grace (AH / World Drop)", notes: "Huge pre-raid HPS upgrade" },
        neck: { name: "Jeweled Amulet of Cainwyn", source: "World Drop / AH (BoE)", category: "Crafted / AH", enchant: "Enchant Necklace - Healing Power", alt: "Animated Chain Necklace (Strat UD)", notes: "Verify Forever stats before buying" },
        shoulder: { name: "Virtuous Mantle", source: "Tier 0.5 Questline", category: "Quest", enchant: "", alt: "Mooncloth Shoulders (Tailoring BoE)", notes: "Solid T0.5 piece" },
        back: { name: "Hide of the Wild", source: "Leatherworking (BoE / Commission)", category: "Crafted / AH", enchant: "Enchant Cloak - Superior Defense", alt: "Drape of Recovery (Pix Xizzix — 75 Reals)", notes: "Strong HPS cloak — save Reals for trinket/belt" },
        chest: { name: "Virtuous Robe", source: "Tier 0.5 Questline", category: "Quest", enchant: "Enchant Chest - Greater Stats (+4 All)", alt: "Robes of the Exalted (Strat UD)", notes: "Best non-Tailor pre-raid chest" },
        wrist: { name: "Virtuous Bracers", source: "Tier 0.5 Questline", category: "Quest", enchant: "Enchant Bracer - Healing Power (+24)", alt: "Loomguard Armbraces", notes: "Easy early T0.5 step" },
        hands: { name: "Virtuous Mitts", source: "Tier 0.5 Questline", category: "Quest", enchant: "Enchant Gloves - Minor Haste (+1%)", alt: "Hands of the Exalted Herald (BRD)", notes: "T0.5 core" },
        waist: { id: 272394, name: "Penitent's Cinch", source: "Pix Xizzix (Booty Bay — 100 Reals)", category: "Pix Xizzix", enchant: "", alt: "Whipvine Cord (Dire Maul East)", notes: "Best pre-raid waist" },
        legs: { name: "Virtuous Skirt", source: "Tier 0.5 Questline", category: "Quest", enchant: "Arcanum of Focus (+8 Healing/SP)", alt: "Devout Skirt (Scholo) / Senior Designer's Pantaloons", notes: "Hold expensive arcanum until keeper legs" },
        feet: { name: "Virtuous Sandals", source: "Tier 0.5 Questline", category: "Quest", enchant: "Enchant Boots - Speed (+8% Move Speed)", alt: "Omnicast Boots (BRD)", notes: "T0.5 core" },
        ring1: { name: "Warden's Signet of Resolve", source: "The Watchers Reputation", category: "Reputation", enchant: "", alt: "Blessed Band of Light (Pix Xizzix — 75 Reals)", notes: "Huge pre-raid ring" },
        ring2: { name: "Fordring's Seal", source: "Quest: In Dreams (EPL)", category: "Quest", enchant: "", alt: "Band of Mending (Strat Live)", notes: "Guaranteed quest reward" },
        trinket1: { id: 272439, name: "Serenity Field", source: "Pix Xizzix (Booty Bay — 125 Reals)", category: "Pix Xizzix", enchant: "", alt: "Burst of Knowledge (BRD)", notes: "Priority #1 Pix purchase" },
        trinket2: { name: "Mindtap Talisman", source: "Dire Maul West — Magister Kalendris", category: "Dungeon", enchant: "", alt: "Royal Seal of Eldre'Thalas / Darkmoon Card: Blue Dragon", notes: "Great pre-raid mana trinket" },
        mainhand: { name: "Gallowsbough", source: "Barrow Deeps — Khalith", category: "Raid", enchant: "Enchant Weapon - Healing Power (+55)", alt: "Glowing Brightwood Staff (BoE) / The Hammer of Grace", notes: "2H BiS bridge" },
        offhand: { name: "(2H Staff Equipped)", source: "Skip while using Gallowsbough", category: "Dungeon", enchant: "", alt: "Brightly Glowing Stone / Penelope's Rose", notes: "" },
        ranged: { name: "Lunar Wand of the Prophet", source: "Dungeon / AH", category: "Dungeon", enchant: "", alt: "Banshee Finger (Strat UD) / Mana Channeling Wand", notes: "Until Sorrow's Reflection drops" }
      };
    }
    if (templateKey === "shadow_p1_raid") {
      return {
        head: { name: "Crown of the Shadowed Mind", source: "Phase 1 Raid (Verify T1 Shadow / Onyxia)", category: "Raid", enchant: "Arcanum of Focus (+8 SP)", alt: "Virtuous Shadow Crown (T0.5)", notes: "Target 17% spell hit (170 rating w/ talents)" },
        neck: { name: "Choker of the Fire Lord / Hyjal Shadow Neck", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "", alt: "Star of Mystaria (Hit)", notes: "Verify live MythicSim Shadow BiS" },
        shoulder: { name: "Virtuous Shadow Mantle", source: "Tier 0.5 Questline / Hyjal T1", category: "Quest", enchant: "", alt: "Burial Shawl (Scholo)", notes: "" },
        back: { id: 272411, name: "Arcanoweave Cloak", source: "Pix Xizzix (Booty Bay — 75 Reals)", category: "Pix Xizzix", enchant: "Enchant Cloak - Greater Resistance (+5 All)", alt: "Amplifying Cloak (DMW)", notes: "" },
        chest: { name: "Tier 1 Shadow Chest / Hyjal Drop", source: "Hyjal Summit", category: "Raid", enchant: "Enchant Chest - Greater Stats (+4 All)", alt: "Robe of Winter Night (Tailoring BoE)", notes: "" },
        wrist: { name: "Hyjal Caster Bracers", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "Enchant Bracer - Mana Regen (+4 MP5)", alt: "Dryad's Wrist Bindings (WSG)", notes: "" },
        hands: { name: "Felcloth Gloves", source: "Tailoring (BoE / AH)", category: "Crafted / AH", enchant: "Enchant Gloves - Minor Haste (+1%)", alt: "T1 Shadow Hands", notes: "" },
        waist: { id: 272393, name: "Magician's Cord", source: "Pix Xizzix (Booty Bay — 100 Reals)", category: "Pix Xizzix", enchant: "", alt: "Ban'thok Sash (BRD — Hit)", notes: "" },
        legs: { name: "Hyjal Shadow Leggings / T1 Shadow", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "Arcanum of Focus (+8 SP)", alt: "Skyshroud Leggings (LBRS)", notes: "" },
        feet: { name: "T1 Shadow Boots / Hyjal Drop", source: "Hyjal Summit", category: "Raid", enchant: "Enchant Boots - Speed (+8% Move Speed)", alt: "Maleki's Footwraps (Strat UD)", notes: "" },
        ring1: { id: 272406, name: "Channeler's Ring", source: "Pix Xizzix (Booty Bay — 75 Reals)", category: "Pix Xizzix", enchant: "", alt: "Maiden's Circle", notes: "" },
        ring2: { name: "Hyjal Caster Ring", source: "Hyjal Summit", category: "Raid", enchant: "", alt: "Songstone of Ironforge", notes: "" },
        trinket1: { id: 272438, name: "Weakness Analyzer", source: "Pix Xizzix (Booty Bay — 125 Reals)", category: "Pix Xizzix", enchant: "", alt: "Briarwood Reed (UBRS)", notes: "" },
        trinket2: { name: "Cleansed Vilebranch Icon", source: "Phase 1 / Raid Trinket", category: "Raid", enchant: "", alt: "Burst of Knowledge (BRD) / Eye of the Beast", notes: "Verify via MythicSim Shadow BiS" },
        mainhand: { name: "Phase 1 Raid Caster Staff / Dagger", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "Enchant Weapon - Spell Power (+30 SP)", alt: "Rod of the Ogre Magi (DMN)", notes: "" },
        offhand: { name: "Raid Caster Off-Hand (if 1H)", source: "Hyjal Summit / Barrow Deeps", category: "Raid", enchant: "", alt: "Tome of Shadow Force", notes: "" },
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
            ilvl: it.ilvl || null,
            quality: it.quality || null,
            stats: formatStatsText(it.stats),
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
  // Per-Character State Storage (Backward-Compatible + Source Registry)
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

  function isActiveCharPriest() {
    return getActiveClassName().toLowerCase().includes("priest");
  }

  function getCharBucket() {
    if (typeof state !== "object" || !state) return { activeSetId: null, sets: [], sources: [] };
    if (!state.gearListsByChar || typeof state.gearListsByChar !== "object") {
      state.gearListsByChar = {};
    }
    const key = getActiveCharKey();
    if (!state.gearListsByChar[key]) {
      const sets = [];
      if (isActiveCharPriest()) {
        sets.push({
          id: "gl_holy_p1_raid",
          name: "My Holy Raid Plan",
          specRole: "holy",
          description: "Non-Tailor 5pc Tier 1 (Vestments of Conviction: -1s PoM & Penance CD) + Gallowsbough + Serenity Field. Compare against MythicSim, Zockify & Mobalytics anytime.",
          updatedAt: Date.now(),
          slots: buildPresetSlots("holy_p1_raid")
        });
        sets.push({
          id: "gl_holy_p1_preraid",
          name: "Holy — Pre-Raid / T0.5",
          specRole: "holy",
          description: "Phase 1 stepping stones (T0.5 Virtuous core, Hide of the Wild, Pix Xizzix Serenity Field & Penitent's Cinch, Watchers rep ring).",
          updatedAt: Date.now(),
          slots: buildPresetSlots("holy_p1_preraid")
        });
      }
      state.gearListsByChar[key] = {
        activeSetId: sets[0] ? sets[0].id : null,
        sets,
        sources: getDefaultSourcesForClass(getActiveClassName())
      };
      persist();
    }
    const bucket = state.gearListsByChar[key];
    if (!Array.isArray(bucket.sets)) bucket.sets = [];
    if (!Array.isArray(bucket.sources) || bucket.sources.length === 0) {
      bucket.sources = getDefaultSourcesForClass(getActiveClassName());
      persist();
    }
    // Check if activeSetId references either a custom set or a loaded source
    const allIds = new Set([
      ...bucket.sets.map(s => s.id),
      ...bucket.sources.filter(src => src.snapshot && src.snapshot.slots).map(src => `srcview:${src.id}`)
    ]);
    if (bucket.activeSetId && !allIds.has(bucket.activeSetId)) {
      bucket.activeSetId = bucket.sets[0] ? bucket.sets[0].id : (bucket.sources[0] ? `srcview:${bucket.sources[0].id}` : null);
    }
    if (!bucket.activeSetId && bucket.sets[0]) bucket.activeSetId = bucket.sets[0].id;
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
    const rawId = id.slice(8);
    return bucket.sources.find(s => s.id === rawId) || null;
  }

  function getActiveViewSet() {
    const custom = getActiveCustomSet();
    if (custom) return { isUpstream: false, setObj: custom, sourceObj: null };
    const src = getActiveSourceObj();
    if (src && src.snapshot && src.snapshot.slots) {
      return {
        isUpstream: true,
        sourceObj: src,
        setObj: {
          id: `srcview:${src.id}`,
          name: src.name,
          specRole: src.specRole || "holy",
          description: `${src.notes || ""}${src.snapshot.preRaidOnly ? " · Note: Upstream currently lists Pre-Raid only for this spec." : ""}`,
          updatedAt: src.lastFetchedAt || 0,
          slots: src.snapshot.slots
        }
      };
    }
    if (getCharBucket().sets[0]) return { isUpstream: false, setObj: getCharBucket().sets[0], sourceObj: null };
    return { isUpstream: false, setObj: null, sourceObj: null };
  }

  // Expose tracked sources to Update Center (updates-hub.js)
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
  // Owned / Equipped / Bags / Bank Auto-Detection
  // ---------------------------------------------------------------------------
  function buildOwnedIndex() {
    const equippedIds = new Set();
    const equippedNames = new Set();
    const equippedBySlot = {};
    const bankIds = new Set();
    const bankNames = new Set();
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

    Object.values(loadouts).forEach(map => {
      if (!map || typeof map !== "object") return;
      Object.values(map).forEach(it => addToSet(it, allOwnedIds, allOwnedNames));
    });

    (ch.bagItems || []).forEach(it => addToSet(it, allOwnedIds, allOwnedNames));
    (ch.bankItems || []).forEach(it => addToSet(it, bankIds, bankNames));

    if (typeof PIX_XIZZIX_CASTER_ITEMS !== "undefined" && Array.isArray(PIX_XIZZIX_CASTER_ITEMS)) {
      PIX_XIZZIX_CASTER_ITEMS.forEach(p => {
        if (equippedIds.has(Number(p.id))) equippedNames.add(normName(p.name));
        if (allOwnedIds.has(Number(p.id))) allOwnedNames.add(normName(p.name));
        if (bankIds.has(Number(p.id))) bankNames.add(normName(p.name));
      });
    }

    return { equippedIds, equippedNames, equippedBySlot, bankIds, bankNames, allOwnedIds, allOwnedNames };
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

  function evaluateSlotStatus(slotId, rawEntry, owned) {
    const entry = normalizeSlotEntry(rawEntry);
    if (!entry.candidates.length) {
      return { state: "empty", label: "Empty", obtained: false, equippedItem: owned.equippedBySlot[slotId] || null, entry };
    }
    const primary = entry.candidates[0];
    const pStatus = evaluateCandidateOwnership(primary, owned);
    if (pStatus.obtained) {
      return { ...pStatus, equippedItem: owned.equippedBySlot[slotId] || null, entry };
    }
    if (entry.manualObtained) {
      return { state: "manual", label: "Obtained", obtained: true, equippedItem: owned.equippedBySlot[slotId] || null, entry };
    }
    // Check #2+ alts
    for (let i = 1; i < entry.candidates.length; i++) {
      const altSt = evaluateCandidateOwnership(entry.candidates[i], owned);
      if (altSt.obtained) {
        return { state: "alt-owned", label: `#${i + 1} Alt Owned`, obtained: false, altIdx: i, equippedItem: owned.equippedBySlot[slotId] || null, entry };
      }
    }
    return { state: "missing", label: "Missing", obtained: false, equippedItem: owned.equippedBySlot[slotId] || null, entry };
  }

  function computeSetProgress(setObj, owned) {
    if (!setObj || !setObj.slots) return { obtained: 0, total: 0, missingByCat: {} };
    let obtained = 0;
    let total = 0;
    const missingByCat = {};
    SLOTS.forEach(s => {
      const entry = normalizeSlotEntry(setObj.slots[s.id]);
      if (!entry.candidates.length) return;
      if (/^\(2h staff/i.test(String(entry.candidates[0].name || "").trim())) return;
      total += 1;
      const st = evaluateSlotStatus(s.id, entry, owned);
      if (st.obtained) {
        obtained += 1;
      } else {
        const cat = entry.candidates[0].category || "PvP / Other";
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
  // DOM Mounting (Respects Gear Planner Host When Present!)
  // ---------------------------------------------------------------------------
  function ensureDomMounted() {
    const plannerMounted = !!document.getElementById("gp-pane-bis");
    if (!plannerMounted) {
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
    }

    if (!document.getElementById("glSlotModal")) {
      const wrap = document.createElement("div");
      wrap.innerHTML = `
        <!-- MODAL: RANKED SLOT LADDER EDITOR -->
        <div class="modal-backdrop" id="glSlotModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3 id="glSlotModalTitle">Edit Slot Ladder</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <form onsubmit="glSaveSlotForm(event)">
              <div class="modal-body">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:12px;color:var(--muted);">Rank your <strong>#1 BiS</strong>, <strong>#2 Raid Alt</strong>, and <strong>#3 Pre-Raid / Budget</strong> options — top item tracks progress.</span>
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
                  <input type="checkbox" id="glSlotManualObtained" /> Mark slot as Obtained (manual override — e.g. held on another character)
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

        <!-- MODAL: CREATE / EDIT GEAR SET -->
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
                    <option value="holy_p1_raid">Priest Preset: Holy Phase 1 Raid BiS (5pc T1)</option>
                    <option value="holy_p1_preraid">Priest Preset: Holy Pre-Raid / T0.5</option>
                    <option value="shadow_p1_raid">Priest Preset: Shadow Phase 1 Raid BiS</option>
                  </select>
                </div>
                <div class="field">
                  <label>Description / Notes</label>
                  <textarea id="glSetDescInput" rows="3" placeholder="e.g. 5pc Vestments of Conviction + Serenity Field + Shard of the Scale..."></textarea>
                </div>
              </div>
              <div class="modal-foot">
                <button type="button" class="bar-btn" onclick="glCloseModals()">Cancel</button>
                <button type="submit" class="bar-btn green" id="glSetSubmitBtn">Create Set</button>
              </div>
            </form>
          </div>
        </div>

        <!-- MODAL: ADD / MANAGE PLUGGABLE BIS SOURCES -->
        <div class="modal-backdrop" id="glSourceModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3>🌐 Add / Manage BiS Sources</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <div class="modal-body">
              <div style="font-size:12px;color:var(--muted);">Plug in any WoW: Forever BiS page (<strong>MythicSim</strong>, <strong>Zockify</strong>, <strong>Mobalytics</strong>, Wowhead guide, Timesaver, or future community site). Every fetched source appears in your toggle bar and feeds the <strong>Consensus Diff</strong> view!</div>
              <form onsubmit="glAddCustomSourceForm(event)" class="gl-add-source-box">
                <div class="form-grid">
                  <div class="field">
                    <label>Source Name *</label>
                    <input type="text" id="glSrcNameInput" required placeholder="e.g. Wowhead Holy BiS" />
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
                    <input type="url" id="glSrcUrlInput" required placeholder="https://www.zockify.com/forever/priest/holy/" />
                  </div>
                  <button type="submit" class="bar-btn green">+ Add Source</button>
                </div>
              </form>
              <div id="glSourcesManageList" class="gl-sources-manage-list"></div>
            </div>
            <div class="modal-foot">
              <button type="button" class="bar-btn" onclick="glCloseModals()">Close</button>
            </div>
          </div>
        </div>

        <!-- MODAL: UPSTREAM BIS DIFF VIEWER -->
        <div class="modal-backdrop" id="glDiffModal">
          <div class="modal wide">
            <div class="modal-head">
              <h3 id="glDiffModalTitle">🔔 Upstream BiS Changes</h3>
              <button type="button" class="mini-btn danger" onclick="glCloseModals()">✕</button>
            </div>
            <div class="modal-body" id="glDiffModalBody"></div>
            <div class="modal-foot">
              <button type="button" class="bar-btn" onclick="glCloseModals()">Close</button>
              <button type="button" class="bar-btn green" id="glDiffApplyBtn" onclick="glApplyPendingDiff()">Apply Updated Snapshot</button>
            </div>
          </div>
        </div>

        <!-- MODAL: IMPORT / PASTE FROM GOOGLE SHEETS OR JSON -->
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
      while (wrap.firstElementChild) {
        document.body.appendChild(wrap.firstElementChild);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Smart Import Parser (Google Sheets TSV/CSV & wowhub-gearlist JSON)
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
              if (typeof v === "string") {
                slots[sk] = normalizeSlotEntry({ name: v.trim() });
              } else {
                slots[sk] = normalizeSlotEntry(v);
              }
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
      let enchant = "", alt = "", notes = "";
      if (/enchant|arcanum|libram|kit|oil|signet/i.test(col3)) { enchant = col3; alt = col4; }
      else if (/enchant|arcanum|libram|kit|oil|signet/i.test(col4)) { alt = col3; enchant = col4; }
      else { alt = col3; notes = col4; }
      used.add(sk);
      slots[sk] = normalizeSlotEntry({
        id: itemId, name: itemName, source, category: guessCategoryFromSource(source, itemName), enchant, alt, notes
      });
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
  // Consensus Diff & By-Boss Builders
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
    const whUrl = cand.id
      ? `https://www.wowhead.com/forever/item=${cand.id}`
      : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(cand.name)}`;
    const whData = cand.id ? `data-wowhead="item=${cand.id}&domain=forever"` : "";
    const qCls = qualityClass(cand.quality);
    const rankLbl = rankIdx === 0 ? "#1 BiS" : `#${rankIdx + 1}`;
    const rankCls = rankIdx === 0 ? "bis" : (rankIdx === 1 ? "alt" : "budget");
    const statusIcon = ow.state === "equipped" ? "✓" : ow.state === "bank" ? "🏦" : ow.state === "bags" ? "🎒" : "";
    const statusMini = ow.obtained
      ? `<span class="gl-own-mini ${ow.state}" title="${escHtml(ow.label)}">${statusIcon} ${escHtml(ow.label)}</span>`
      : "";
    const ilvlMini = cand.ilvl ? `<span class="gl-ilvl-pill">i${escHtml(cand.ilvl)}</span>` : "";
    const deltaMini = cand.delta ? `<span class="gl-delta-pill">${escHtml(cand.delta)}</span>` : "";
    const fcBtn = cand.id
      ? `<button type="button" class="gl-fc-btn" onclick="event.stopPropagation(); openSite('https://foreverchanges.pro/item/${cand.id}')" title="Check ForeverChanges item diffs">Δ FC</button>`
      : "";
    const promoteBtn = (!isUpstream && showPromote && rankIdx > 0)
      ? `<button type="button" class="gl-promote-btn" onclick="event.stopPropagation(); glPromoteCandidate('${slotId}', ${rankIdx})" title="Promote this item to #1 BiS">↑ #1</button>`
      : "";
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

  function renderBySlotTable(activeSet, isUpstream, owned) {
    const q = glSearchText.trim().toLowerCase();
    const rowsHtml = SLOTS.map(slot => {
      const st = evaluateSlotStatus(slot.id, activeSet.slots && activeSet.slots[slot.id], owned);
      const entry = st.entry;

      if (glStatusFilter === "missing" && (st.obtained || st.state === "empty")) return "";
      if (glStatusFilter === "obtained" && !st.obtained) return "";
      if (glCategoryFilter !== "all") {
        const matchCat = entry.candidates.some(c => (c.category || "") === glCategoryFilter);
        if (!matchCat) return "";
      }
      if (q) {
        const hay = [
          slot.label,
          entry.enchant,
          entry.notes,
          ...entry.candidates.map(c => `${c.name} ${c.source} ${c.stats}`)
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return "";
      }

      const eqCur = st.equippedItem;
      const curName = eqCur && eqCur.name ? eqCur.name : "Empty";
      const rowCls = st.obtained ? "gl-row-obtained" : "";

      let ladderHtml = `<span class="gl-empty-slot">Unassigned — click ✏️ to add #1 BiS &amp; alts</span>`;
      if (entry.candidates.length > 0) {
        ladderHtml = `<div class="gl-cand-ladder">${entry.candidates.slice(0, 4).map((c, idx) =>
          renderCandidatePillHtml(c, idx, owned, slot.id, isUpstream, entry.candidates.length > 1)
        ).join("")}</div>`;
        if (entry.notes) {
          ladderHtml += `<div class="gl-note-line">💡 ${escHtml(entry.notes)}</div>`;
        }
      }

      let enchantCellHtml = `<span style="color:var(--muted);font-size:11px;">—</span>`;
      if (slot.enchantable) {
        const tgtEnch = entry.enchant
          ? `<div class="gl-enchant-target">${escHtml(entry.enchant)}</div>`
          : `<div style="color:var(--muted);font-size:11px;">No target enchant</div>`;
        let curEnchHtml = "";
        if (st.state === "equipped" && eqCur) {
          curEnchHtml = eqCur.enchant
            ? `<div class="gl-enchant-cur">Now: ${escHtml(eqCur.enchant)}</div>`
            : `<div class="gl-enchant-missing">⚠ Equipped unenchanted</div>`;
        }
        enchantCellHtml = tgtEnch + curEnchHtml;
      }

      const primary = entry.candidates[0];
      const canPush = primary && primary.name && !st.obtained && !/^\(2h staff/i.test(primary.name);
      const statusIcon = st.state === "equipped" ? "✓ " : st.state === "bank" ? "🏦 " : st.state === "bags" ? "🎒 " : st.state === "manual" ? "☑ " : st.state === "alt-owned" ? "★ " : "";

      return `
        <tr class="${rowCls}">
          <td style="width:36px;text-align:center;">
            ${isUpstream
              ? `<span style="color:${st.obtained ? "var(--green)" : "var(--muted)"};">${st.obtained ? "✓" : "○"}</span>`
              : `<input type="checkbox" ${st.obtained ? "checked" : ""} onchange="glToggleManualObtained('${slot.id}', this.checked)" title="Auto-detected from gear/bags/bank (click for manual override)" />`}
          </td>
          <td style="width:142px;">
            <div class="gl-slot-name">${escHtml(slot.label)}</div>
            <div class="gl-slot-cur" title="Equipped: ${escHtml(curName)}">Now: ${escHtml(curName)}</div>
          </td>
          <td style="width:108px;">
            <span class="gl-status-pill ${st.state === "bank" ? "bags" : st.state}">${statusIcon}${escHtml(st.label)}</span>
          </td>
          <td>${ladderHtml}</td>
          <td style="width:195px;">${enchantCellHtml}</td>
          <td class="gl-actions-cell" style="width:110px;">
            ${!isUpstream ? `<button type="button" class="mini-btn accent" onclick="glOpenSlotModal('${slot.id}')" title="Edit #1/#2/#3 ranked ladder &amp; enchant">✏️</button>` : ""}
            ${isUpstream && primary ? `<button type="button" class="mini-btn gold" onclick="glCopyItemToActivePlan('${slot.id}', 0)" title="Copy #1 BiS to My Plan">→ Plan</button>` : ""}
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
            <th style="width:142px;">Slot &amp; Current</th>
            <th style="width:108px;">Status</th>
            <th>Ranked BiS Ladder (#1 BiS → Alts &amp; Source)</th>
            <th style="width:195px;">Target Enchant</th>
            <th style="width:110px;text-align:right;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px;">No slots match your filter.</td></tr>`}
        </tbody>
      </table>
    `;
  }

  function renderByBossMatrix(activeSet, owned) {
    const groups = new Map();
    SLOTS.forEach(slot => {
      const entry = normalizeSlotEntry(activeSet.slots && activeSet.slots[slot.id]);
      entry.candidates.slice(0, 3).forEach((cand, idx) => {
        if (!cand || !cand.name || /^\(2h staff/i.test(cand.name)) return;
        const ow = evaluateCandidateOwnership(cand, owned);
        if (glStatusFilter === "missing" && ow.obtained) return;
        if (glStatusFilter === "obtained" && !ow.obtained) return;
        if (glCategoryFilter !== "all" && (cand.category || "") !== glCategoryFilter) return;
        const srcKey = (cand.source || cand.category || "Unspecified Source").replace(/\s*\(T1.*?\)/i, "").trim();
        if (glSearchText.trim()) {
          const hay = `${srcKey} ${cand.name} ${slot.label}`.toLowerCase();
          if (!hay.includes(glSearchText.trim().toLowerCase())) return;
        }
        if (!groups.has(srcKey)) groups.set(srcKey, { source: srcKey, category: cand.category || "Raid", items: [] });
        groups.get(srcKey).items.push({ slotLabel: slot.label, slotId: slot.id, rank: idx + 1, cand, ow });
      });
    });

    const sorted = [...groups.values()].sort((a, b) => {
      const aMiss = a.items.filter(x => !x.ow.obtained && x.rank === 1).length;
      const bMiss = b.items.filter(x => !x.ow.obtained && x.rank === 1).length;
      return bMiss - aMiss || b.items.length - a.items.length;
    });

    if (!sorted.length) {
      return `<div class="gl-empty-state">No raid/boss drops match your current filter.</div>`;
    }

    return `<div class="gl-boss-grid">${sorted.map(g => {
      const needed = g.items.filter(x => !x.ow.obtained).length;
      const bisNeeded = g.items.filter(x => !x.ow.obtained && x.rank === 1).length;
      return `
        <div class="gl-boss-card ${bisNeeded > 0 ? "has-bis" : ""}">
          <div class="gl-boss-head">
            <div>
              <span class="gl-cat-badge ${catBadgeClass(g.category)}" style="margin-right:6px;">${escHtml(g.category)}</span>
              <strong>${escHtml(g.source)}</strong>
            </div>
            <span class="tag ${bisNeeded > 0 ? "holy" : (needed > 0 ? "accent" : "green")}">${bisNeeded > 0 ? `${bisNeeded} #1 BiS Needed` : (needed > 0 ? `${needed} Alt Needed` : "Cleared ✓")}</span>
          </div>
          <div class="gl-boss-items">
            ${g.items.map(it => {
              const whUrl = it.cand.id ? `https://www.wowhead.com/forever/item=${it.cand.id}` : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(it.cand.name)}`;
              const whData = it.cand.id ? `data-wowhead="item=${it.cand.id}&domain=forever"` : "";
              return `
                <div class="gl-boss-item-row ${it.ow.obtained ? "owned" : ""}">
                  <span class="gl-rank-badge ${it.rank === 1 ? "bis" : "alt"}">#${it.rank}</span>
                  <span class="tag muted">${escHtml(it.slotLabel)}</span>
                  <a class="gl-item-link ${qualityClass(it.cand.quality)}" href="${escHtml(whUrl)}" ${whData} onclick="event.preventDefault(); openSite('${escHtml(whUrl)}')">${escHtml(it.cand.name)}</a>
                  <span class="gl-own-mini ${it.ow.state}" style="margin-left:auto;">${escHtml(it.ow.label)}</span>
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
          <div style="margin-top:6px;color:var(--muted);">Click <strong>↻ Fetch</strong> on <strong>Zockify</strong>, <strong>MythicSim</strong>, or <strong>Mobalytics</strong> in the BiS Source strip above to compare picks side-by-side!</div>
        </div>
      `;
    }

    let agreedCount = 0;
    let contestedCount = 0;
    const rowsHtml = SLOTS.map(slot => {
      const picks = sources.map(src => {
        const entry = normalizeSlotEntry(src.slots && src.slots[slot.id]);
        return { src, top: entry.candidates[0] || null };
      });
      const nonEmpty = picks.filter(p => p.top && p.top.name);
      const uniqueNames = [...new Set(nonEmpty.map(p => normName(p.top.name)))];
      const isAgreed = nonEmpty.length >= 2 && uniqueNames.length === 1;
      const isContested = nonEmpty.length >= 2 && uniqueNames.length > 1;
      if (isAgreed) agreedCount++;
      if (isContested) contestedCount++;

      const statusBadge = isAgreed
        ? `<span class="tag green">✓ Agreed (${nonEmpty.length}/${nonEmpty.length})</span>`
        : isContested
          ? `<span class="tag holy">⚡ Contested</span>`
          : `<span class="tag muted">Partial</span>`;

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
              ${!src.isCustom ? `<button type="button" class="gl-promote-btn" onclick="glCopyNamedToMyPlan('${slot.id}', '${escHtml(src.id)}')" title="Use this pick as #1 in My Plan">Use</button>` : ""}
            </div>
            ${top.source ? `<div style="font-size:10.5px;color:var(--muted);">${escHtml(top.source)}</div>` : ""}
          </td>
        `;
      }).join("");

      return `
        <tr>
          <td style="font-weight:700;color:#fff;white-space:nowrap;">${escHtml(slot.label)}</td>
          <td style="white-space:nowrap;">${statusBadge}</td>
          ${colsHtml}
        </tr>
      `;
    }).join("");

    return `
      <div class="gl-consensus-summary">
        <span class="tag green">✓ ${agreedCount} Agreed Slots</span>
        <span class="tag holy">⚡ ${contestedCount} Contested Slots (prime candidates to sim!)</span>
        <span style="font-size:11.5px;color:var(--muted);margin-left:auto;">Comparing ${sources.length} sources for <strong>${escHtml(role.toUpperCase())}</strong></span>
      </div>
      <div style="overflow-x:auto;">
        <table class="gl-table">
          <thead>
            <tr>
              <th style="width:110px;">Slot</th>
              <th style="width:130px;">Consensus</th>
              ${sources.map(s => `<th>${escHtml(s.name)} ${s.isCustom ? `<span class="tag gold" style="margin-left:3px;">MINE</span>` : ""}</th>`).join("")}
            </tr>
          </thead>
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
    const { isUpstream, setObj: activeSet, sourceObj } = getActiveViewSet();
    const owned = buildOwnedIndex();

    // Update legacy badge if still present
    const prog = activeSet ? computeSetProgress(activeSet, owned) : { obtained: 0, total: 0, missingByCat: {} };
    const badge = document.getElementById("badge-gearlists");
    if (badge) badge.textContent = `${prog.obtained}/${prog.total || 17}`;
    if (typeof window.gpUpdateSidebarBadge === "function") window.gpUpdateSidebarBadge();

    const mount = document.getElementById("gearListsPanelMount");
    if (!mount) return;

    const pct = prog.total > 0 ? Math.round((prog.obtained / prog.total) * 100) : 0;

    // 1. Custom Set Pills
    const customTabsHtml = bucket.sets.map(s => {
      const p = computeSetProgress(s, owned);
      const isAct = activeSet && !isUpstream && s.id === activeSet.id;
      return `
        <button type="button" class="gl-set-tab ${isAct ? "active spec-" + (s.specRole || "holy") : ""}" onclick="glSelectSet('${escHtml(s.id)}')">
          <span>📋 ${escHtml(s.name)}</span>
          <span class="gl-set-tab-count">${p.obtained}/${p.total || 17}</span>
        </button>
      `;
    }).join("");

    // 2. Upstream Pluggable Source Strip
    const sourceChipsHtml = (bucket.sources || []).map(src => {
      const hasSnap = !!(src.snapshot && src.snapshot.slots);
      const isAct = isUpstream && sourceObj && sourceObj.id === src.id;
      const fetching = glIsFetchingSourceId === src.id;
      const staleDot = src.hasUpstreamUpdate ? `<span class="gl-upd-dot" title="Upstream update detected!">●</span>` : "";
      const phaseTag = src.phase === "preraid" ? "PRE" : "T1";
      return `
        <div class="gl-source-chip-wrap ${isAct ? "active" : ""} ${src.hasUpstreamUpdate ? "has-update" : ""}">
          <button type="button" class="gl-src-main-btn" onclick="${hasSnap ? `glSelectSet('srcview:${escHtml(src.id)}')` : `glFetchSource('${escHtml(src.id)}')`}" title="${escHtml(src.url)}">
            ${staleDot}
            <span>${escHtml(src.name)}</span>
            <span class="gl-phase-mini">${phaseTag}</span>
            ${hasSnap ? `<span class="gl-src-cnt">${Object.keys(src.snapshot.slots).length}</span>` : `<span class="gl-src-cnt fetch">Pull</span>`}
          </button>
          <button type="button" class="gl-src-fetch-btn" onclick="glFetchSource('${escHtml(src.id)}')" ${fetching ? "disabled" : ""} title="Fetch latest live snapshot from ${escHtml(src.name)}">${fetching ? "⏳" : "↻"}</button>
          <button type="button" class="gl-src-fetch-btn" onclick="openSite('${escHtml(src.url)}')" title="Open ${escHtml(src.name)} in browser tab">↗</button>
        </div>
      `;
    }).join("");

    const missingSrcChips = Object.entries(prog.missingByCat)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, cnt]) => `<span class="gl-src-chip">${escHtml(cat)}: <strong>${cnt}</strong></span>`)
      .join("");

    let contentHtml = "";
    if (!activeSet) {
      contentHtml = `<div class="gl-empty-state">Create a custom set (+ New Set) or click any upstream BiS source above to pull live recommendations!</div>`;
    } else if (glViewMode === "boss") {
      contentHtml = renderByBossMatrix(activeSet, owned);
    } else if (glViewMode === "diff") {
      contentHtml = renderConsensusDiffView(activeSet, owned);
    } else {
      contentHtml = renderBySlotTable(activeSet, isUpstream, owned);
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
          <!-- Custom Sets Row -->
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <div class="gl-set-tabs">${customTabsHtml || `<span style="font-size:12px;color:var(--muted);">No custom sets yet — click <strong>+ New Set</strong> or clone a fetched source!</span>`}</div>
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

          <!-- Upstream Pluggable BiS Sources Strip -->
          <div class="gl-sources-strip">
            <span class="gl-strip-label">Live Sources:</span>
            <div class="gl-sources-row">${sourceChipsHtml}</div>
            <button type="button" class="mini-btn" onclick="glOpenManageSourcesModal()" title="Add a custom BiS URL or manage sources">+ Add</button>
          </div>

          ${activeSet ? `
            <div class="gl-hero">
              <div class="gl-hero-left">
                <div class="gl-hero-title">
                  <span>${escHtml(activeSet.name)}</span>
                  <span class="tag ${activeSet.specRole === "shadow" ? "shadow" : activeSet.specRole === "utility" ? "accent" : "holy"}">${escHtml((activeSet.specRole || "holy").toUpperCase())}</span>
                  ${isUpstream ? `<span class="tag accent">Live Source Snapshot</span>` : `<span class="tag gold">Custom Plan</span>`}
                  ${isUpstream && sourceObj && sourceObj.snapshot && sourceObj.snapshot.remoteDate ? `<span class="tag muted">Updated ${escHtml(sourceObj.snapshot.remoteDate)}</span>` : ""}
                </div>
                <p class="gl-hero-desc">${escHtml(activeSet.description || "Ranked slot ladder synced automatically with equipped gear, bags, and bank.")}</p>
                ${missingSrcChips ? `<div class="gl-source-chips"><span style="font-size:11px;color:var(--muted);align-self:center;">Still hunting (#1):</span> ${missingSrcChips}</div>` : `<div class="gl-source-chips"><span class="tag green">🎉 Set Complete!</span></div>`}
              </div>
              <div class="gl-hero-progress">
                <div class="gl-prog-row">
                  <span>#1 BiS Progress</span>
                  <strong>${prog.obtained} / ${prog.total || 17} (${pct}%)</strong>
                </div>
                <div class="gl-prog-track"><div class="gl-prog-fill" style="width:${pct}%;"></div></div>
                <div style="font-size:10.8px;color:var(--muted);text-align:right;">Equipped, bags &amp; bank auto-checked</div>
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
                <input type="text" class="gl-search" value="${escHtml(glSearchText)}" placeholder="🔍 Search item, boss, enchant..." oninput="glSetSearch(this.value)" />
              </div>
            </div>
          ` : ""}
        </div>
        ${contentHtml}
      </div>
    `;

    try {
      if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") {
        window.$WowheadPower.refreshLinks();
      }
    } catch (_) {}
  }

  // ---------------------------------------------------------------------------
  // Interactive Actions (Exposed on window)
  // ---------------------------------------------------------------------------
  window.renderGearListsTab = renderGearListsTab;
  window.glCloseModals = hideGlModals;
  window.glSetViewMode = function (m) { glViewMode = ["slot", "boss", "diff"].includes(m) ? m : "slot"; renderGearListsTab(); };
  window.glSelectSet = function (setId) { getCharBucket().activeSetId = setId; persist(); renderGearListsTab(); };
  window.glSetStatusFilter = function (f) { glStatusFilter = f || "all"; renderGearListsTab(); };
  window.glSetCategoryFilter = function (c) { glCategoryFilter = c || "all"; renderGearListsTab(); };
  window.glSetSearch = function (val) { glSearchText = val || ""; renderGearListsTab(); };

  window.glToggleManualObtained = function (slotId, checked) {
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

  window.glPromoteCandidate = function (slotId, idx) {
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

  window.glCopyItemToActivePlan = function (slotId, candIdx) {
    const bucket = getCharBucket();
    const src = getActiveSourceObj();
    if (!src || !src.snapshot || !src.snapshot.slots || !src.snapshot.slots[slotId]) return;
    const target = bucket.sets.find(s => (s.specRole || "holy") === (src.specRole || "holy")) || bucket.sets[0];
    if (!target) { notify("Create a Custom Set first (+ New Set)."); return; }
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

  window.glCopyNamedToMyPlan = function (slotId, srcViewId) {
    const bucket = getCharBucket();
    const rawId = String(srcViewId || "").replace(/^srcview:/, "");
    const src = bucket.sources.find(s => s.id === rawId);
    if (!src || !src.snapshot || !src.snapshot.slots || !src.snapshot.slots[slotId]) return;
    const target = bucket.sets.find(s => (s.specRole || "holy") === (src.specRole || "holy")) || bucket.sets[0];
    if (!target) { notify("Create a Custom Set first (+ New Set)."); return; }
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

  // --- Fetch Live BiS Source + Diff Detection ---
  window.glFetchSource = async function (sourceId) {
    if (!window.wowHub || typeof window.wowHub.fetchBisSource !== "function") {
      notify("BiS fetcher unavailable — restart app after applying Patch ZIP.");
      return;
    }
    const bucket = getCharBucket();
    const src = bucket.sources.find(s => s.id === sourceId);
    if (!src) return;

    glIsFetchingSourceId = sourceId;
    renderGearListsTab();
    notify(`⏳ Fetching ${src.name}...`);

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
        notify(`Could not fetch ${src.name}: ${(res && res.error) || "Unknown error"}`);
        return;
      }

      const prevSnap = src.snapshot;
      if (prevSnap && prevSnap.slots && prevSnap.contentHash && prevSnap.contentHash !== res.contentHash) {
        // Build diff summary & prompt user
        const diffs = [];
        SLOTS.forEach(sl => {
          const oldTop = normalizeSlotEntry(prevSnap.slots[sl.id]).candidates[0];
          const newTop = normalizeSlotEntry(res.slots[sl.id]).candidates[0];
          const oName = oldTop ? oldTop.name : "(empty)";
          const nName = newTop ? newTop.name : "(empty)";
          if (normName(oName) !== normName(nName)) {
            diffs.push({ slotLabel: sl.label, oldName: oName, newName: nName });
          }
        });
        if (diffs.length > 0) {
          glLastDiffState = { sourceId, snapshot: res, diffs };
          renderDiffModal(src, diffs, res);
          showGlModal("glDiffModal");
          return;
        }
      }

      // First fetch or unchanged content — save cleanly and select it!
      src.snapshot = res;
      src.lastFetchedAt = Date.now();
      src.hasUpstreamUpdate = false;
      bucket.activeSetId = `srcview:${src.id}`;
      persist();
      renderGearListsTab();
      notify(`✅ Synced ${src.name}: ${res.slotCount} slots (${res.idHits} IDs linked)${res.preRaidOnly ? " · Pre-Raid only" : ""}!`);
    } catch (e) {
      notify(`Fetch error: ${e.message || e}`);
    } finally {
      glIsFetchingSourceId = "";
      renderGearListsTab();
    }
  };

  function renderDiffModal(src, diffs, newSnap) {
    ensureDomMounted();
    document.getElementById("glDiffModalTitle").textContent = `🔔 ${src.name} Updated (${diffs.length} #1 Change${diffs.length === 1 ? "" : "s"})`;
    document.getElementById("glDiffModalBody").innerHTML = `
      <div class="addon-modal-banner">
        Previous: <code>${escHtml((src.snapshot && src.snapshot.remoteDate) || "Earlier")}</code> → New: <strong>${escHtml(newSnap.remoteDate || new Date().toLocaleDateString())}</strong>
      </div>
      <table class="gl-table">
        <thead><tr><th>Slot</th><th>Previous #1</th><th>New #1</th></tr></thead>
        <tbody>
          ${diffs.map(d => `
            <tr>
              <td style="font-weight:700;color:#fff;">${escHtml(d.slotLabel)}</td>
              <td style="color:#fca5a5;">${escHtml(d.oldName)}</td>
              <td style="color:#6ee7b7;font-weight:700;">${escHtml(d.newName)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  }

  window.glApplyPendingDiff = function () {
    if (!glLastDiffState) return;
    const bucket = getCharBucket();
    const src = bucket.sources.find(s => s.id === glLastDiffState.sourceId);
    if (src) {
      src.snapshot = glLastDiffState.snapshot;
      src.lastFetchedAt = Date.now();
      src.hasUpstreamUpdate = false;
      bucket.activeSetId = `srcview:${src.id}`;
      persist();
    }
    glLastDiffState = null;
    hideGlModals();
    renderGearListsTab();
    notify("✅ Applied updated upstream BiS snapshot!");
  };

  // --- Manage Pluggable Sources Modal ---
  window.glOpenManageSourcesModal = function () {
    ensureDomMounted();
    renderManageSourcesList();
    showGlModal("glSourceModal");
  };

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

  window.glAddCustomSourceForm = function (ev) {
    ev.preventDefault();
    const name = document.getElementById("glSrcNameInput").value.trim();
    const url = document.getElementById("glSrcUrlInput").value.trim();
    const specRole = document.getElementById("glSrcRoleInput").value || "holy";
    const phase = document.getElementById("glSrcPhaseInput").value || "raid";
    if (!name || !url) return;
    const provider = url.includes("mythicsim.com") ? "mythicsim" : url.includes("zockify.com") ? "zockify" : url.includes("mobalytics.gg") ? "mobalytics" : "generic";
    const bucket = getCharBucket();
    bucket.sources.push({
      id: "src_cust_" + Date.now(),
      name,
      shortName: name.slice(0, 18),
      provider,
      specRole,
      phase,
      url,
      specLabel: "",
      notes: "Custom BiS source"
    });
    document.getElementById("glSrcNameInput").value = "";
    document.getElementById("glSrcUrlInput").value = "";
    persist();
    renderManageSourcesList();
    renderGearListsTab();
    notify(`Added "${name}" to BiS Sources!`);
  };

  window.glDeleteSource = function (id) {
    const bucket = getCharBucket();
    bucket.sources = bucket.sources.filter(s => s.id !== id);
    if (bucket.activeSetId === `srcview:${id}`) bucket.activeSetId = bucket.sets[0] ? bucket.sets[0].id : null;
    persist();
    renderManageSourcesList();
    renderGearListsTab();
  };

  window.glCloneSourceToCustomSet = function () {
    const bucket = getCharBucket();
    const src = getActiveSourceObj();
    if (!src || !src.snapshot || !src.snapshot.slots) return;
    const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    bucket.sets.push({
      id: newId,
      name: `${src.name} (My Copy)`,
      specRole: src.specRole || "holy",
      description: `Cloned from ${src.url} on ${new Date().toLocaleDateString()}`,
      updatedAt: Date.now(),
      slots: JSON.parse(JSON.stringify(src.snapshot.slots))
    });
    bucket.activeSetId = newId;
    persist();
    renderGearListsTab();
    notify(`Cloned "${src.name}" to your editable sets!`);
  };

  // --- Ranked Slot Ladder Editor Modal ---
  function renderLadderEditorRows() {
    const mount = document.getElementById("glLadderEditorMount");
    if (!mount) return;
    if (!glEditingCandidates.length) {
      glEditingCandidates = [{ name: "", id: "", source: "", category: "Raid", delta: "" }];
    }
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
        <button type="button" class="mini-btn" onclick="glMoveLadderRow(${idx}, -1)" ${idx === 0 ? "disabled" : ""} title="Move up">↑</button>
        <button type="button" class="mini-btn danger" onclick="glRemoveLadderRow(${idx})" title="Remove">✕</button>
      </div>
    `).join("");
  }

  window.glUpdateLadderField = function (idx, field, val) {
    if (!glEditingCandidates[idx]) return;
    glEditingCandidates[idx][field] = val;
  };
  window.glAddLadderRow = function () {
    glEditingCandidates.push({ name: "", id: "", source: "", category: "Raid", delta: "" });
    renderLadderEditorRows();
  };
  window.glRemoveLadderRow = function (idx) {
    glEditingCandidates.splice(idx, 1);
    renderLadderEditorRows();
  };
  window.glMoveLadderRow = function (idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= glEditingCandidates.length) return;
    const tmp = glEditingCandidates[idx];
    glEditingCandidates[idx] = glEditingCandidates[target];
    glEditingCandidates[target] = tmp;
    renderLadderEditorRows();
  };

  window.glOpenSlotModal = function (slotId) {
    ensureDomMounted();
    const activeSet = getActiveCustomSet();
    if (!activeSet) return;
    glEditingSlotId = slotId;
    const slotMeta = SLOTS.find(s => s.id === slotId) || { label: slotId };
    const norm = normalizeSlotEntry(activeSet.slots && activeSet.slots[slotId]);
    glEditingCandidates = norm.candidates.map(c => ({ ...c, id: c.id ? String(c.id) : "" }));
    if (!glEditingCandidates.length) {
      glEditingCandidates = [{ name: "", id: "", source: "", category: "Raid", delta: "" }];
    }
    document.getElementById("glSlotModalTitle").textContent = `Edit ${slotMeta.label} Ladder — ${activeSet.name}`;
    document.getElementById("glSlotEnchantInput").value = norm.enchant || "";
    document.getElementById("glSlotNotesInput").value = norm.notes || "";
    document.getElementById("glSlotManualObtained").checked = !!norm.manualObtained;
    renderLadderEditorRows();
    showGlModal("glSlotModal");
  };

  function pickResolvedRecord(res, id) {
    if (!res) return null;
    const map = res.results || res.items || res;
    if (!map || typeof map !== "object") return null;
    return map[`${id}:`] || map[String(id)] || null;
  }

  window.glSaveSlotForm = async function (ev) {
    ev.preventDefault();
    const activeSet = getActiveCustomSet();
    if (!activeSet || !glEditingSlotId) return;
    if (!activeSet.slots) activeSet.slots = {};

    const cleanCands = glEditingCandidates
      .filter(c => String(c.name || "").trim() || String(c.id || "").trim())
      .map((c, idx) => ({
        rank: idx + 1,
        id: extractWowheadId(c.id),
        name: String(c.name || "").trim(),
        source: String(c.source || "").trim(),
        category: c.category || guessCategoryFromSource(c.source, c.name),
        delta: String(c.delta || "").trim(),
        ilvl: c.ilvl || null,
        quality: c.quality != null ? c.quality : null,
        stats: formatStatsText(c.stats),
        notes: ""
      }));

    const entry = {
      candidates: cleanCands,
      enchant: document.getElementById("glSlotEnchantInput").value.trim(),
      notes: document.getElementById("glSlotNotesInput").value.trim(),
      manualObtained: document.getElementById("glSlotManualObtained").checked
    };
    activeSet.slots[glEditingSlotId] = writeBackLegacyMirror(entry);
    activeSet.updatedAt = Date.now();
    hideGlModals();
    persist();
    renderGearListsTab();

    // Auto-resolve any IDs we just added
    const resolveList = cleanCands.filter(c => c.id).map(c => ({ id: c.id }));
    if (resolveList.length > 0 && window.wowHub && typeof window.wowHub.resolveItems === "function") {
      try {
        const res = await window.wowHub.resolveItems(resolveList);
        const curSlot = normalizeSlotEntry(activeSet.slots[glEditingSlotId]);
        curSlot.candidates.forEach(c => {
          if (!c.id) return;
          const info = pickResolvedRecord(res, c.id);
          if (info) {
            if (!c.name && info.name) c.name = info.name;
            if (info.ilvl) c.ilvl = info.ilvl;
            if (info.quality != null) c.quality = info.quality;
            const st = formatStatsText(info.stats);
            if (st) c.stats = st;
          }
        });
        activeSet.slots[glEditingSlotId] = writeBackLegacyMirror(curSlot);
        persist();
        renderGearListsTab();
      } catch (_) {}
    }
    notify("Saved slot ladder!");
  };

  window.glClearEditingSlot = function () {
    const activeSet = getActiveCustomSet();
    if (!activeSet || !glEditingSlotId) return;
    if (activeSet.slots) delete activeSet.slots[glEditingSlotId];
    activeSet.updatedAt = Date.now();
    hideGlModals();
    persist();
    renderGearListsTab();
    notify("Cleared slot ladder.");
  };

  // --- Create / Edit / Duplicate / Delete Set ---
  window.glOpenNewSetModal = function () {
    ensureDomMounted();
    glSetModalMode = "create";
    document.getElementById("glSetModalTitle").textContent = "➕ New Custom BiS Set";
    document.getElementById("glSetSubmitBtn").textContent = "Create Set";
    document.getElementById("glSetTemplateWrap").style.display = "block";
    document.getElementById("glSetNameInput").value = "";
    document.getElementById("glSetRoleInput").value = "holy";
    document.getElementById("glSetTemplateInput").value = "blank";
    document.getElementById("glSetDescInput").value = "";
    showGlModal("glSetModal");
  };

  window.glOpenEditSetModal = function () {
    ensureDomMounted();
    const activeSet = getActiveCustomSet();
    if (!activeSet) return;
    glSetModalMode = "edit";
    document.getElementById("glSetModalTitle").textContent = "✏️ Edit Set Details";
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
      const activeSet = getActiveCustomSet();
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
      bucket.sets.push({ id: newId, name, specRole, description, updatedAt: Date.now(), slots: buildPresetSlots(tpl) });
      bucket.activeSetId = newId;
      notify(`Created "${name}"!`);
    }
    hideGlModals();
    persist();
    renderGearListsTab();
  };

  window.glDuplicateActiveSet = function () {
    const bucket = getCharBucket();
    const { setObj } = getActiveViewSet();
    if (!setObj) return;
    const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    bucket.sets.push({
      id: newId,
      name: `${setObj.name} (Copy)`,
      specRole: setObj.specRole || "holy",
      description: setObj.description || "",
      updatedAt: Date.now(),
      slots: JSON.parse(JSON.stringify(setObj.slots || {}))
    });
    bucket.activeSetId = newId;
    persist();
    renderGearListsTab();
    notify(`Duplicated "${setObj.name}"!`);
  };

  window.glDeleteActiveSet = function () {
    const bucket = getCharBucket();
    const activeSet = getActiveCustomSet();
    if (!activeSet) return;
    bucket.sets = bucket.sets.filter(s => s.id !== activeSet.id);
    bucket.activeSetId = bucket.sets[0] ? bucket.sets[0].id : null;
    persist();
    renderGearListsTab();
    notify(`Deleted "${activeSet.name}".`);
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
      box.textContent = raw.trim() ? "Could not recognize any slot rows yet. Start each row with a slot name (Head, Neck, Chest, Ring 1, Main Hand...)." : "Paste spreadsheet rows or JSON below...";
      return;
    }
    const keys = Object.keys(parsed.slots);
    const nameInput = document.getElementById("glImportNewNameInput");
    if (parsed.name && nameInput && !nameInput.value.trim()) nameInput.value = parsed.name;
    const previewList = keys.slice(0, 6).map(k => `${k}: ${(normalizeSlotEntry(parsed.slots[k]).candidates[0] || {}).name || ""}`).join(" · ");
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
      if (!res || res.ok === false) {
        notify((res && res.error) || "No Gemini reply found in the drawer — paste it manually.");
        return;
      }
      const allBlocks = [...(res.routeCodeBlocks || []), ...(res.codeBlocks || [])];
      const gearBlock = allBlocks.find(b => b && b.includes('"slots"') && b.includes("{") && b.includes("}"));
      const text = gearBlock || res.rawText || "";
      if (!text) { notify("No Gemini reply found in the drawer."); return; }
      document.getElementById("glImportRawInput").value = text;
      glPreviewImportText();
      notify(gearBlock ? "✅ Captured wowhub-gearlist JSON from Gemini!" : "Captured latest Gemini response!");
    } catch (_) {
      notify("Could not read Gemini drawer.");
    }
  };

  window.glConfirmImport = function () {
    glPreviewImportText();
    if (!glLastParsedImport || !Object.keys(glLastParsedImport.slots).length) {
      notify("Nothing valid to import yet.");
      return;
    }
    const bucket = getCharBucket();
    const mode = document.getElementById("glImportModeSelect").value;
    if (mode === "new" || !getActiveCustomSet()) {
      const customName = document.getElementById("glImportNewNameInput").value.trim() || glLastParsedImport.name || `Imported Set (${new Date().toLocaleDateString()})`;
      const newId = "gl_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
      bucket.sets.push({
        id: newId,
        name: customName,
        specRole: glLastParsedImport.specRole || "holy",
        description: glLastParsedImport.description || "Imported BiS list.",
        updatedAt: Date.now(),
        slots: glLastParsedImport.slots
      });
      bucket.activeSetId = newId;
      notify(`Imported "${customName}" (${Object.keys(glLastParsedImport.slots).length} slots)!`);
    } else {
      const activeSet = getActiveCustomSet();
      if (!activeSet.slots) activeSet.slots = {};
      Object.entries(glLastParsedImport.slots).forEach(([sk, val]) => {
        if (mode === "fill_empty" && normalizeSlotEntry(activeSet.slots[sk]).candidates.length > 0) return;
        activeSet.slots[sk] = writeBackLegacyMirror(val);
      });
      activeSet.updatedAt = Date.now();
      notify(`Updated "${activeSet.name}"!`);
    }
    hideGlModals();
    persist();
    renderGearListsTab();
  };

  // --- Resolve Live Forever IDs & Stats Across Entire Ranked Ladder ---
  window.glResolveActiveSetIds = async function (forceRefresh = false, silent = false) {
    const { setObj: activeSet } = getActiveViewSet();
    if (!activeSet || !activeSet.slots) return;
    const btn = document.getElementById("btnGlResolveIds");
    if (btn && !silent) { btn.disabled = true; btn.textContent = "⏳ Resolving..."; }

    try {
      const slotsToEnrich = [];
      const idsToResolve = [];
      SLOTS.forEach(s => {
        const entry = normalizeSlotEntry(activeSet.slots[s.id]);
        entry.candidates.slice(0, 3).forEach((cand, idx) => {
          if (!cand || !cand.name || /^\(2h staff/i.test(cand.name)) return;
          if (cand.id) idsToResolve.push({ slotId: s.id, candIdx: idx, id: Number(cand.id) });
          else slotsToEnrich.push({ slotId: s.id, candIdx: idx, item: cand.name, slot: s.label });
        });
      });

      if (slotsToEnrich.length > 0 && window.wowHub && typeof window.wowHub.enrichRouteItems === "function") {
        const res = await window.wowHub.enrichRouteItems(slotsToEnrich.map(x => ({ item: x.item, slot: x.slot })));
        const list = (res && (res.items || res)) || [];
        if (Array.isArray(list)) {
          list.forEach((enr, i) => {
            const tgt = slotsToEnrich[i];
            if (!tgt || !enr) return;
            const foundId = Number(enr.itemId || enr.id || 0);
            if (foundId > 0) {
              const entry = normalizeSlotEntry(activeSet.slots[tgt.slotId]);
              if (entry.candidates[tgt.candIdx]) {
                entry.candidates[tgt.candIdx].id = foundId;
                activeSet.slots[tgt.slotId] = writeBackLegacyMirror(entry);
                idsToResolve.push({ slotId: tgt.slotId, candIdx: tgt.candIdx, id: foundId });
              }
            }
          });
        }
      }

      let updatedCount = 0;
      if (idsToResolve.length > 0 && window.wowHub && typeof window.wowHub.resolveItems === "function") {
        const resolved = await window.wowHub.resolveItems(idsToResolve.map(x => ({ id: x.id })), !!forceRefresh);
        idsToResolve.forEach(({ slotId, candIdx, id }) => {
          const info = pickResolvedRecord(resolved, id);
          if (!info) return;
          const entry = normalizeSlotEntry(activeSet.slots[slotId]);
          if (entry.candidates[candIdx]) {
            if (info.ilvl) entry.candidates[candIdx].ilvl = info.ilvl;
            if (info.quality != null) entry.candidates[candIdx].quality = info.quality;
            const st = formatStatsText(info.stats);
            if (st) entry.candidates[candIdx].stats = st;
            activeSet.slots[slotId] = writeBackLegacyMirror(entry);
            updatedCount++;
          }
        });
      }

      activeSet.updatedAt = Date.now();
      persist();
      renderGearListsTab();
      if (!silent) notify(`📘 Resolved live WoW: Forever IDs & stats (${updatedCount} items)!`);
    } catch (_) {
      if (!silent) notify("Could not resolve all items — check connection.");
    } finally {
      if (btn && !silent) { btn.disabled = false; btn.textContent = "📘 Resolve IDs"; }
    }
  };

  window.glRefreshTooltipsFromCache = async function (forceRefresh = false) {
    await window.glResolveActiveSetIds(!!forceRefresh, true);
  };

  // --- Push Missing #1 Targets to Pre-BiS & Route ---
  function pushEntryIntoUpgradeRoute(slotMeta, entry, specRole) {
    if (typeof state !== "object" || !state) return false;
    if (!state.upgradeRoutes) state.upgradeRoutes = {};
    const routeKey = specRole === "shadow" ? "shadow" : "holy";
    if (!state.upgradeRoutes[routeKey]) {
      state.upgradeRoutes[routeKey] = { updatedAt: Date.now(), steps: [], rawNotes: "", history: [] };
    }
    const items = state.upgradeRoutes[routeKey].steps || [];
    state.upgradeRoutes[routeKey].steps = items;
    const primary = normalizeSlotEntry(entry).candidates[0];
    if (!primary || !primary.name) return false;
    const normTarget = normName(primary.name);
    if (items.some(it => (primary.id && it.itemId && Number(it.itemId) === Number(primary.id)) || (normTarget && normName(it.item) === normTarget))) {
      return false;
    }
    items.push({
      id: "glpush_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
      item: primary.name,
      itemId: primary.id || null,
      slot: slotMeta.label,
      source: primary.source || "BiS Target",
      category: primary.category === "PvP / Other" ? "Dungeon" : (primary.category || "Raid"),
      gain: primary.delta || "BiS Target",
      priority: items.length + 1,
      notes: normalizeSlotEntry(entry).notes || "",
      done: false
    });
    return true;
  }

  window.glPushSlotToRoute = function (slotId) {
    const { setObj: activeSet } = getActiveViewSet();
    if (!activeSet || !activeSet.slots || !activeSet.slots[slotId]) return;
    const slotMeta = SLOTS.find(s => s.id === slotId) || { label: slotId };
    if (pushEntryIntoUpgradeRoute(slotMeta, activeSet.slots[slotId], activeSet.specRole)) {
      persist();
      if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
      notify(`🗺️ Added ${slotMeta.label} #1 BiS to Pre-BiS & Route!`);
    } else {
      notify("Already on your Pre-BiS & Route list.");
    }
  };

  window.glPushAllMissingToRoute = function () {
    const { setObj: activeSet } = getActiveViewSet();
    if (!activeSet || !activeSet.slots) return;
    const owned = buildOwnedIndex();
    let count = 0;
    SLOTS.forEach(s => {
      const st = evaluateSlotStatus(s.id, activeSet.slots[s.id], owned);
      if (!st.obtained && st.entry.candidates.length && !/^\(2h staff/i.test(st.entry.candidates[0].name)) {
        if (pushEntryIntoUpgradeRoute(s, activeSet.slots[s.id], activeSet.specRole)) count++;
      }
    });
    if (count > 0) {
      persist();
      if (typeof renderUpgradeRoute === "function") renderUpgradeRoute();
      notify(`🗺️ Pushed ${count} missing #1 BiS target(s) to Pre-BiS & Route!`);
    } else {
      notify("All missing #1 BiS targets are already in your route!");
    }
  };

  window.glExportActiveSet = function (fmt) {
    const { setObj: activeSet } = getActiveViewSet();
    if (!activeSet) return;
    const owned = buildOwnedIndex();
    let out = "";
    if (fmt === "json") {
      out = "```wowhub-gearlist\n" + JSON.stringify({ name: activeSet.name, specRole: activeSet.specRole || "holy", description: activeSet.description || "", slots: activeSet.slots || {} }, null, 2) + "\n```";
    } else {
      const prog = computeSetProgress(activeSet, owned);
      const lines = [`**${activeSet.name}** (${prog.obtained}/${prog.total || 17} #1 BiS obtained)`];
      SLOTS.forEach(s => {
        const st = evaluateSlotStatus(s.id, activeSet.slots && activeSet.slots[s.id], owned);
        const top = st.entry.candidates[0];
        if (!top) return;
        const mark = st.obtained ? "✅" : "⬜";
        const ench = st.entry.enchant ? ` [${st.entry.enchant}]` : "";
        lines.push(`${mark} **${s.label}:** ${top.name}${top.source ? ` — *${top.source}*` : ""}${ench}`);
      });
      out = lines.join("\n");
    }
    if (window.wowHub && typeof window.wowHub.copyText === "function") {
      window.wowHub.copyText(out);
      notify(fmt === "json" ? "Copied wowhub-gearlist JSON!" : "Copied Discord BiS checklist!");
    }
  };

  window.glAskGeminiAuditSet = function () {
    const { setObj: activeSet } = getActiveViewSet();
    if (!activeSet) return;
    const owned = buildOwnedIndex();
    const ch = (typeof state === "object" && state && state.character) || {};
    const lines = [
      `@wow-forever-hub Review my BiS list "${activeSet.name}" (${activeSet.specRole || "holy"}) for ${ch.name || "my character"} (${ch.raceClass || "Level 60"}, ${ch.profs || ""}, ${ch.reals || 0} Undermine Reals, ${ch.gold || 0}g).`,
      `Use verified WoW: Forever Phase 1 rules (Hyjal Summit, Barrow Deeps, Onyxia's Lair, Pix Xizzix 250 Real cap).`,
      ``,
      `Slot-by-Slot Comparison (#1 Target vs Equipped):`
    ];
    SLOTS.forEach(s => {
      const st = evaluateSlotStatus(s.id, activeSet.slots && activeSet.slots[s.id], owned);
      const top = st.entry.candidates[0];
      const cur = st.equippedItem && st.equippedItem.name ? st.equippedItem.name : "Empty";
      lines.push(!top
        ? `- ${s.label}: [Unassigned] (Currently: ${cur})`
        : `- ${s.label}: [${st.label}] #1: ${top.name}${top.source ? ` (${top.source})` : ""} — Currently: ${cur}`);
    });
    lines.push(``, `1) Flag weak or outdated #1 picks. 2) Highlight top 3 missing upgrades to chase first. 3) Include a \`\`\`wowhub-gearlist JSON block if recommending swaps.`);
    const prompt = lines.join("\n");
    if (window.wowHub && typeof window.wowHub.sendPromptToGemini === "function") {
      if (typeof toggleGemini === "function") toggleGemini(true);
      window.wowHub.sendPromptToGemini(prompt, (state && state.pinnedGeminiUrl) || "");
      notify("✨ Sent BiS audit to Gemini drawer!");
    }
  };

  // Helper exposed for Gear Planner unified sidebar badge
  window.glGetProgressSummary = function () {
    const { setObj } = getActiveViewSet();
    if (!setObj) return { obtained: 0, total: 0 };
    const p = computeSetProgress(setObj, buildOwnedIndex());
    return { obtained: p.obtained, total: p.total };
  };

  // Expose light hook so Gear Planner can update BiS update dots when Update Center finishes
  window.glApplyTrackedBisCheckResults = function (results) {
    if (!Array.isArray(results) || !results.length) return;
    const bucket = getCharBucket();
    let dirty = false;
    results.forEach(r => {
      const src = (bucket.sources || []).find(s => s.id === r.id);
      if (!src) return;
      if (r.hasUpdate && !src.hasUpstreamUpdate) { src.hasUpstreamUpdate = true; dirty = true; }
      if (r.latestStamp && src.remoteCheckStamp !== r.latestStamp) { src.remoteCheckStamp = r.latestStamp; dirty = true; }
    });
    if (dirty) {
      persist();
      renderGearListsTab();
    }
  };

  function installLegacyStandaloneHooks() {
    if (document.getElementById("gp-pane-bis")) return; // Gear Planner owns navigation!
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
          if (window.wowHub && window.wowHub.setWebVisible) window.wowHub.setWebVisible(false);
          if (typeof state === "object" && state) { state.activeMode = "gearlists"; persist(); }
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
  }

  function installCharacterHooks() {
    if (typeof window.switchCharacter === "function" && !window.switchCharacter._gearListsHooked) {
      const origSwitchChar = window.switchCharacter;
      const wrappedChar = function () {
        const out = origSwitchChar.apply(this, arguments);
        setTimeout(() => renderGearListsTab(), 40);
        return out;
      };
      wrappedChar._gearListsHooked = true;
      window.switchCharacter = wrappedChar;
    }
    if (typeof window.renderCharacter === "function" && !window.renderCharacter._gearListsHooked) {
      const origRenderChar = window.renderCharacter;
      const wrappedRC = function () {
        const out = origRenderChar.apply(this, arguments);
        renderGearListsTab();
        return out;
      };
      wrappedRC._gearListsHooked = true;
      window.renderCharacter = wrappedRC;
    }
  }

  function boot() {
    installLegacyStandaloneHooks();
    installCharacterHooks();
    renderGearListsTab();
    setTimeout(() => {
      installLegacyStandaloneHooks();
      installCharacterHooks();
      renderGearListsTab();
    }, 550);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
