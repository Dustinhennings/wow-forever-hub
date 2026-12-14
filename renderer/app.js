const RENDERER_VERSION = "1.10.6";

const PAWN_STRINGS = {
  holy: `( Pawn: v1: "Forever-Priest-Holy-P1": Class=Priest, Spec=Holy, Healing=1.00, Spirit=0.95, Mp5=0.80, Intellect=0.45, HasteRating=0.55, CritRating=0.35, Stamina=0.25 )`,
  shadow: `( Pawn: v1: "Forever-Priest-Shadow-P1": Class=Priest, Spec=Shadow, HitRating=1.18, SpellDamage=1.00, ShadowSpellDamage=1.00, CritRating=0.91, HasteRating=0.63, Intellect=0.25, Mp5=0.10, Spirit=0.05, Stamina=0.05 )`
};

const GEAR_SLOTS = [
  { id: "head", label: "Head", col: "left", wowSlot: 1, enchantable: true },
  { id: "neck", label: "Neck", col: "left", wowSlot: 2, enchantable: true },
  { id: "shoulder", label: "Shoulders", col: "left", wowSlot: 3, enchantable: false },
  { id: "back", label: "Back", col: "left", wowSlot: 15, enchantable: true },
  { id: "chest", label: "Chest", col: "left", wowSlot: 5, enchantable: true },
  { id: "wrist", label: "Wrist", col: "left", wowSlot: 9, enchantable: true },
  { id: "hands", label: "Hands", col: "right", wowSlot: 10, enchantable: true },
  { id: "waist", label: "Waist", col: "right", wowSlot: 6, enchantable: false },
  { id: "legs", label: "Legs", col: "right", wowSlot: 7, enchantable: true },
  { id: "feet", label: "Feet", col: "right", wowSlot: 8, enchantable: true },
  { id: "ring1", label: "Ring 1", col: "right", wowSlot: 11, enchantable: false },
  { id: "ring2", label: "Ring 2", col: "right", wowSlot: 12, enchantable: false },
  { id: "trinket1", label: "Trinket 1", col: "right", wowSlot: 13, enchantable: false },
  { id: "trinket2", label: "Trinket 2", col: "right", wowSlot: 14, enchantable: false },
  { id: "mainhand", label: "Main Hand", col: "weapon", wowSlot: 16, enchantable: true },
  { id: "offhand", label: "Off-Hand", col: "weapon", wowSlot: 17, enchantable: true },
  { id: "ranged", label: "Wand / Ranged", col: "weapon", wowSlot: 18, enchantable: false }
];

const WOWSIMS_ORDER = [
  "head", "neck", "shoulder", "back", "chest", "wrist",
  "hands", "waist", "legs", "feet",
  "ring1", "ring2", "trinket1", "trinket2",
  "mainhand", "offhand", "ranged"
];

const DEFAULT_SITES = [
  { id: "site_wh", icon: "📘", label: "Wowhead Forever", url: "https://www.wowhead.com/forever" },
  { id: "site_fc", icon: "🔄", label: "ForeverChanges", url: "https://foreverchanges.pro/" },
  { id: "site_mt", icon: "⚔️", label: "Method Raid Guides", url: "https://www.method.gg/wow-forever/raids" },
  { id: "site_zh", icon: "✨", label: "Zockify Holy BiS", url: "https://www.zockify.com/forever/priest/holy/" },
  { id: "site_zg", icon: "⚙️", label: "Zockify Gear Planner", url: "https://www.zockify.com/forever/gear/" },
  { id: "site_ms", icon: "📊", label: "MythicSim (/msim)", url: "https://mythicsim.com/wow-forever/sim" },
  { id: "site_ts", icon: "💰", label: "Timesaver.gg Hub", url: "https://timesaver.gg/guides/wow-forever/raids" },
  { id: "site_ba", icon: "🛡️", label: "Blizzard Armory", url: "https://worldofwarcraft.blizzard.com/en-us/forever/us/armory" },
  { id: "site_fa", icon: "🧭", label: "Forever Armoury", url: "https://foreverarmoury.com/" },
  { id: "site_rd", icon: "💬", label: "r/wowforever", url: "https://www.reddit.com/r/wowforever/" },
  { id: "site_yt", icon: "▶️", label: "YouTube", url: "https://www.youtube.com/" }
];

const PIX_XIZZIX_CASTER_ITEMS = [
  { id: 272439, name: "Serenity Field", role: "Holy BiS" },
  { id: 272438, name: "Weakness Analyzer", role: "Shadow/Dual" },
  { id: 272407, name: "Blessed Band of Light", role: "Holy BiS" },
  { id: 272406, name: "Channeler's Ring", role: "Shadow" },
  { id: 272413, name: "Drape of Recovery", role: "Holy" },
  { id: 272411, name: "Arcanoweave Cloak", role: "Shadow" },
  { id: 272394, name: "Penitent's Cinch", role: "Holy BiS" },
  { id: 272393, name: "Magician's Cord", role: "Shadow" }
];

function collectOwnedCharacterItems() {
  const c = (state && state.character) || {};
  const loadouts = c.loadouts || {};
  const ownedIds = new Set();
  const ownedLowerNames = new Set();
  const orderedNames = [];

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
      const pix = PIX_XIZZIX_CASTER_ITEMS.find(p => p.id === Number(it.id));
      if (pix && !ownedLowerNames.has(pix.name.toLowerCase())) {
        ownedLowerNames.add(pix.name.toLowerCase());
        orderedNames.push(pix.name);
      }
    }
  }

  const activeKey = c.activeLoadout || "holy";
  const order = [activeKey, ...["holy", "shadow", "fr"].filter(k => k !== activeKey)];
  order.forEach(lk => {
    const map = loadouts[lk] || {};
    GEAR_SLOTS.forEach(s => addItem(map[s.id]));
  });
  (c.bagItems || []).forEach(addItem);

  return { ownedIds, ownedLowerNames, orderedNames };
}

function buildForeverRulesAnchor() {
  const { ownedIds, ownedLowerNames, orderedNames } = collectOwnedCharacterItems();

  function pixLabel(itemId, fallbackName, role) {
    const isOwned = ownedIds.has(itemId) || ownedLowerNames.has(fallbackName.toLowerCase());
    return `${fallbackName} (${role}${isOwned ? " — ALREADY OWNED" : ""})`;
  }

  const lines = [
    `=== WOW: FOREVER PHASE 1 GROUND-TRUTH RULES (DO NOT HALLUCINATE CLASSIC/SoD ITEMS) ===`,
    `- Current Phase (Dec 2026): Phase 1 raids ONLY — Barrow Deeps (10p, 8 bosses; 3 behind Watchers rep), Hyjal Summit (20p, 13 bosses), and Onyxia's Lair (40p). Molten Core, ZG, AQ, and AV Exalted (e.g., Lei of the Lifegiver) are NOT available unless explicitly verified in Forever Phase 1.`,
    `- Pix Xizzix (Booty Bay, 250 Real Cap) DOES NOT sell SoD Tier 1 or T0.5 tokens. Exact caster/healer items:`,
    `  • Trinkets (125 Reals, ilvl 65, Unique-Equipped 1): ${pixLabel(272439, "Serenity Field", "Holy BiS")} | ${pixLabel(272438, "Weakness Analyzer", "Shadow/Dual")}`,
    `  • Rings (75 Reals, ilvl 65): ${pixLabel(272407, "Blessed Band of Light", "Holy BiS")} | ${pixLabel(272406, "Channeler's Ring", "Shadow")}`,
    `  • Cloaks (75 Reals, ilvl 65): ${pixLabel(272413, "Drape of Recovery", "Holy")} | ${pixLabel(272411, "Arcanoweave Cloak", "Shadow")}`,
    `  • Belts (100 Reals, ilvl 60): ${pixLabel(272394, "Penitent's Cinch", "Holy BiS")} | ${pixLabel(272393, "Magician's Cord", "Shadow")}`,
    `  • Post-Gear Real Sink (Dec 11 Hotfix): Damaged Undermine Supply Crates now drop Dark Runes, Death Lotus, and boosted raiding herbs.`,
    `- Unified Ratings: 10 Hit = 1%, 14 Crit = 1%, 10 Haste = 1%. +Healing converts ~35% to Spell Damage. Shadow Hit cap = 70 Hit Rating on gear (+5/5 Shadow Focus).`,
    `- Verified WoW: Forever Phase 1 Caster/Healer Enchants: Neck (Healing Power +11 Heal/+4 SP | Spell Power +6 SP), Weapon (Insight | Recovery | Revelation | Healing Power +55 | Spell Power +30), Off-Hand (Wisdom), Chest (Greater Stats +4 All | Major Intellect +10 Int | Major Mana +100), Bracer (Healing Power +24 | Mana Regen +4 MP5), Gloves (Healing Power +35 Heal/+12 SP | Minor Haste +1% | Shadow Power +20), Boots (Minor Speed), Back (Greater Resistance +5 All | Subtlety | Greater Fire Resistance +15 FR), Head/Legs (Lesser Arcanum of Voracity / Rumination).`,
    `- World buffs & Darkmoon Faire buffs drop on raid entry. Drakefire Amulet only needs to be in bags for Onyxia.`
  ];

  if (orderedNames.length) {
    lines.push(`- ALREADY OWNED / EQUIPPED (DO NOT RECOMMEND): ${orderedNames.join(", ")}.`);
  }
  lines.push(`- DUPLICATE GUARDRAIL: Never recommend any Pix Xizzix item or drop listed in ALREADY OWNED. If a vendor item does not appear as a positive upgrade in the Droptimizer, assume I already own it or it is not an upgrade.`);
  lines.push(`=======================================================================================`);
  return lines.join("\n");
}

function buildCurrentEnchantsAuditBlock(specHint) {
  const sp = specHint === "shadow" ? "shadow" : "holy";
  const c = (state && state.character) || {};
  const loadouts = c.loadouts || {};
  const map = (loadouts[sp] && Object.keys(loadouts[sp]).length) ? loadouts[sp] : (loadouts.holy || {});

  const lines = [];
  let missingCount = 0;
  let filledSlots = 0;

  GEAR_SLOTS.filter(s => s.enchantable).forEach(s => {
    const it = map[s.id];
    if (!it || (!it.name && !it.id)) {
      lines.push(`- ${s.label}: (empty slot)`);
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
}

function buildRouteJsonInstruction(specHint, includeEnchants = true) {
  const sp = specHint === "shadow" ? "shadow" : "holy";
  const enchHint = includeEnchants
    ? ` Include every recommended missing or upgraded enchant from the Current Equipped Enchants Audit as its own step with "category": "Enchant", "slot" set to the gear slot (e.g. "Chest", "Feet", "Off-Hand", "Gloves"), "item" set to the exact enchant name, "source": "Enchanter / AH", and "notes" stating whether to apply now or hold for a specific drop.`
    : "";
  return [
    ``,
    `--- APP TRACKER EXPORT (INCLUDE AT THE VERY END OF YOUR REPLY) ---`,
    `After your normal readable farming route and enchant audit, append ONE valid JSON code block labeled \`wowhub-route\` so my WoW Forever Hub app can save and track both gear targets and enchants in its Upgrade Route tab:`,
    "```wowhub-route",
    `{`,
    `  "spec": "${sp}",`,
    `  "equippedScore": "e.g. 912 HPS",`,
    `  "summary": "1-2 sentence preferred farming order + top enchant priority",`,
    `  "steps": [`,
    `    {`,
    `      "priority": 1,`,
    `      "item": "Exact Item Name",`,
    `      "slot": "Trinket",`,
    `      "source": "Dire Maul West - Magister Kalendris",`,
    `      "category": "Dungeon",`,
    `      "gain": "+40.3 HPS (+4.42%)",`,
    `      "notes": "Short route or reset tip",`,
    `      "classicData": false`,
    `    },`,
    `    {`,
    `      "priority": 10,`,
    `      "item": "Enchant Boots - Minor Speed",`,
    `      "slot": "Feet",`,
    `      "source": "Enchanter / AH",`,
    `      "category": "Enchant",`,
    `      "gain": "+8% Run Speed (Raid Survival)",`,
    `      "notes": "Apply now — cheap mandatory raid movement enchant",`,
    `      "classicData": false`,
    `    }`,
    `  ]`,
    `}`,
    "```",
    `Valid category values: "Dungeon", "Quest", "Pix Xizzix", "Raid", "Crafted / AH", "Enchant", "Reputation".${enchHint} Exclude gear items already in ALREADY OWNED and exclude enchants already applied on the current slot. Output valid JSON with no comments or trailing commas.`
  ].join("\n");
}

const IN_DEMAND_ROTATIONS = {
  elven: {
    short: "In Demand: Dire Maul",
    title: "In Demand - Ancient Elven Curiosities",
    items: [
      "Dire Maul East — Alzzin the Wildshaper → Felvine Seed",
      "Dire Maul West — Prince Tortheldrin → Ancient Memento",
      "Dire Maul North — King Gordok → Earthstone Diamond Pinky Ring"
    ]
  },
  blackrock: {
    short: "In Demand: Blackrock",
    title: "In Demand - Blackrock Legal Records",
    items: [
      "UBRS (10p) — General Drakkisath → Nefarion's Remit",
      "LBRS (5p) — Overlord Wyrmthalak → Overseer's License",
      "BRD (5p) — Emperor Dagran Thaurissan → Bronzebeard Wedding Contract"
    ]
  },
  plague: {
    short: "In Demand: Plaguelands",
    title: "In Demand - Plague Records",
    items: [
      "Scholomance — Darkmaster Gandling → Headmaster's Records",
      "Stratholme Undead — Baron Rivendare → Grain Shipment Records",
      "Stratholme Live — Grand Crusader Dathrohan → Dathrohan's Correspondence"
    ]
  },
  titan: {
    short: "In Demand: Titan Relics",
    title: "In Demand - Titan Relics",
    items: [
      "Temple of Atal'Hakkar — Shade of Eranikus → Ysera's Tear",
      "Blackmaw Hold (Azshara) — Varrox Bleakhoof → Mark of Xavius",
      "Shaper's Terrace (Un'Goro) — Nanaya → Freya's Sigil"
    ]
  }
};

/* ============================================================================
   PHASE 1 RAID PREP DATA (Post-Dec 10 Hotfixes + Verified Kill Logs)
   ============================================================================ */
const RAIDS = {
  barrow: {
    name: "Barrow Deeps",
    subtitle: "10-Player · 8 Bosses (5 Open + 3 Watchers Rep) · Dec 10 Nerfs (-25% All Melee) · World Buffs Dropped",
    desc: "3 Entrances: Mount Hyjal (/way 70.0 62.0), Winterspring Ruins of Kel'Theril (/way 50 47, Watchers QM Nelanna Keeneye), and portal behind Varrox Bleakhoof in Blackmaw Hold. Standard comp is 2 tanks / 2-3 healers / 5-6 DPS (swapping 1 tank to DPS helps on Well of Sorrow & Elder Tangleclaw). Dec 10 Hotfix: All enemies deal 25% less melee damage; trash nerfed (Deepscar Brute War Stomp -30%, Cleave -40% & chains to 3, Execute -30%; Webspinner Poison Spray -12%; Wendigo Frost Breath -10%).",
    wayCmd: "/way Mount Hyjal 70.0 62.0 Barrow Deeps Entrance",
    wayLabel: "Copy Hyjal Entrance /way",
    links: [
      { label: "Timesaver Guide", url: "https://timesaver.gg/guides/wow-forever/barrow-deeps" },
      { label: "Method Raids", url: "https://www.method.gg/wow-forever/raids" },
      { label: "Mobalytics Loot", url: "https://mobalytics.gg/wow-forever/raids/barrow-deeps-overview-bosses-and-loot" },
      { label: "YouTube Clears", url: "https://www.youtube.com/results?search_query=wow+forever+barrow+deeps+raid+guide" }
    ],
    bosses: [
      {
        id: "bd_chillhowl",
        name: "1. Chillhowl",
        wing: "Open Wing",
        status: "open",
        tag: "Dec 10: -20% HP · -10% Blizzard",
        consumes: "Frost Prot Pot (optional) · Natural Flask",
        raidTips: [
          "Dec 10 Hotfix: Boss HP -20%, Blizzard -10%, Stalagmite Upheaval double-hit bug fixed, melee dmg -25%.",
          "Tank on the edge of the room and drag him off every Snowdrift ice puddle so patches don't eat the floor.",
          "Tanks swap on Bitter Cold stacks (+2% Rime Slam dmg/stack, never drops) and rotate defensives for Rime Slam.",
          "Everyone stays spread 5+ yards at all times for Snowlder Toss (he turns toward target first) and Stalagmite Upheaval.",
          "Frigid Squall + Blizzard pulls everyone in for 10s while ticking AoE, then casts Furious Smash (20-yd lethal blast) — run 20+ yds out immediately before cast ends."
        ],
        holy: "Spot-heal the active tank immediately after Rime Slam spikes, keep raid topped for Stalagmite Upheaval, and heal through the 10s Frigid Squall + Blizzard pull-in while preparing to sprint >20 yds out.",
        danger: "Getting caught inside the 20-yd Furious Smash blast or standing in Snowdrift patches.",
        guideUrl: "https://www.method.gg/wow-forever/raids/the-barrow-deeps/chillhowl",
        guideLabel: "Method Guide"
      },
      {
        id: "bd_tangleclaw",
        name: "2. Elder Tangleclaw",
        wing: "Open Wing",
        status: "open",
        tag: "Dec 10: -20% Boss/Totem/Bubble HP",
        consumes: "Major Mana · Dark Runes",
        raidTips: [
          "Dec 10 Hotfix: Boss, all 4 totems, and Crushing Waters bubble HP -20%; melee dmg -25%. 1-2 tanks; spread ~5 yds to prevent Chain Lightning bounces.",
          "Totems are SINGLE-TARGET ONLY (AoE/cleave does NOT hit them). Assign one caller to name the element + skull.",
          "Strict kill priority: Crushing Waters (if on healer/melee) > Fire Totem (stacking Flame Nova raid dmg) > Wind Totem (stacking boss attack speed — tank CDs) > Water Totem > Earth Totem (OT picks up Rumblers; they die when totem dies).",
          "At 30% HP he casts Totemic Resurgence, spawning ALL 4 totems at once — save DPS & healing cooldowns for 30%!"
        ],
        holy: "Keep the raid topped during Fire Totem pulses and focus-heal the tank during high Wind Totem attack-speed stacks. Pop CDs if a healer gets bubbled in Crushing Waters or at 30% Totemic Resurgence.",
        danger: "Using AoE on totems (immune), splitting DPS instead of strict priority order, or wiping at the 30% 4-totem Resurgence.",
        guideUrl: "https://www.method.gg/wow-forever/raids/the-barrow-deeps/elder-tangleclaw",
        guideLabel: "Method Guide"
      },
      {
        id: "bd_khalith",
        name: "3. Khalith the Dreadspinner",
        wing: "Open Wing",
        status: "open",
        tag: "Dec 10: -10% HP · -10% Blight Hit",
        consumes: "Greater Nature Prot Pot · Poison Cleanses",
        trash: "Clear nearby Fungal Abominations (Curative Spores heals mobs 10% every 0.5s) before pulling.",
        raidTips: [
          "Dec 10 Hotfix: Khalith & Broodweaver Arrax HP -10%, Ruinous Blight initial hit -10% (DoT unchanged), melee dmg -25%.",
          "Kill both spiders at the same time (or kill Arrax first) — killing one enrages the other.",
          "One tank holds Broodweaver Arrax (watch Dreadful Pierce ~9.3k hit). Khalith cannot be tanked and fixates a random player for 20s (1s recast) — keep a permanent slow on her (Hamstring, Crippling Poison, Frostbolt) and kite in circles near Arrax without stepping in webs.",
          "If Khalith catches someone (Coiled Gallows), hard-swap immediately to break the cocoon.",
          "Ruinous Blight is a heavy raid-wide Poison DoT — top the raid before it hits and have Paladins/Druids/Shamans dispel it ASAP."
        ],
        holy: "Ruinous Blight is the majority of raid damage — top everyone before each cast and coordinate Poison cleanses (Paladin/Druid/Shaman). Call out immediately if Khalith fixates you so the other healer covers Arrax's tank.",
        danger: "Killing one spider too early (enrages the other), letting fixated players get cocooned in webs, or falling behind on Ruinous Blight poison cleanses.",
        guideUrl: "https://talentsforever.com/raids/barrow-deeps/khalith-the-dreadspinner",
        guideLabel: "Talents Forever"
      },
      {
        id: "bd_well",
        name: "4. Well of Sorrow",
        wing: "Open Wing",
        status: "open",
        tag: "Dec 10: -20% HP & Power Overwhelming",
        consumes: "Frost Prot Pot · Max DPS Consumes",
        raidTips: [
          "Dec 10 Hotfix: Boss & Corrupted Tears HP -20%, Power Overwhelming damage -20% per stack, melee dmg -25%.",
          "Strict 4-minute hard enrage DPS race — strongly recommended to run 1 tank, 2 healers, 7 DPS. Keep at least 1 player (tank) in melee range at ALL times or Violent Swell wipes the raid.",
          "Power Overwhelming grants massive damage/free resources while pulsing ticking damage to everyone within 8 yards — stay strictly 8+ yards spread!",
          "Push Power Overwhelming stacks as high as healers can handle, then step into a green puddle to reset stacks to 0.",
          "Corrupted Tears: tank picks up the 3 adds quickly (watch overlap with Hydraulic Press on tank). Kill them spaced apart so green reset puddles don't overlap. Top raid before Merciless Flood (Frost)."
        ],
        holy: "Free-mana throughput race! Spam max-rank Prayer of Healing / Flash Heal / Renew without holding back, stay 8+ yds from allies so you don't splash Power Overwhelming, step in a green puddle to reset stacks when needed, and top the raid before Merciless Flood.",
        danger: "Leaving nobody in melee range (instant Violent Swell wipe), clumping within 8 yards, or missing the 4:00 hard enrage.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/barrow-deeps",
        guideLabel: "Timesaver Guide"
      },
      {
        id: "bd_amethrax",
        name: "5. Amethrax",
        wing: "Open Wing",
        status: "open",
        tag: "Dec 10: -10% Geode Pulse · Tank Swap",
        consumes: "Arcane Prot Pot (optional) · Major Mana · Dark Runes",
        trash: "Clear nearby Frost Giants before pulling.",
        raidTips: [
          "Dec 10 Hotfix: Geode Pulse damage -10%, melee dmg -25%.",
          "Cycle: 2x Geode Pulse (raid-wide Arcane hit + 5s DoT) → Amethyst Attunement → 3x Crystal Breaker → Amethyst Expulsion.",
          "Tanks (Main Wipe Point): Tank against the wall facing away from the raid. Crystal Breaker is a massive frontal cone knockback + threat reset applying Jagged Wounds (+50% Breaker dmg for 20s). Swap after EVERY Breaker; the tank taking the 1st and 3rd hit MUST pop a defensive on the 3rd.",
          "Soft Enrage: Move clockwise around the room away from the large Unstable Amethyst crystals that spawn after Attunement/Expulsion."
        ],
        holy: "Top the raid BEFORE every Geode Pulse (Arcane hit + 5s DoT) and pre-cast Greater Heal on the tank eating Crystal Breaker (especially the 3rd hit of the cycle). Pace mana for a ~3.5-minute fight.",
        danger: "A tank eating two Crystal Breakers in a row with Jagged Wounds (or missing a defensive on the 3rd Breaker), or melee standing in front.",
        guideUrl: "https://talentsforever.com/raids/barrow-deeps/amethrax",
        guideLabel: "Talents Forever"
      },
      {
        id: "bd_dellynar",
        name: "6. Del'lynar Songwood",
        wing: "Vord'anaar Prison",
        status: "locked",
        tag: "Watchers Rep Door",
        raidTips: [
          "Locked inside Vord'anaar Prison behind the Brooch of the Wardens door.",
          "Unlock path: collect all 5 Corrupted Shards from open bosses → combine into Corrupted Gemstone → quest at Thera Duskwhisper (Winterspring) + Honored with The Watchers for Intricate Filigree."
        ],
        holy: "No public kill logs yet — click ✨ Ask Gemini once guilds unlock Vord'anaar Prison for day-1 tactics.",
        danger: "Gated behind The Watchers reputation (~1+ week post-launch).",
        guideUrl: "https://timesaver.gg/guides/wow-forever/barrow-deeps",
        guideLabel: "Timesaver"
      },
      {
        id: "bd_ravus",
        name: "7. Ravus and Darlissa",
        wing: "Vord'anaar Prison",
        status: "locked",
        tag: "Watchers Rep Door",
        raidTips: [
          "Dual-boss encounter inside Vord'anaar Prison (behind the Brooch of the Wardens door).",
          "Expect split tank assignments and coordinated multi-target damage once unlocked."
        ],
        holy: "Split tank healing coverage expected — click ✨ Ask Gemini as soon as first kills post.",
        danger: "Gated behind The Watchers reputation door.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/barrow-deeps",
        guideLabel: "Timesaver"
      },
      {
        id: "bd_sonya",
        name: "8. Sonya Darkhallow",
        wing: "Vord'anaar Prison",
        status: "locked",
        tag: "Final Boss · Locked",
        raidTips: [
          "Final boss of The Barrow Deeps inside Vord'anaar Prison.",
          "Bring full flasks, elixirs, and raid cooldown plans once your guild crafts the Brooch of the Wardens."
        ],
        holy: "Plan full mana/healing consumables and CD rotation once Vord'anaar Prison opens.",
        danger: "Gated behind The Watchers reputation door.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/barrow-deeps",
        guideLabel: "Timesaver"
      }
    ]
  },
  hyjal: {
    name: "Hyjal Summit",
    subtitle: "20-Player · 13 Bosses · Dec 10 Nerfs (-25% All Melee) · Tier 1 + Taldramir",
    desc: "Entrance at Mount Hyjal peak near Nordrassil (/way 89 32 — Summit of Eternity flight master). Dec 10 Hotfix: All enemies deal 25% less melee damage; Snow Giant Frostbolt Volley hits 10 targets (was 15), casts less often (+20% dmg), Frost Nova -50%. Note: 'The Wild King Must Die' quest currently grants no rewards (Blizzard confirmed retroactive fix coming).",
    wayCmd: "/way Mount Hyjal 89.0 32.0 Hyjal Summit Entrance",
    wayLabel: "Copy Summit Entrance /way",
    links: [
      { label: "Timesaver Guide", url: "https://timesaver.gg/guides/wow-forever/hyjal-summit" },
      { label: "Method Raids", url: "https://www.method.gg/wow-forever/raids" },
      { label: "Mobalytics Loot", url: "https://mobalytics.gg/wow-forever/raids/hyjal-summit-overview-bosses-and-loot" },
      { label: "YouTube Clears", url: "https://www.youtube.com/results?search_query=wow+forever+hyjal+summit+raid+guide" }
    ],
    bosses: [
      {
        id: "hs_bandalar",
        name: "1. Bandalar",
        wing: "Opener",
        status: "open",
        tag: "Dec 10: -20% HP · -15% Thorns",
        trash: "After Bandalar: stealthed trash on the left side — you can drop down the cliff to skip several trash packs.",
        raidTips: [
          "Dec 10 Hotfix: Boss & Treant HP -20%, Thorns aura damage -15%, melee dmg -25%.",
          "Frontal cone (Wild Slash): never stand in front of the boss.",
          "Adds (Force of Nature seeds bloom in 5s into Treants): off-tank picks them up, stun and AoE Treants near the boss (Demoralizing Shout helps).",
          "Heaven's Wrath: puts a debuff on 3 players that explodes for huge AoE on expiry/dispel — run out to separate raid markers before it pops.",
          "Kick Tranquility immediately; dispel Entangling Roots fast."
        ],
        holy: "Keep everyone topped for Heaven's Wrath pops and prioritize melee healing through Thorns Aura. Dispel Entangling Roots fast and keep Prayer of Mending bouncing on melee.",
        danger: "Detonating Heaven's Wrath inside the raid, or letting Tranquility channel un-kicked.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_gloomlurker",
        name: "2. Old Gloomlurker",
        wing: "Left Wing",
        status: "open",
        tag: "Dec 10: -25% Horror HP · -10% Wail",
        consumes: "Nature Prot Pot · Nature Resistance (Everlook trinket)",
        raidTips: [
          "Dec 10 Hotfix: Mist-Forgotten Horrors HP -25%, Gruesome Wail dmg -10%, melee dmg -25%.",
          "Boss is invisible until close — let the tank find and pull first; tank with back to a tree for knockback. OT taunt-swaps immediately on Mournful Blow threat wipe.",
          "Split raid into two groups with assigned healers so mist visibility doesn't cut off healing.",
          "Beseech the Mists spawns Mist-Forgotten Horrors channeling Writhing Agony — off-tank pulls them AWAY from the boss (Renewing Fog heals 10%/sec near boss), kill fast, then race the boss."
        ],
        holy: "Stand >30 yards out to completely dodge Gruesome Wail. Split healers into two assigned groups to counter mist visibility and prepare heavy AoE heals for ramping Writhing Agony.",
        danger: "Ignoring Mist-Forgotten Horrors or letting Renewing Fog heal the boss/add at 10% HP/sec.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_gharalis",
        name: "3. Gharalis the Abyssal",
        wing: "Left Wing · Fish Area",
        status: "open",
        tag: "Dec 10: -10%/-20% Boiling Scream",
        trash: "Start Pearl Event: Hunter pet-pulls, players grab & dunk all 3 pearls in the dish within 1 min (standing on platform drops combat) to spawn the Beast. Post-fight: chase Banshee into stunnable trash (Distract, Mind Soothe, stun volley).",
        raidTips: [
          "Dec 10 Hotfix: Boiling Scream initial damage -10%, periodic damage -20%, melee dmg -25%.",
          "Stay out of frontal acid pools (Rotting Spit). Ticking bleed/DoT is NOT dispellable; green Poison debuff IS dispellable — debuffed player jumps into the water to cleanse, then runs back.",
          "Phase 2 spawns a ghost / resurrects Beast; burn hard during Unstable Possession (+20% dmg taken). Encounter ends when Banshee hits 40%."
        ],
        holy: "Top everyone before Piercing Wail (8-second raid-wide stun) and triage Boiling Scream bleed. Save Inner Focus + Major Mana / Dark Rune for the final burn to 40%.",
        danger: "Failing to jump in the water with the green debuff, or raid members dying during the 8s Piercing Wail stun.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_kathris",
        name: "4. Kathris the Haunted",
        wing: "Left Wing · Banshee",
        status: "open",
        tag: "Verified: Decurse · Stun Ghosts",
        consumes: "Undead AD Trinket · Goblin Sappers · Dense Dynamite",
        raidTips: [
          "Interrupts & Tank Swap: Kick EVERY Shriek (1.5s cast, every 10-15s) or the whole raid gets silenced. Tanks must taunt-swap on every Shrouding Bolt (~5-6k Shadow, doubles next bolt for 25s).",
          "Tortured Mind is a CURSE on 7 players (~1.7k-2.5k Shadow, 12s duration) — anyone still cursed on expiry gets permanently Mind Controlled! Mages & Druids MUST decurse all 7 targets every time (Priests cannot dispel it).",
          "Soul Rip is NOT dispellable — marked players run out together to the edge to drop Fragmented Souls (~34-35k HP) away from Kathris, then step out of the persistent grey puddles.",
          "Intermissions at 30% (5 ghosts), 20% (8 ghosts — tank near edge before 20% for a head start), and 10% (10-12 ghosts — chain-stun & burn boss or group-cleave). Ghosts are IMMUNE to slows/roots but CAN be stunned (Paladin Holy Wrath is huge; hold stuns until clumped so no early DR). Reaching Kathris applies stacking raid-wide Malady."
        ],
        holy: "You CANNOT dispel Tortured Mind (it's a Curse — Mages/Druids handle it) and Soul Rip is NOT dispellable (ignore old datamined dispel warnings). Your main job is keeping Soul Rip targets topped off, covering Haunt (raid-wide Shadow ticks every 1s for 5s), and rotating Fear Ward / Tremor.",
        danger: "Missed Tortured Mind decurses (permanent MC), missed Shriek kicks (raid silence), or ghosts reaching Kathris to stack Malady.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_anara",
        name: "5. Anara Chillwind",
        wing: "Snow Wing · Priestess",
        status: "open",
        tag: "Dec 11: -35% Starfall/Singularity",
        consumes: "Shadow Prot Pot (for Singularity)",
        trash: "Snow Giants (Dec 10 Nerf): Frostbolt Volley hits 10 targets (was 15), casts less often (+20% dmg); Frost Nova -50%.",
        raidTips: [
          "Dec 11 Hotfix: Singularity, Starfall & Lunar Venting damage -35% (and now resistible); Lunar Mark hits 5 targets (was 6). Dec 10: Boss HP -20%, Lunar Cascade -20%, Starfall +0.5s delay + ground visual + snapshots at cast finish.",
          "Boss inside ring, ranged outside rotating cleanly around the ring on every Starfall cast.",
          "Debuffs (Lunar / Umbral Mark): run to the outer edge BEFORE getting dispelled — dispelling drops a star hazard (P1) or pull-in black hole (P2, 3 dispels).",
          "Tank debuff: taunt swap; debuffed tank runs 20 yds away before dispel. Watch center teleport AoE knockback (P1 Lunar Cascade) and pull-in (P2 Singularity)."
        ],
        holy: "HOLD DISPELS until debuffed players reach the outer edge (20 yds out) — dispelling inside the stack drops stars/black holes on the raid! Top raid before Lunar Cascade knockback and sprint out of Singularity.",
        danger: "Instant-dispelling Marks inside the group, or getting sucked into Singularity.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_minderel",
        name: "6. Elder Minderel",
        wing: "Snow Wing · Bear Boss",
        status: "open",
        tag: "Dec 10: -10% HP & Moonfire",
        consumes: "Arcane Prot Pot (smooths healer load)",
        raidTips: [
          "Dec 10 Hotfix: Minderel & Ala'ro HP -10%, Moonfire direct & periodic dmg -10%, melee dmg -25%.",
          "P1: Heal the friendly white bear (Ala'ro) to 100% while ranged kill channeling druids. Tank the 2 Huntresses separately and stay out of melee during their channels (Lunar Rage).",
          "Stun and kite Druid of the Claw / hostile Brown Bear adds (slowable & stunnable) through P1 and P2.",
          "P2 (shield drops): Ala'ro periodically freezes boss/adds (+25% Fire dmg taken). Tanks swap on Faerie Fire; everyone dodge Minderel's directional Cyclones (stuns 6s & boomerangs back!)."
        ],
        holy: "Pump heals into Ala'ro (friendly white bear) in P1 while stabilizing raid with Arcane Prot Pot. In P2, remove Enfeeble before 10s expiry, let Poison cleansers handle Bloom, and dodge both passes of Cyclone.",
        danger: "Getting hit by Cyclone's return boomerang (6s stun) or the kited Brown Bear catching a player.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_stillwind",
        name: "7. Tracker Stillwind",
        wing: "Snow Wing · Mountain Top",
        status: "open",
        tag: "Fire / Frost Modes (-25% Melee)",
        raidTips: [
          "Alternates Frost and Fire modes (melee dmg -25% Dec 10). Tanks swap at 3 stacks of the Frost debuff and watch Fire procs + Thrash.",
          "Stay close to the boss (spread 360° around him) to sidestep the frontal cone / directional Multi-Shot easily — never stand in front (Cleave).",
          "Dodge Frost Traps and angle/run against the wind before the heavy Bird pushback — getting knocked outside the arena is instant death."
        ],
        holy: "Steady raid-wide Biting Chill ticks all fight (great for efficient group heals/Renew), plus immediate spot-healing on Serrated Barb bleeds and spiky tank Fire procs.",
        danger: "Getting knocked outside the mountain arena by the wind pushback, or eating a directional Multi-Shot.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_decay",
        name: "8. Ancient of Decay",
        wing: "Middle Path",
        status: "open",
        tag: "Dec 10: -20% HP & Mycosis",
        consumes: "Nature Prot Pot",
        raidTips: [
          "Dec 10 Hotfix: Boss HP -20%, Mycosis damage -20%, melee dmg -25%.",
          "Grobbulus-style room-space fight: move affected players to designated drop zones BEFORE cleansing Pure Putrefaction / Mycosis — cleansing spawns mushrooms that explode and reapply the disease if stepped on.",
          "Rotate the boss cleanly through room sections to preserve space. Tanks taunt-swap to reset stacking Breath debuff; run out of 5s Spore Explosion."
        ],
        holy: "Stand >40 yards out whenever possible to dodge Breath of Decay (~3.7k Nature + 60% Nature dmg taken). Wait until diseased targets reach designated drop zones before casting Abolish/Cure Disease.",
        danger: "Cleansing in the middle of the raid (fills room with exploding mushrooms) or eating Breath of Decay + Spore Explosion.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_battalion",
        name: "9. Time-Lost Battalion",
        wing: "Middle Path",
        status: "open",
        tag: "Dec 10: -10% Chaotic/Phasic",
        consumes: "Greater Mageblood · Major Mana · Dark Runes",
        raidTips: [
          "Dec 10 Hotfix: Chaotic Attack & Phasic Rend damage -10%, melee dmg -25%.",
          "3-commander gauntlet (5-7m marathon): push each boss cleanly to minimize overlaps.",
          "1) Demon Hunter: burn to 35% ASAP (AoE adds, spread in demon form, avoid fire).",
          "2) Giant (Basaltus): dodge directional Boulder Toss, heal Avalanche knockup, kill adds.",
          "3) Dragon (Astraea): run out with bomb puddle, break absorb shield, dodge orbs; OT be ready when Demon Hunter returns at 45%!"
        ],
        holy: "Marathon mana endurance test. Downrank Greater Heal, ride 5-second rule gaps, chain Major Mana + Dark Runes early, dispel Fel Kindling, and top raid for Avalanche Wave / Phasic Rend.",
        danger: "Healers going OOM at minute 5, OT missing the Demon Hunter return at 45%, or blowing up Dragon bomb inside raid.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_sylvestris",
        name: "10. Sylvestris Dusksong",
        wing: "Middle Path",
        status: "open",
        tag: "Twin Shared HP (-25% Melee)",
        raidTips: [
          "Fights alongside Stormwraith sharing one health pool (melee dmg -25% Dec 10).",
          "Elune's Grace reduces all damage on one of them by 99% — call target swaps out loud every time the shield moves.",
          "Spread for Ricochet AoE and Storm Leap (~2.3k Nature + 10-yd slow); watch heavy tank shots.",
          "Hard-swap to the gryphon when it lands (dispel debuffs, watch charges), then cleave cleanly once mounted."
        ],
        holy: "Keep ranged/healers spread to avoid chaining Ricochet and Storm Leap splash; spot-heal heavy tank shots and dispel debuffs promptly.",
        danger: "Tunneling into the 99% DR Elune's Grace shield or clumping tightly for Storm Leap.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_council",
        name: "11. Council of Thorns",
        wing: "Final Wing",
        status: "open",
        tag: "3-4 Tank Council (-25% Melee)",
        consumes: "Major Mana · Dark Runes · Full Consumes",
        raidTips: [
          "4-boss council (Sendariel, Starsong, Baelin, Mave) with shared HP — do NOT stack bosses (3-4 tanks recommended; melee dmg -25% Dec 10).",
          "Isolate Elder Sendariel so the raid outranges Hurricane; pull remaining bosses up the ramp (kill Ashleaf/priority target first).",
          "Assign 1 dedicated kicker on Mave, LoS casts with the pillar, and slow/kite Treants at the bottom."
        ],
        holy: "Heavy split-tank healing across 3-4 tanks! Lock in tank healing assignments before pull, watch range fade across the ramp, and heal through Arcane Wrath / Starsurge.",
        danger: "Bosses stacking together, missed Mave interrupts, or losing range/LoS on a split tank.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_nythus",
        name: "12. Nythus the Dreambound",
        wing: "Final Wing",
        status: "open",
        tag: "No Enrage · Infinite Mana Phase",
        consumes: "Nature Prot Pot · Nature Resistance",
        raidTips: [
          "Tanks stand off to the side and swap on Breath at 2 stacks (melee dmg -25% Dec 10).",
          "Raid spreads out in pairs (max trios, C'Thun-style) for Emerald Chain Lightning.",
          "Stun and kill Roots fast (stuns interrupt their cast). No enrage timer — 5-6 healers works great.",
          "Heavy healing phase grants healers infinite mana & haste (Unstable Dream — note affected players take amplified damage); Emerald Stasis triggers burn phase."
        ],
        holy: "Constant Nature damage (Rootbound Agony every 2s). Blast heals during Unstable Dream's infinite mana/haste window while watching allies taking amplified damage.",
        danger: "Chaining Emerald Lightning through stacked clumps, letting Roots cast, or tank eating 3+ Breath stacks.",
        guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit",
        guideLabel: "Timesaver Logs"
      },
      {
        id: "hs_wildking",
        name: "13. The Wild King",
        wing: "Final Wing · End Boss",
        status: "open",
        tag: "Dec 10: -10% Dreamfall · Cast Fix",
        consumes: "Nature Prot Pot · Flask of Distilled Wisdom / Natural Swiftness",
        raidTips: [
          "Dec 10 Hotfix: Dreamfall damage -10%, melee dmg -25%, and FIXED a bug that was preventing Dreamfall & Convoke the Spirits casts (expect full casts now!).",
          "Valdrus Blackthorne (~7-9 min finale). Dreamfall ticks Nature damage on the whole raid every 2s.",
          "Tanks: call external CDs on Dire Laceration (30s bleed + 50% healing reduction — #1 tank-death cause).",
          "Melee: step out of Assimilation pools immediately (they heal the boss!) and mind Savage Slam (15-yd 4s stun). Ranged: spread for Chain Lightning and dodge/kite Convoke the Spirits Wild Spirits.",
          "Known Quest Bug: 'The Wild King Must Die' currently gives no rewards; Blizzard confirmed a retroactive fix next week."
        ],
        holy: "Relentless healing marathon (expect full Dreamfall & Convoke casts post-fix). Dispel Dreadful Screech (Magic), let Poison cleansers cure Malignancy, rotate Fear Ward on tanks, and pump heavy heals through Dire Laceration's -50% healing debuff.",
        danger: "Wild Spirit blasts from Convoke wiping ranged, melee letting Assimilation pools heal the boss, or tank dying during Dire Laceration.",
        guideUrl: "https://talentsforever.com/raids/hyjal-summit/the-wild-king",
        guideLabel: "Talents Forever"
      }
    ]
  },
  onyxia: {
    name: "Onyxia's Lair",
    subtitle: "40-Player · 1 Boss (3 Phases) · 12-Min Enrage (Hotfixed Dec 10) · Drakefire Amulet Required in Bags",
    desc: "Entrance in Dustwallow Marsh (/way 52.8 76.2). Drakefire Amulet only needs to be in your bags to enter (equip for +15 FR). Retuned for WoW: Forever — fights run 8 to 10+ minutes, so mana discipline, threat patience, and 135–160+ buffed FR matter.",
    wayCmd: "/way Dustwallow Marsh 52.8 76.2 Onyxia's Lair",
    wayLabel: "Copy Onyxia Entrance /way",
    links: [
      { label: "Method Guide", url: "https://www.method.gg/wow-forever/raids/onyxias-lair/onyxia" },
      { label: "Timesaver Guide", url: "https://timesaver.gg/guides/wow-forever/onyxias-lair" },
      { label: "Timesaver Loot", url: "https://timesaver.gg/tools/wow-forever/bis/raids/onyxias-lair" },
      { label: "YouTube Forever Kills", url: "https://www.youtube.com/results?search_query=wow+forever+onyxia+raid+kill" }
    ],
    bosses: [
      {
        id: "ony_p1",
        name: "Phase 1 — Ground (100% → 65%)",
        wing: "Phase 1",
        status: "open",
        tag: "Mana Conservation",
        consumes: "Pre-pot Greater Fire Prot Pot · 135–160+ Buffed FR",
        raidTips: [
          "MT tanks Onyxia at north wall facing away (back to wall for Wing Buffet); OT stays 2nd on threat for Knock Away threat drops.",
          "Everyone else stands at her SIDES (melee between front/back feet; ranged/healers off left flank) — never front (Flame Breath / Cleave) or back (Tail Sweep knocks into Whelp Eggs!).",
          "Let tanks build clean threat on pull, then burn cleanly to 65%."
        ],
        holy: "Conserve mana aggressively — Forever kills run 8:40–10:14! Downrank Greater Heal on the MT, avoid overhealing, and pre-pot Greater Fire Protection Potion 1–2 min before pull.",
        danger: "Getting clipped by Tail Sweep into Whelp Eggs, pulling threat early, or wasting mana before Phase 2.",
        guideUrl: "https://www.method.gg/wow-forever/raids/onyxias-lair/onyxia",
        guideLabel: "Method Guide"
      },
      {
        id: "ony_p2",
        name: "Phase 2 — Airborne (65% → 40%)",
        wing: "Phase 2",
        status: "open",
        tag: "Hardest Healing Phase",
        consumes: "Limited Invulnerability Pot (whelp aggro) · Major Mana",
        raidTips: [
          "Spread 8–10 yards across the room to minimize Fireball splash (targets highest threat and wipes their threat — focus Onyxia to spot Fireball target).",
          "Split raid into 2 whelp groups; let off-tanks gather Whelps + elite Onyxian Lair Guards (12-yd Blast Nova) before AoEing.",
          "Deep Breath (5s cast): immediately locate Onyxia's facing and move PERPENDICULAR and FAR out of her flight path — don't walk over lingering floor fire."
        ],
        holy: "Keep off-tanks alive gathering Whelps + Lair Guards, spot-heal Fireball targets fast, and keep Fade + LIP ready if whelps snap onto you.",
        danger: "Running blindly to the nearest wall instead of perpendicular to Onyxia's Deep Breath flight path.",
        guideUrl: "https://www.method.gg/wow-forever/raids/onyxias-lair/onyxia",
        guideLabel: "Method Guide"
      },
      {
        id: "ony_p3",
        name: "Phase 3 — Landing & Execute (40% → 0%)",
        wing: "Phase 3",
        status: "open",
        tag: "Fear Ward + Lava!",
        consumes: "2nd Greater Fire Prot Pot · Major Mana · Dark Runes",
        raidTips: [
          "HOLD DPS/heals for 3–5 seconds when Onyxia lands so MT establishes solid threat in north corner.",
          "Bellowing Roar fears the raid AND erupts Lava Cracks from the floor — keep Fear Ward / Tremor Totem active on MT and watch your feet!",
          "Return to side positioning (no head/tail), handle stray whelps, and burn through final 40% before the 12-min enrage."
        ],
        holy: "Keep Fear Ward on Main Tank on cooldown (every 30s!) for Bellowing Roar. Watch floor cracks for Lava Eruptions while casting, and pop 2nd GFPP + Major Mana + Dark Runes to close it out.",
        danger: "DPS pulling aggro on landing, un-warded MT feared turning Flame Breath into the raid, or dying to floor Lava Eruptions.",
        guideUrl: "https://www.method.gg/wow-forever/raids/onyxias-lair/onyxia",
        guideLabel: "Method Guide"
      }
    ]
  }
};

const DEFAULT_FR_ITEMS = [
  { id: "fr_neck", slot: "Neck", item: "Drakefire Amulet", fr: 15, source: "Onyxia Attunement (mandatory key in bags)", have: false },
  { id: "fr_feet", slot: "Feet", item: "Fire Striders", fr: 13, source: "Stratholme Live — Balnazzar (+43 Heal, +13 FR)", have: false },
  { id: "fr_trink", slot: "Trinket", item: "Flamebreak Talisman / Draconic Emblem", fr: 17, source: "Blackmaw Hold (+17 FR) or UBRS Drakkisath (+15 FR)", have: false },
  { id: "fr_cloak", slot: "Back", item: "Wildfire Cape", fr: 20, source: "UBRS — Pyroguard Emberseer", have: false },
  { id: "fr_enc", slot: "Back Enchant", item: "Enchant Cloak - Greater Fire Resistance", fr: 15, source: "Apply to Wildfire Cape (+35 FR total on cloak)", have: false },
  { id: "fr_oh", slot: "Off-Hand (Opt)", item: "Magmus Stone", fr: 15, source: "BRD — Magmus (+15 FR, +9 Heal)", have: false },
  { id: "fr_ring", slot: "Ring (Opt)", item: "Tidal Loop / BoE FR Ring", fr: 15, source: "Hydraxian Waterlords / AH", have: false }
];

const CONSUME_BUCKETS = [
  { id: "flask", title: "1. Flask (2h · Persists Through Death)", tag: "pick1", tagLabel: "PICK 1 ONLY", desc: "Stacks WITH all Elixirs, Food & Oils.", items: [
    { id: "c_fwis", name: "Flask of Distilled Wisdom", spec: "holy", effect: "+2,000 Max Mana" },
    { id: "c_fnat", name: "Flask of Natural Swiftness", spec: "holy", effect: "Stamina + Haste (Hyjal / Barrow Deeps)" },
    { id: "c_fsup", name: "Flask of Supreme Power", spec: "shadow", effect: "+150 Spell Damage" }
  ]},
  { id: "tput", title: "2. Healing / Spell Power Elixir", tag: "pick1", tagLabel: "PICK 1 PER STAT", desc: "Stacks with Flask & MP5 Elixir. Greater Arcane also stacks with Shadow Power.", items: [
    { id: "c_cleric", name: "Greater Cleric's Elixir", spec: "holy", effect: "+40 Healing Power (Holy BiS)" },
    { id: "c_arcane", name: "Greater Arcane Elixir", spec: "shadow", effect: "+35 Spell Damage" },
    { id: "c_shad", name: "Elixir of Shadow Power", spec: "shadow", effect: "+40 Shadow Dmg (STACKS w/ Arcane!)" }
  ]},
  { id: "mp5", title: "3. MP5 & Optional Crit Elixirs", tag: "pick1", tagLabel: "OVERWRITE WATCH", desc: "Greater Mageblood overwrites Mageblood. Sages/Owl stat is overwritten by DS/AI (only +2% Crit).", items: [
    { id: "c_gmage", name: "Greater Mageblood Elixir", spec: "both", effect: "+20 MP5 (Core Holy)" },
    { id: "c_sages", name: "Elixir of the Sages (Optional)", spec: "holy", effect: "+2% Crit only w/ Divine Spirit" },
    { id: "c_owl", name: "Elixir of the Owl (Optional)", spec: "shadow", effect: "+2% Crit only w/ Arcane Intellect" }
  ]},
  { id: "food", title: "4. Well Fed Food & Weapon Oil", tag: "pick1", tagLabel: "1 FOOD + 1 OIL", desc: "Guild Raid Feasts overwrite personal food (+44 Heal / +23 SP / +10 Sta).", items: [
    { id: "c_sage", name: "Sage's Tea (or Raid Feast)", spec: "holy", effect: "+44 Healing Power" },
    { id: "c_nightfin", name: "Nightfin Soup (or Raid Feast)", spec: "shadow", effect: "+22 Spell Damage" },
    { id: "c_oil", name: "Mana Oil / Wizard Oil", spec: "both", effect: "Stacks with all buffs (skip Brilliant pre-ZG)" }
  ]},
  { id: "pots", title: "5. Combat & Protection Potions", tag: "pick1", tagLabel: "SHARED 2-MIN CD", desc: "Pre-pot Greater Fire Protection BEFORE pull so CD is free for Major Mana!", items: [
    { id: "c_gfpp", name: "Greater Fire Protection Potion", spec: "both", effect: "Absorbs 1,950–3,250 Fire (Onyxia Mandatory)" },
    { id: "c_mmp", name: "Major Mana Potion (x15–20)", spec: "both", effect: "Restores 1,350–2,250 Mana" },
    { id: "c_mend", name: "Major Mender's Potion", spec: "holy", effect: "+88 Healing for 30s (Burst Alt)" },
    { id: "c_lip", name: "Limited Invulnerability Potion", spec: "both", effect: "6s Physical Immunity (whelp aggro)" }
  ]},
  { id: "offcd", title: "6. Off-CD Mana & Class Reagents", tag: "green", tagLabel: "SEPARATE CD", desc: "Dark/Demonic Runes do NOT share cooldown with potions — chain both back-to-back!", items: [
    { id: "c_rune", name: "Dark Rune / Demonic Rune (x10–15)", spec: "both", effect: "Instant Mana (separate CD from pots)" },
    { id: "c_candle", name: "Sacred Candles (x60) & Bandages", spec: "both", effect: "Prayer of Fortitude / Shadow Prot" }
  ]}
];

const DEFAULT_MACROS = [
  { id: "m_fh", title: "Mouseover Flash Heal", spec: "Holy", code: "#showtooltip Flash Heal\n/cast [@mouseover,help,nodead][help,nodead][@player] Flash Heal" },
  { id: "m_gh", title: "Greater Heal (Shift = Rank 1)", spec: "Holy", code: "#showtooltip Greater Heal\n/cast [mod:shift,@mouseover,help,nodead][mod:shift,help,nodead][mod:shift,@player] Greater Heal(Rank 1); [@mouseover,help,nodead][help,nodead][@player] Greater Heal" },
  { id: "m_poh", title: "Inner Focus + Trinket + Prayer of Healing", spec: "Holy", code: "#showtooltip Prayer of Healing\n/use 13\n/use 14\n/cast Inner Focus\n/cast Prayer of Healing" },
  { id: "m_disp", title: "Smart Dispel Magic / Ctrl Abolish Disease", spec: "Shared", code: "#showtooltip\n/cast [mod:ctrl,@mouseover,help,nodead][mod:ctrl,help,nodead][mod:ctrl,@player] Abolish Disease; [mod:shift,@player][@mouseover,exists,nodead][exists,nodead][@player] Dispel Magic" },
  { id: "m_fade", title: "Emergency Stopcast Fade", spec: "Shared", code: "#showtooltip Fade\n/stopcasting\n/cast Fade" },
  { id: "m_fw", title: "Mouseover Fear Ward (Onyxia P3 / Wild King)", spec: "Shared", code: "#showtooltip Fear Ward\n/cast [@mouseover,help,nodead][help,nodead][@player] Fear Ward" },
  { id: "m_mf", title: "No-Clip Mind Flay (Shift = Force Recast)", spec: "Shadow", code: "#showtooltip Mind Flay\n/cast [mod:shift] Mind Flay; [nochanneling:Mind Flay] Mind Flay" },
  { id: "m_swd", title: "Cancel-Cast Shadow Word: Death", spec: "Shadow", code: "#showtooltip Shadow Word: Death\n/stopcasting\n/cast [@mouseover,harm,nodead][harm,nodead] Shadow Word: Death" }
];

const DEFAULT_WAYS = [
  { id: "w_bd", label: "Barrow Deeps (Mount Hyjal Entrance)", cmd: "/way Mount Hyjal 70.0 62.0 Barrow Deeps" },
  { id: "w_hs", label: "Hyjal Summit Entrance (Nordrassil)", cmd: "/way Mount Hyjal 89.0 32.0 Hyjal Summit" },
  { id: "w_ony", label: "Onyxia's Lair (Dustwallow Marsh)", cmd: "/way Dustwallow Marsh 52.8 76.2 Onyxia's Lair" },
  { id: "w_pix", label: "Pix Xizzix (Booty Bay Reals)", cmd: "/way #1434 28.4 75.8 Pix Xizzix" },
  { id: "w_nina", label: "Nina Surefire (Alchemy Favor)", cmd: "/way Redridge Mountains 10.8 72.4 Nina Surefire" },
  { id: "w_dmf_m", label: "Darkmoon Faire (Mulgore)", cmd: "/way Mulgore 37.0 38.0 Darkmoon Faire" },
  { id: "w_dmf_e", label: "Darkmoon Faire (Elwynn Forest)", cmd: "/way Elwynn Forest 42.0 70.0 Darkmoon Faire" }
];

function defaultState() {
  return {
    activeMode: "web",
    activeSiteId: "site_wh",
    activeCharKey: "",
    characters: {},
    altMeta: {
      realm: "",
      className: "Priest",
      level: 60,
      xp: 0,
      xpMax: 0,
      restedXp: 0,
      isResting: true,
      zone: "",
      lastSeen: 0,
      goalLevel: 60,
      wellRestedRank: 0,
      cooldowns: { saltShakerReadyAt: 0, moonclothReadyAt: 0 },
      prepChecklist: { wellRested: false, talented: false, sleepingBag: false, campTent: false, xpFood: false, bagsGold: false }
    },
    activeRaidTab: "barrow",
    lastUrl: "https://www.wowhead.com/forever",
    adblockEnabled: true,
    geminiOpen: false,
    geminiWidth: 440,
    pinnedGeminiUrl: "",
    v12SitesAdded: true,
    wowForeverDir: "",
    pinnedSites: JSON.parse(JSON.stringify(DEFAULT_SITES)),
    character: {
      name: "",
      raceClass: "Alliance Priest (Level 60)",
      profs: "300 Herbalism / 299 Alchemy",
      talents: "Holy Main Spec / Shadow Off-Spec",
      reals: 0,
      gold: 0,
      activeLoadout: "holy",
      lastMsimRaw: "",
      bagItems: [],
      setMeta: {},
      loadouts: { holy: {}, shadow: {}, fr: {} }
    },
    transmutes: {
      greaterReadyAt: 0,
      greaterType: "",
      lesserReadyAt: 0
    },
    weeklyQuests: {
      inDemandRotation: "elven",
      inDemand: false,
      pvp: false
    },
    upgradeRoutes: {
      activeSpec: "holy",
      viewMode: "ranked",
      holy: { updatedAt: 0, equippedScore: "", summary: "", sourceUrl: "", rawNotes: "", steps: [], history: [] },
      shadow: { updatedAt: 0, equippedScore: "", summary: "", sourceUrl: "", rawNotes: "", steps: [], history: [] }
    },
    watchlist: [],
    raidExportFormat: "discord",
    bossKills: {},
    bossNotes: {},
    frItems: JSON.parse(JSON.stringify(DEFAULT_FR_ITEMS)),
    consumeChecked: {},
    macros: JSON.parse(JSON.stringify(DEFAULT_MACROS)),
    waypoints: JSON.parse(JSON.stringify(DEFAULT_WAYS)),
    watchersRep: {
      standing: "Neutral",
      currentRep: 0,
      shards: {},
      filigree: false,
      brooch: false
    },
    herbCalc: {
      fnat_swift: 0,
      f_wis: 1,
      f_sup: 0,
      g_cleric: 2,
      g_mage: 2,
      g_arcane: 0,
      shad_pow: 0,
      mmp: 15,
      gfpp: 0,
      gnpp: 2
    },
    professions: {
      known: {},
      wishlist: {},
      recipeIds: {}
    },
    scratchpad: ""
  };
}

let state = defaultState();
let currentWebUrl = "https://www.wowhead.com/forever";
let openTabs = [];
let activeTabId = null;
let blockedAds = 0;
let editingSlotId = null;
let watchFilter = "open";
let routeFilter = "open";
let routeMinGain = 0;
let profOwnerFilter = "missing";
let consumeFilter = "all";
let bossFilter = "all";
let selectedReviewPreset = "roadmap";
let saveDebounce = null;
let xmuteAlerted = { greater: false, lesser: false };

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._tt);
  window._tt = setTimeout(() => el.classList.remove("show"), 3000);
}

function scheduleSave() {
  clearTimeout(saveDebounce);
  saveDebounce = setTimeout(async () => {
    try {
      if (typeof snapshotActiveCharToRoster === "function") snapshotActiveCharToRoster();
      const res = await window.wowHub.saveState(state);
      if (res && res.savedAt) {
        document.getElementById("saveIndicator").textContent = `Saved ${res.savedAt}`;
      }
    } catch (_) {}
  }, 150);
}

function refreshWowhead() {
  if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") {
    window.$WowheadPower.refreshLinks();
  }
}

/* ============================================================================
   LAYOUT SYNC & PATCHER
   ============================================================================ */
function pushLayoutBounds() {
  const webEl = document.getElementById("webViewport");
  const gemEl = document.getElementById("geminiViewport");
  const wr = webEl.getBoundingClientRect();
  const gr = gemEl.getBoundingClientRect();
  window.wowHub.syncLayout({
    web: { x: Math.round(wr.left), y: Math.round(wr.top), width: Math.round(wr.width), height: Math.round(wr.height) },
    gemini: { x: Math.round(gr.left), y: Math.round(gr.top), width: Math.round(gr.width), height: Math.round(gr.height) }
  });
}

function setupResizeSync() {
  const ro = new ResizeObserver(() => pushLayoutBounds());
  ro.observe(document.getElementById("webViewport"));
  ro.observe(document.getElementById("geminiViewport"));
  ro.observe(document.body);
  window.addEventListener("resize", pushLayoutBounds);
}

async function triggerApplyPatch() {
  const res = await window.wowHub.applyPatchZip();
  if (!res || res.canceled) return;
  if (!res.ok) {
    showToast(`Patch failed: ${res.error || "Unknown error"}`);
    return;
  }
  document.getElementById("patchFileList").textContent = (res.updatedFiles || []).join("\n");
  openModal("patchModal");
}

/* ============================================================================
   LIVE WOWHEAD FOREVER ITEM & ENCHANT RESOLUTION (dataEnv=16)
   ============================================================================ */
function extractEnchantId(str) {
  if (!str) return "";
  const m = String(str).match(/Enchant\s*#(\d+)|^\s*(\d{2,6})\s*$/i);
  return m ? (m[1] || m[2]) : "";
}

async function resolveAllCharacterItems(silent = false, forceRefresh = false) {
  const entries = [];
  const loadouts = (state.character && state.character.loadouts) || {};
  Object.keys(loadouts).forEach(lk => {
    const map = loadouts[lk] || {};
    Object.values(map).forEach(item => {
      if (item && item.id) {
        const enchId = item.enchantId || extractEnchantId(item.enchant);
        entries.push({ id: item.id, enchantId: enchId || "" });
      }
    });
  });
  (state.character.bagItems || []).forEach(b => {
    if (b && b.id) entries.push({ id: b.id, enchantId: "" });
  });

  if (!entries.length) {
    if (!silent) showToast("No item IDs to resolve yet — paste /msim first!");
    return;
  }

  const btn = document.getElementById("btnResolveAll");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Resolving..."; }
  if (!silent) showToast(`Fetching live WoW: Forever stats for ${entries.length} items...`);

  try {
    const res = await window.wowHub.resolveItems(entries, forceRefresh);
    if (res && res.ok && res.results) {
      let resolvedCount = 0;
      Object.keys(loadouts).forEach(lk => {
        const map = loadouts[lk] || {};
        Object.keys(map).forEach(slotId => {
          const item = map[slotId];
          if (!item || !item.id) return;
          const enchId = item.enchantId || extractEnchantId(item.enchant);
          const rec = res.results[`${item.id}:${enchId || ""}`] || res.results[String(item.id)];
          if (rec && rec.name) {
            if (!isResolvedSlotCompatible(slotId, rec.slot, rec.name)) {
              delete map[slotId];
              return;
            }
            item.name = rec.name;
            item.ilvl = rec.ilvl || item.ilvl || null;
            item.stats = rec.stats || item.stats || [];
            if (enchId) item.enchantId = enchId;
            if (rec.enchantText && (!item.enchant || /^Enchant\s*#\d+$/i.test(item.enchant))) {
              item.enchant = rec.enchantText;
            }
            resolvedCount++;
          }
        });
      });

      (state.character.bagItems || []).forEach(b => {
        if (!b || !b.id) return;
        const rec = res.results[`${b.id}:`] || res.results[String(b.id)];
        if (rec && rec.name) {
          b.name = rec.name;
          b.ilvl = rec.ilvl || null;
          b.stats = rec.stats || [];
        }
      });

      Object.keys(loadouts).forEach(lk => {
        const m = loadouts[lk];
        if (!m) return;
        if (m.head && (m.head.name && /\b(wand|rod of|baton)\b/i.test(m.head.name) || (m.head.stats && m.head.stats.join(" ").toLowerCase().includes("damage per second")))) {
          if (!m.ranged) m.ranged = { id: m.head.id, name: m.head.name, ilvl: m.head.ilvl || null, stats: m.head.stats || [], enchant: "", enchantId: "", notes: "Auto-synced from WoW" };
          delete m.head;
        }
        if (m.offhand) {
          if ((m.ranged && m.offhand.id && Number(m.offhand.id) === Number(m.ranged.id)) || (m.offhand.name && /\bwand\b/i.test(m.offhand.name))) {
            delete m.offhand;
          }
        }
      });
      renderCharacter();
      const autoHits = syncUpgradeRouteWithOwnedGear(false);
      renderUpgradeRoute();
      scheduleSave();
      if (!silent) {
        const hitNote = autoHits.length ? ` · 🎉 Auto-checked ${autoHits.length} Upgrade Route item(s)!` : "";
        showToast(`✅ Resolved live Forever names & stats for ${resolvedCount} slots!${hitNote}`);
      } else if (autoHits.length) {
        showToast(`🎉 Upgrade Route updated: ${autoHits.slice(0, 2).join(", ")} detected in your gear!`);
      }
    }
  } catch (err) {
    if (!silent) showToast("Could not reach Wowhead tooltip API — check internet connection.");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "🔄 Refresh Stats"; }
  }
}

/* ============================================================================
   GEMINI CONTEXT BRIDGE + PINNED THREAD + PRESETS
   ============================================================================ */
function updatePinGeminiButton() {
  const btn = document.getElementById("btnPinGemini");
  if (!btn) return;
  const pinned = !!state.pinnedGeminiUrl;
  btn.classList.toggle("pinned", pinned);
  btn.textContent = pinned ? "📌 Pinned" : "📌 Pin";
  btn.title = pinned
    ? `Pinned to: ${state.pinnedGeminiUrl} (click to unpin)`
    : "Pin current Gemini conversation so the drawer always reopens this thread";
}

async function togglePinGeminiThread() {
  if (state.pinnedGeminiUrl) {
    state.pinnedGeminiUrl = "";
    updatePinGeminiButton();
    scheduleSave();
    showToast("Unpinned Gemini thread (will open default home on next launch).");
    return;
  }
  const url = await window.wowHub.getGeminiUrl();
  if (!url || !/^https:\/\/gemini\.google\.com\/app\/.+/i.test(url)) {
    showToast("Open an active Gemini chat thread first, then click 📌 Pin!");
    return;
  }
  state.pinnedGeminiUrl = url;
  updatePinGeminiButton();
  scheduleSave();
  showToast("📌 Pinned this Gemini chat thread! Future reviews stay in this conversation.");
}

async function sendContextToGemini(promptText, label) {
  state.geminiOpen = true;
  const drawer = document.getElementById("geminiDrawer");
  drawer.style.width = `${state.geminiWidth || 440}px`;
  drawer.classList.add("open");
  document.getElementById("btnGemini").classList.add("gemini-active");
  setTimeout(pushLayoutBounds, 20);
  scheduleSave();

  showToast(`Sending ${label} to Gemini...`);
  const res = await window.wowHub.sendPromptToGemini(promptText, state.pinnedGeminiUrl || "");
  setTimeout(pushLayoutBounds, 40);

  if (res && res.injected) {
    showToast(`✨ ${label} loaded in Gemini — press Enter to send!`);
  } else {
    showToast(`📋 ${label} copied to clipboard — press Ctrl+V in Gemini!`);
  }
}

function getDeduplicatedBagItems() {
  const equippedIds = new Set();
  const loadouts = (state.character && state.character.loadouts) || {};
  Object.keys(loadouts).forEach(lk => {
    Object.values(loadouts[lk] || {}).forEach(it => {
      if (it && it.id) equippedIds.add(Number(it.id));
    });
  });
  return (state.character.bagItems || []).filter(b => b && b.id && !equippedIds.has(Number(b.id)));
}

function formatLoadoutRich(title, map) {
  const lines = [];
  GEAR_SLOTS.forEach(s => {
    const e = map && map[s.id];
    if (e && (e.name || e.id)) {
      const nameStr = e.name || `Item #${e.id}`;
      const ilvlStr = e.ilvl ? ` (ilvl ${e.ilvl})` : "";
      const statStr = e.stats && e.stats.length ? ` — ${e.stats.slice(0, 4).join(", ")}` : "";
      const enchStr = e.enchant
        ? ` [Enchant: ${e.enchant}]`
        : s.enchantable
        ? ` [NO ENCHANT]`
        : "";
      lines.push(`- ${s.label}: ${nameStr}${ilvlStr}${statStr}${enchStr}`);
    } else {
      lines.push(`- ${s.label}: (empty)`);
    }
  });
  return `### ${title}\n` + lines.join("\n");
}

function openGearReviewModal() {
  document.getElementById("reviewCustomQuestion").value = "";
  openModal("gearReviewModal");
}

function selectReviewPreset(preset, btn) {
  selectedReviewPreset = preset;
  document.querySelectorAll("#reviewPresetGrid .preset-btn").forEach(b => b.classList.remove("selected"));
  btn.classList.add("selected");
}

async function submitGearReviewPrompt() {
  closeAllModals();

  const c = state.character || {};
  const needsResolve = ["holy", "shadow"].some(lk =>
    Object.values((c.loadouts && c.loadouts[lk]) || {}).some(it => it && it.id && (!it.name || /^Item #\d+$/i.test(it.name) || !it.stats || !it.stats.length))
  );
  if (needsResolve) {
    await resolveAllCharacterItems(true);
  }

  const holyMap = (c.loadouts && c.loadouts.holy) || {};
  const shadowMap = (c.loadouts && c.loadouts.shadow) || {};
  const uniqueBags = getDeduplicatedBagItems().map(b => {
    const nm = b.name || `Item #${b.id}`;
    return b.ilvl ? `${nm} (ilvl ${b.ilvl})` : nm;
  });

  const customQ = document.getElementById("reviewCustomQuestion").value.trim();

  const presetInstructions = {
    roadmap: `Give me a prioritized upgrade roadmap: (1) my top 5 highest-impact Holy upgrades right now across dungeons, quests, Pix Xizzix, and Phase 1 raids, (2) what to spend my Undermine Reals on next, and (3) any missing enchants or profession fixes.`,
    reals: `Focus strictly on my Tarnished Undermine Reals (${c.reals || 0} held, 250 cap). Based on my exact current Holy gear, what should I buy from Pix Xizzix next—or should I hold Reals—and why?`,
    enchants: `Audit every slot marked [NO ENCHANT] or weak enchant on my Holy set using ONLY WoW: Forever Phase 1 available enchants (Neck Healing Power, Weapon Insight, Off-Hand Wisdom, Boots Speed, Gloves Minor Haste/Mystic Rugged Kit, Bracer Healing, Chest Greater Stats, Libram of Voracity). Flag any quick profession or raid-prep fixes too.`,
    shadow: `Review my Shadow off-spec loadout specifically: calculate my current Spell Hit Rating toward the 70 Hit Rating (7%) gear cap, highlight the easiest/cheapest Shadow upgrades, and note crossover pieces I can share with Holy.`
  };

  const prompt = [
    buildForeverRulesAnchor(),
    ``,
    `**Character:** ${c.name || "Alliance Priest"} | ${c.raceClass || "Gnome Priest (Level 60)"}`,
    `**Professions:** ${c.profs || "300 Herbalism / 299 Alchemy"}`,
    `**Currencies:** ${c.reals || 0} Tarnished Undermine Reals | ${c.gold || 0}g available`,
    `**Talents / Spec:** ${c.talents || "Holy Main Spec / Shadow Off-Spec"}`,
    ``,
    formatLoadoutRich("Holy (Main Spec)", holyMap),
    (selectedReviewPreset === "shadow" || Object.keys(shadowMap).length > 0) ? `\n${formatLoadoutRich("Shadow (Off-Spec)", shadowMap)}` : "",
    uniqueBags.length ? `\n**Unique Bag Swaps (excluding Shadow set):** ${uniqueBags.join(", ")}` : "",
    ``,
    `**Task:** ${presetInstructions[selectedReviewPreset] || presetInstructions.roadmap}`,
    customQ ? `**Extra Constraint / Question:** ${customQ}` : "",
    buildRouteJsonInstruction(selectedReviewPreset === "shadow" ? "shadow" : (c.activeLoadout === "shadow" ? "shadow" : "holy"))
  ].filter(Boolean).join("\n");

  sendContextToGemini(prompt, "Resolved Gear Review");
}

async function askGeminiAboutCurrentPage() {
  const ctx = await window.wowHub.getPageContext();
  if (!ctx || !ctx.url) {
    showToast("Open a guide or MythicSim page first to ask Gemini about it.");
    return;
  }
  const isSim = /mythicsim\.com/i.test(ctx.url);
  const isWowSite = /wowhead\.com|mythicsim\.com|zockify\.com|timesaver\.gg|method\.gg|mobalytics\.gg|foreverchanges\.pro/i.test(ctx.url);
  const c = state.character || {};
  const isSelection = ctx.mode === "selection";

  if (isWowSite) {
    const needsResolve = ["holy", "shadow", "fr"].some(lk =>
      Object.values((c.loadouts && c.loadouts[lk]) || {}).some(it =>
        it && it.id && (
          !it.name ||
          /^Item #\d+$/i.test(it.name) ||
          (it.enchant && /^Enchant\s*#\d+$/i.test(it.enchant))
        )
      )
    );
    if (needsResolve) {
      await resolveAllCharacterItems(true);
    }
  }

  const detectedSimSpec = /shadow/i.test(ctx.title + " " + (ctx.snippet || "").slice(0, 300))
    ? "shadow"
    : (c.activeLoadout === "shadow" ? "shadow" : "holy");

  const enchAuditBlock = isSim ? buildCurrentEnchantsAuditBlock(detectedSimSpec) : "";

  const lead = isSim
    ? `I just ran a MythicSim simulation / Droptimizer for my ${c.raceClass || "Alliance Priest (Level 60)"} (${c.profs || "300 Herbalism / Alchemy"}, ${c.reals || 0} Undermine Reals, ${c.gold || 0}g). Using the ranked upgrades below AND my Current Equipped Enchants Audit:\n1. Group the best realistic gear upgrades into my fastest dungeon, quest, and Pix Xizzix farming route (flag any items marked Classic data that may not exist in Forever).\n2. Audit my missing or upgradeable enchants using verified WoW: Forever Phase 1 enchants—tell me which enchants to apply right now on keeper slots vs. hold until a top Droptimizer drop lands, and include them as "category": "Enchant" steps in the wowhub-route JSON block:`
    : isSelection
    ? `Analyze this highlighted excerpt from a WoW: Forever page for my ${c.raceClass || "Alliance Holy Priest"}:`
    : `I'm reading this WoW: Forever page inside my companion app. Summarize the most actionable takeaways for my ${c.raceClass || "Alliance Holy Priest"} (plus any Shadow crossover or gold-saving tips):`;

  const pixNote = isSim
    ? (ctx.pixCount > 0 ? ` · ${ctx.pixCount} Pix Xizzix · +Enchants` : ` · +Enchants`)
    : "";

  const label = isSelection
    ? "Highlighted Selection"
    : isSim
    ? `MythicSim (${ctx.charCount || 0} chars${pixNote})`
    : `Page Context (${ctx.charCount || 0} chars)`;

  const prompt = [
    isWowSite ? buildForeverRulesAnchor() : "",
    enchAuditBlock,
    lead,
    ``,
    `**Page Title:** ${ctx.title}`,
    `**URL:** ${ctx.url}`,
    ctx.snippet ? `\n**${isSelection ? "Selected Text" : isSim ? "Extracted Sim Results" : "Visible Page Content"}:**\n${ctx.snippet}` : "",
    isSim ? buildRouteJsonInstruction(detectedSimSpec, true) : ""
  ].filter(x => x !== null && x !== "").join("\n");

  sendContextToGemini(prompt, label);
}

function askGeminiForBoss(raidName, bossName, notes) {
  const noteLine = notes ? `\nMy guild/personal notes: ${notes}` : "";
  const prompt = [
    `Search the latest WoW: Forever (December 2026) raid logs, hotfixes, and boss guides for **${bossName}** in **${raidName}**.`,
    `Give me a concise **Alliance Holy Priest** cheat sheet covering:`,
    `1. Hardest-hitting mechanics & when to burst/AoE heal`,
    `2. Dispels (Magic/Disease), Fear Ward timings, and positioning traps`,
    `3. Mana pacing & cooldown timing + any newly discovered tech or hotfixes.${noteLine}`
  ].join("\n");
  sendContextToGemini(prompt, `${bossName} Tech`);
}

function askGeminiRaidAudit() {
  const ownedFr = (state.frItems || []).filter(r => r.have);
  const unbuffed = ownedFr.reduce((s, r) => s + (Number(r.fr) || 0), 0);
  const buffed = unbuffed + 60;
  const stockedNames = [];
  CONSUME_BUCKETS.forEach(b => b.items.forEach(it => { if (state.consumeChecked[it.id]) stockedNames.push(it.name); }));

  const prompt = [
    buildForeverRulesAnchor(),
    ``,
    `Audit my WoW: Forever Phase 1 Raid Prep for Alliance Holy Priest:`,
    `- **Onyxia FR:** ${unbuffed} Unbuffed / ${buffed} Buffed (+60 Paladin Aura)`,
    `- **FR Pieces Ready:** ${ownedFr.length ? ownedFr.map(r => `${r.item} (+${r.fr})`).join(", ") : "None checked yet"}`,
    `- **Consumables Stocked:** ${stockedNames.length ? stockedNames.join(", ") : "None checked yet"}`,
    `Am I missing anything critical or wasting gold on overlapping consumables?`
  ].join("\n");
  sendContextToGemini(prompt, "Raid Prep Audit");
}

function launchMythicSimWithCopy() {
  const autoJson = buildAutoMsimJsonFromActiveLoadout();
  const payload = autoJson || state.character.lastMsimRaw || "";
  if (payload) {
    window.wowHub.copyText(payload);
    openSite("https://mythicsim.com/wow-forever/sim", "site_ms");
    const gearSel = document.getElementById("simGearSetSelect");
    const talSel = document.getElementById("simTalentSpecSelect");
    const gLbl = getLoadoutDisplayName((gearSel && gearSel.value) || state.character.activeLoadout);
    const tLbl = (talSel && talSel.options && talSel.selectedIndex >= 0) ? talSel.options[talSel.selectedIndex].textContent : "";
    showToast(`📋 Auto-copied ${gLbl} (${tLbl}) for MythicSim! Hit Ctrl+V → Droptimizer!`);
  } else {
    openSite("https://mythicsim.com/wow-forever/sim", "site_ms");
    showToast("Opened MythicSim! Log in & /reload with WoWForeverHubSync v2.1 for zero-manual auto-copy.");
  }
}

/* ============================================================================
   TRANSMUTE COOLDOWN TRACKER
   ============================================================================ */
const WOW_UINT32_MS = 4294967296;

function sanitizeReadyAtMs(readyAtMs, maxHours) {
  let ts = Number(readyAtMs) || 0;
  if (!ts) return 0;
  const now = Date.now();
  const maxMs = maxHours * 3600000;
  if (ts - now > maxMs && ts - now > (WOW_UINT32_MS - 72 * 3600000)) {
    ts -= WOW_UINT32_MS;
  }
  if (ts <= now || ts - now > maxMs) return 0;
  return ts;
}

function startGreaterXmute(label, hours) {
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  state.transmutes.greaterReadyAt = Date.now() + hours * 3600000;
  state.transmutes.greaterType = label;
  xmuteAlerted.greater = false;
  updateTransmuteUI();
  scheduleSave();
  showToast(`⚗️ Started ${hours}h cooldown for ${label}!`);
}

function startLesserXmute() {
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  state.transmutes.lesserReadyAt = Date.now() + 3600000;
  xmuteAlerted.lesser = false;
  updateTransmuteUI();
  scheduleSave();
  showToast("⚗️ Started 1h Lesser Transmute cooldown!");
}

function openCustomXmuteModal() {
  const xm = state.transmutes || {};
  const remMs = Math.max(0, (xm.greaterReadyAt || 0) - Date.now());
  const h = remMs > 0 ? Math.floor(remMs / 3600000) : 24;
  const m = remMs > 0 ? Math.floor((remMs % 3600000) / 60000) : 0;
  document.getElementById("xmuteHoursInput").value = h;
  document.getElementById("xmuteMinsInput").value = m;
  if (xm.greaterType) {
    const sel = document.getElementById("xmuteTypeSelect");
    for (const opt of sel.options) {
      if (opt.value === xm.greaterType) sel.value = opt.value;
    }
  }
  openModal("xmuteModal");
}

function saveCustomXmute(e) {
  e.preventDefault();
  const type = document.getElementById("xmuteTypeSelect").value;
  const hrs = Math.max(0, parseInt(document.getElementById("xmuteHoursInput").value, 10) || 0);
  const mins = Math.max(0, Math.min(59, parseInt(document.getElementById("xmuteMinsInput").value, 10) || 0));
  const totalMs = (hrs * 3600 + mins * 60) * 1000;
  if (totalMs <= 0) {
    showToast("Enter at least 1 minute remaining (or click Reset for Ready).");
    return;
  }
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  if (type === "Lesser Transmute") {
    state.transmutes.lesserReadyAt = Date.now() + totalMs;
    xmuteAlerted.lesser = false;
  } else {
    state.transmutes.greaterReadyAt = Date.now() + totalMs;
    state.transmutes.greaterType = type;
    xmuteAlerted.greater = false;
  }
  closeAllModals();
  updateTransmuteUI();
  scheduleSave();
  showToast(`⏱ Set ${type} cooldown to ${hrs}h ${mins}m remaining!`);
}


/* ============================================================================
   MULTI-CHARACTER ROSTER & ALT LEVELING ENGINE (v1.8.0)
   ============================================================================ */
const PER_CHAR_KEYS = [
  "character", "transmutes", "upgradeRoutes", "bossKills", "bossNotes",
  "watchersRep", "professions", "frItems", "altMeta"
];

const ALT_PREP_ITEMS = [
  { id: "wellRested", title: "Legacy: Well Rested (5/5)", desc: "+20% rested XP gain rate and raises cap from 150% to 180%." },
  { id: "talented", title: "Legacy: Talented (5/5)", desc: "Unlocks key spec talents 5 levels earlier (capstone talent at Lv 35!)." },
  { id: "sleepingBag", title: "Cozy Sleeping Bag (+3% XP)", desc: "Quick quest chain for stackable +3% XP buff + rested trickle." },
  { id: "campTent", title: "Camp Tent (LW 20)", desc: "Top up rested XP at campfires anywhere in the world." },
  { id: "xpFood", title: "Crafted +5% Mob XP Food", desc: "Stock stackable WoW: Forever leveling food before dungeon/quest grinds." },
  { id: "bagsGold", title: "Starter Bags, Wand/Weapon & Gold", desc: "Mail 14-16 slot bags, leveling wand/weapon upgrades & starter profession kits from main." }
];

function createFreshCharRecord(name = "New Alt", className = "Priest", level = 1, goalLevel = 60, profs = "") {
  const def = defaultState();
  const isPriest = /priest/i.test(className || "");
  return {
    character: {
      ...def.character,
      name,
      raceClass: `${className || "Adventurer"} (Level ${level || 1})`,
      profs: profs || "",
      talents: isPriest ? "Holy Main Spec / Shadow Off-Spec" : "Primary Spec / Off-Spec"
    },
    transmutes: { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 },
    upgradeRoutes: def.upgradeRoutes,
    bossKills: {},
    bossNotes: {},
    watchersRep: def.watchersRep,
    professions: { known: {}, wishlist: {}, recipeIds: {} },
    frItems: JSON.parse(JSON.stringify(DEFAULT_FR_ITEMS)),
    altMeta: {
      ...def.altMeta,
      className: className || "Priest",
      level: Number(level) || 1,
      goalLevel: Number(goalLevel) || 60
    }
  };
}

function normalizeCharKey(rawKey, fallbackName) {
  const clean = String(rawKey || fallbackName || "Stunna").trim();
  return clean || "Stunna";
}

function findMatchingRosterKey(incomingKey, incomingName) {
  const chars = (state && state.characters) || {};
  if (incomingKey && chars[incomingKey]) return incomingKey;
  const lowName = String(incomingName || "").trim().toLowerCase();
  if (!lowName) return incomingKey || state.activeCharKey || "Stunna";
  for (const k of Object.keys(chars)) {
    const rec = chars[k];
    const recName = ((rec && rec.character && rec.character.name) || "").trim().toLowerCase();
    const kShort = k.includes("-") ? k.split("-").slice(1).join("-").toLowerCase() : k.toLowerCase();
    if (recName === lowName || kShort === lowName || k.toLowerCase() === lowName) {
      return k;
    }
  }
  return incomingKey || incomingName || "Stunna";
}

function ensureMultiCharMigration() {
  if (!state.characters || typeof state.characters !== "object") state.characters = {};
  if (!state.altMeta || typeof state.altMeta !== "object") state.altMeta = defaultState().altMeta;

  const keys = Object.keys(state.characters);
  if (keys.length === 0) {
    const baseName = (state.character && state.character.name && state.character.name.trim()) || "Stunna";
    const key = normalizeCharKey(state.activeCharKey, baseName);
    state.activeCharKey = key;
    if (!state.character.name) state.character.name = baseName;
    snapshotActiveCharToRoster();
  } else {
    if (!state.activeCharKey || !state.characters[state.activeCharKey]) {
      state.activeCharKey = keys[0];
    }
    loadActiveCharFromRoster();
  }
}

function snapshotActiveCharToRoster() {
  if (!state.characters) state.characters = {};
  if (!state.activeCharKey) {
    state.activeCharKey = normalizeCharKey((state.character && state.character.name) || "Stunna");
  }
  const snap = {};
  PER_CHAR_KEYS.forEach(k => {
    snap[k] = state[k] !== undefined ? JSON.parse(JSON.stringify(state[k])) : defaultState()[k];
  });
  state.characters[state.activeCharKey] = snap;
}

function loadActiveCharFromRoster() {
  if (!state.characters || !state.activeCharKey || !state.characters[state.activeCharKey]) return;
  const src = state.characters[state.activeCharKey];
  const def = defaultState();
  PER_CHAR_KEYS.forEach(k => {
    if (src[k] !== undefined) {
      state[k] = JSON.parse(JSON.stringify(src[k]));
    } else {
      state[k] = JSON.parse(JSON.stringify(def[k]));
    }
  });
  if (!state.altMeta) state.altMeta = JSON.parse(JSON.stringify(def.altMeta));
  if (!state.altMeta.cooldowns) state.altMeta.cooldowns = { saltShakerReadyAt: 0, moonclothReadyAt: 0 };
  if (!state.altMeta.prepChecklist) state.altMeta.prepChecklist = { ...def.altMeta.prepChecklist };
}

function updateDynamicSpecLabels() {
  const cls = ((state.altMeta && state.altMeta.className) || (state.character && state.character.raceClass) || "Priest");
  const isPriest = /priest/i.test(cls);
  const lh = document.getElementById("loadout-holy");
  const ls = document.getElementById("loadout-shadow");
  const rh = document.getElementById("routeSpec-holy");
  const rs = document.getElementById("routeSpec-shadow");
  if (lh) lh.textContent = isPriest ? "Holy (Main Spec)" : "Primary Spec";
  if (ls) ls.textContent = isPriest ? "Shadow (Off-Spec)" : "Off-Spec";
  if (rh) rh.textContent = isPriest ? "Holy Route" : "Primary Route";
  if (rs) rs.textContent = isPriest ? "Shadow Route" : "Off-Spec Route";
}

function renderCharSwitcher() {
  const sel = document.getElementById("sidebarCharSelect");
  const lvlTag = document.getElementById("charSwitcherLvlTag");
  const badge = document.getElementById("badge-roster");
  if (!sel) return;
  snapshotActiveCharToRoster();
  const keys = Object.keys(state.characters || {});
  if (badge) badge.textContent = String(keys.length);

  sel.innerHTML = keys.map(k => {
    const rec = state.characters[k] || {};
    const nm = (rec.character && rec.character.name) || k;
    const am = rec.altMeta || {};
    const lvl = am.level || 60;
    const cls = am.className || "Priest";
    return `<option value="${esc(k)}" ${k === state.activeCharKey ? "selected" : ""}>${esc(nm)} · ${lvl} ${esc(cls)}</option>`;
  }).join("");

  const curMeta = state.altMeta || {};
  if (lvlTag) lvlTag.textContent = `Lv ${curMeta.level || 60}`;
  updateDynamicSpecLabels();
}

function switchCharacter(charKey) {
  if (!charKey || !state.characters || !state.characters[charKey]) return;
  if (charKey === state.activeCharKey) return;
  snapshotActiveCharToRoster();
  state.activeCharKey = charKey;
  loadActiveCharFromRoster();
  renderCharSwitcher();
  renderCharacter();
  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  renderRaidBosses();
  renderRaidPrepSubtab();
  renderProfessionsTab();
  renderRosterTab();
  updateResetTimers();
  scheduleSave();
  const nm = (state.character && state.character.name) || charKey;
  showToast(`🧙 Switched active character to ${nm}!`);
}

function openAddAltModal() {
  document.getElementById("altNameInput").value = "";
  document.getElementById("altClassInput").value = "Mage";
  document.getElementById("altLevelInput").value = 1;
  document.getElementById("altGoalInput").value = "60";
  document.getElementById("altProfsInput").value = "";
  openModal("addAltModal");
}

function saveNewAlt(e) {
  e.preventDefault();
  const name = document.getElementById("altNameInput").value.trim();
  if (!name) return;
  const cls = document.getElementById("altClassInput").value;
  const lvl = Math.max(1, Math.min(60, parseInt(document.getElementById("altLevelInput").value, 10) || 1));
  const goal = parseInt(document.getElementById("altGoalInput").value, 10) || 60;
  const profs = document.getElementById("altProfsInput").value.trim();

  snapshotActiveCharToRoster();
  const key = normalizeCharKey(name);
  if (state.characters[key]) {
    showToast(`"${name}" is already in your roster — switching to them!`);
    closeAllModals();
    switchCharacter(key);
    return;
  }
  state.characters[key] = createFreshCharRecord(name, cls, lvl, goal, profs);
  closeAllModals();
  switchCharacter(key);
  showToast(`✨ Added ${name} (Lv ${lvl} ${cls}) to your Roster!`);
}

function deleteRosterChar(charKey) {
  const keys = Object.keys(state.characters || {});
  if (keys.length <= 1) {
    showToast("You need at least one character in your roster.");
    return;
  }
  const rec = state.characters[charKey];
  const nm = (rec && rec.character && rec.character.name) || charKey;
  delete state.characters[charKey];
  if (state.activeCharKey === charKey) {
    state.activeCharKey = Object.keys(state.characters)[0];
    loadActiveCharFromRoster();
  }
  renderCharSwitcher();
  renderCharacter();
  renderUpgradeRoute();
  renderRaidBosses();
  renderProfessionsTab();
  renderRosterTab();
  updateResetTimers();
  scheduleSave();
  showToast(`Removed ${nm} from Roster.`);
}

function computeProjectedRested(altMeta) {
  const am = altMeta || {};
  const level = Number(am.level) || 60;
  if (level >= 60) return { xpPct: 100, restedPct: 0, capPct: 150, nearCap: false };

  const xpMax = Number(am.xpMax) || 0;
  const xp = Number(am.xp) || 0;
  const xpPct = xpMax > 0 ? Math.min(100, Math.round((xp / xpMax) * 100)) : 0;

  const wrRank = Math.max(0, Math.min(5, parseInt(am.wellRestedRank, 10) || 0));
  const capPct = 150 + wrRank * 6; // 150% base -> 180% at 5/5 Well Rested
  const baseRestedPct = xpMax > 0 ? (Number(am.restedXp || 0) / xpMax) * 100 : 0;

  let addedPct = 0;
  if (am.lastSeen && am.lastSeen > 0) {
    const elapsedHrs = Math.max(0, (Date.now() - am.lastSeen * 1000) / 3600000);
    // 5% per 8h in inn/city, 1.25% per 8h outside; Well Rested boosts rate by +4% per rank (+20% at 5/5)
    const ratePerHr = (am.isResting ? (5 / 8) : (1.25 / 8)) * (1 + wrRank * 0.04);
    addedPct = elapsedHrs * ratePerHr;
  }

  const projected = Math.min(capPct, Math.round(baseRestedPct + addedPct));
  return {
    xpPct,
    restedPct: projected,
    capPct,
    nearCap: projected >= (capPct - 15)
  };
}

function getCharCooldownSummary(rec) {
  const now = Date.now();
  const list = [];
  const xm = (rec && rec.transmutes) || {};
  const profStr = ((rec && rec.character && rec.character.profs) || "").toLowerCase();
  const hasAlch = /alchem/i.test(profStr) || xm.greaterReadyAt > 0 || Object.keys((rec && rec.professions && rec.professions.known) || {}).length > 0;
  if (hasAlch) {
    const diff = (xm.greaterReadyAt || 0) - now;
    list.push({ label: "Xmute", ready: diff <= 0, remMs: Math.max(0, diff), detail: xm.greaterType || "Greater" });
  }
  const cds = (rec && rec.altMeta && rec.altMeta.cooldowns) || {};
  if (/leather/i.test(profStr) || cds.saltShakerReadyAt > 0) {
    const diff = (cds.saltShakerReadyAt || 0) - now;
    list.push({ label: "Salt", ready: diff <= 0, remMs: Math.max(0, diff), detail: "Salt Shaker" });
  }
  if (/tailor/i.test(profStr) || cds.moonclothReadyAt > 0) {
    const diff = (cds.moonclothReadyAt || 0) - now;
    list.push({ label: "Mooncloth", ready: diff <= 0, remMs: Math.max(0, diff), detail: "Mooncloth" });
  }
  return list;
}

function updateAccountCooldownChip() {
  const chipBtn = document.getElementById("xmuteChipBtn");
  const chipTxt = document.getElementById("xmuteChipText");
  if (!chipBtn || !chipTxt) return;

  snapshotActiveCharToRoster();
  let readyCount = 0;
  let soonestMs = Infinity;
  const readyLabels = [];

  Object.entries(state.characters || {}).forEach(([k, rec]) => {
    const nm = (rec && rec.character && rec.character.name) || k;
    getCharCooldownSummary(rec).forEach(cd => {
      if (cd.ready) {
        readyCount++;
        readyLabels.push(`${nm}: ${cd.label}`);
      } else if (cd.remMs > 0 && cd.remMs < soonestMs) {
        soonestMs = cd.remMs;
      }
    });
  });

  if (readyCount > 0) {
    chipBtn.classList.add("live");
    chipBtn.classList.remove("gold");
    chipTxt.textContent = readyCount === 1 ? "Ready" : `${readyCount} Ready`;
    chipBtn.title = `Ready Now: ${readyLabels.join(" · ")} (click to open)`;
  } else if (soonestMs < Infinity) {
    chipBtn.classList.remove("live");
    chipBtn.classList.add("gold");
    chipTxt.textContent = formatDiff(soonestMs);
    chipBtn.title = "Next profession cooldown ready across your roster";
  } else {
    chipBtn.classList.remove("live", "gold");
    chipTxt.textContent = "None";
  }
}

function setActiveAltWellRested(rank) {
  if (!state.altMeta) state.altMeta = defaultState().altMeta;
  state.altMeta.wellRestedRank = Math.max(0, Math.min(5, parseInt(rank, 10) || 0));
  if (state.altMeta.wellRestedRank >= 5 && state.altMeta.prepChecklist) {
    state.altMeta.prepChecklist.wellRested = true;
  }
  snapshotActiveCharToRoster();
  renderRosterTab();
  scheduleSave();
}

function setActiveAltGoalLevel(goal) {
  if (!state.altMeta) state.altMeta = defaultState().altMeta;
  state.altMeta.goalLevel = parseInt(goal, 10) || 60;
  snapshotActiveCharToRoster();
  renderRosterTab();
  scheduleSave();
}

function toggleAltPrepCheck(id, val) {
  if (!state.altMeta) state.altMeta = defaultState().altMeta;
  if (!state.altMeta.prepChecklist) state.altMeta.prepChecklist = {};
  state.altMeta.prepChecklist[id] = val;
  if (id === "wellRested" && val && (state.altMeta.wellRestedRank || 0) < 5) {
    state.altMeta.wellRestedRank = 5;
  }
  snapshotActiveCharToRoster();
  renderRosterTab();
  scheduleSave();
}

function renderRosterTab() {
  snapshotActiveCharToRoster();
  const chars = state.characters || {};
  const entries = Object.entries(chars);

  let totalGold = 0;
  let totalReals = 0;
  let totalReadyCds = 0;
  let restedAlerts = 0;

  const rowsHtml = entries.map(([k, rec]) => {
    const c = rec.character || {};
    const am = rec.altMeta || {};
    const nm = c.name || k;
    const lvl = Number(am.level) || 60;
    const goal = Number(am.goalLevel) || 60;
    const cls = am.className || "Priest";
    const gold = Number(c.gold) || 0;
    const reals = Number(c.reals) || 0;
    totalGold += gold;
    totalReals += reals;

    const rest = computeProjectedRested(am);
    if (lvl < 60 && rest.nearCap) restedAlerts++;

    const cds = getCharCooldownSummary(rec);
    cds.forEach(cd => { if (cd.ready) totalReadyCds++; });

    const isActive = k === state.activeCharKey;
    const seenStr = am.lastSeen
      ? new Date(am.lastSeen * 1000).toLocaleDateString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
      : "Manual";

    let xpColHtml = `<span class="tag green">Max Level (60)</span>`;
    if (lvl < 60) {
      const restBarW = Math.min(100, Math.round((rest.restedPct / rest.capPct) * 100));
      xpColHtml = `
        <div class="xp-bar-wrap">
          <div style="display:flex;justify-content:space-between;font-size:11px;">
            <span style="color:#cbd5e1;">XP: <strong>${rest.xpPct}%</strong></span>
            <span style="color:${rest.nearCap ? "var(--gold)" : "var(--accent)"};font-weight:700;">
              ${rest.restedPct}% / ${rest.capPct}% Rested ${rest.nearCap ? "⚠" : ""}
            </span>
          </div>
          <div class="xp-bar-track" title="Purple = Current Level XP · Blue = Projected Rested Bar">
            <div class="xp-bar-rested" style="width:${restBarW}%;"></div>
            <div class="xp-bar-fill" style="width:${rest.xpPct}%;"></div>
          </div>
          <div style="font-size:10.5px;color:var(--muted);">
            ${am.isResting ? "🏨 Resting (Inn/City)" : "🌲 Outside (Slow rest)"} · Synced ${esc(seenStr)}
          </div>
        </div>
      `;
    }

    const cdsHtml = cds.length
      ? `<div class="cd-chip-list">${cds.map(cd =>
          `<span class="tag ${cd.ready ? "green" : "holy"}" title="${esc(cd.detail)}">${esc(cd.label)}: ${cd.ready ? "Ready" : formatDiff(cd.remMs)}</span>`
        ).join("")}</div>`
      : `<span style="color:var(--muted);font-size:11.5px;">—</span>`;

    return `
      <tr class="${isActive ? "roster-active-row" : ""}">
        <td>
          <strong style="color:#fff;">${esc(nm)}</strong>
          ${isActive ? `<span class="tag accent" style="margin-left:5px;">Active</span>` : ""}
          <div style="font-size:11px;color:var(--muted);">${esc(cls)}${am.realm ? ` · ${esc(am.realm)}` : ""}${am.zone ? ` · 📍 ${esc(am.zone)}` : ""}</div>
        </td>
        <td style="white-space:nowrap;">
          <strong style="color:var(--gold);font-size:14px;">Lv ${lvl}</strong>
          <div style="font-size:10.5px;color:var(--muted);">Goal: Lv ${goal}</div>
        </td>
        <td>${xpColHtml}</td>
        <td style="white-space:nowrap;">
          <strong style="color:var(--gold);">${gold.toLocaleString()}g</strong>
          <div style="font-size:11px;color:var(--accent);">${reals} Reals</div>
        </td>
        <td>${cdsHtml}</td>
        <td style="text-align:right;white-space:nowrap;">
          ${isActive ? `<span class="tag green">Viewing</span>` : `<button class="mini-btn accent" onclick="switchCharacter('${esc(k)}')">Switch</button>`}
          ${entries.length > 1 ? ` <button class="mini-btn danger" onclick="deleteRosterChar('${esc(k)}')" title="Remove character from roster">×</button>` : ""}
        </td>
      </tr>
    `;
  }).join("");

  const tbody = document.getElementById("rosterTableBody");
  if (tbody) tbody.innerHTML = rowsHtml;

  const gEl = document.getElementById("rosterTotalGold");
  if (gEl) gEl.textContent = `${totalGold.toLocaleString()}g`;
  const cEl = document.getElementById("rosterCharCountSub");
  if (cEl) cEl.textContent = `${entries.length} character${entries.length === 1 ? "" : "s"} tracked`;
  const rEl = document.getElementById("rosterTotalReals");
  if (rEl) rEl.textContent = String(totalReals);
  const cdEl = document.getElementById("rosterReadyCds");
  if (cdEl) cdEl.textContent = String(totalReadyCds);
  const raEl = document.getElementById("rosterRestedAlert");
  if (raEl) raEl.textContent = String(restedAlerts);

  // Render active character's Alt Leveling Prep Checklist
  const curName = (state.character && state.character.name) || state.activeCharKey || "Character";
  const pLbl = document.getElementById("prepCharNameLabel");
  if (pLbl) pLbl.textContent = curName;
  const wrSel = document.getElementById("altWellRestedSelect");
  if (wrSel) wrSel.value = String((state.altMeta && state.altMeta.wellRestedRank) || 0);
  const glSel = document.getElementById("altGoalLevelSelect");
  if (glSel) glSel.value = String((state.altMeta && state.altMeta.goalLevel) || 60);

  const prepState = (state.altMeta && state.altMeta.prepChecklist) || {};
  const prepMount = document.getElementById("altPrepChecklistMount");
  if (prepMount) {
    prepMount.innerHTML = ALT_PREP_ITEMS.map(it => {
      const checked = !!prepState[it.id];
      return `
        <label class="prep-item ${checked ? "checked" : ""}">
          <input type="checkbox" ${checked ? "checked" : ""} onchange="toggleAltPrepCheck('${it.id}', this.checked)" />
          <div>
            <strong>${esc(it.title)}</strong>
            <span>${esc(it.desc)}</span>
          </div>
        </label>
      `;
    }).join("");
  }

  renderCharSwitcher();
  updateAccountCooldownChip();
}

function mergeSingleSyncCharIntoRecord(rec, data) {
  if (!rec || !data) return { recipeHits: 0, raidHits: 0 };
  if (!rec.character) rec.character = defaultState().character;
  if (!rec.transmutes) rec.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  if (!rec.altMeta) rec.altMeta = defaultState().altMeta;
  if (!rec.altMeta.cooldowns) rec.altMeta.cooldowns = { saltShakerReadyAt: 0, moonclothReadyAt: 0 };

  if (data.charName) rec.character.name = data.charName;
  if (data.realm) rec.altMeta.realm = data.realm;
  if (data.race) rec.altMeta.race = data.race;
  if (typeof data.talents === "string" && data.talents.includes("-")) {
    rec.character.talents = `Talents: ${data.talents}`;
  }
  if (Array.isArray(data.talentSpecs) && data.talentSpecs.length > 0) {
    const byKind = new Map();
    (Array.isArray(rec.character.talentSpecs) ? rec.character.talentSpecs : []).forEach(sp => {
      if (sp && sp.talents && sp.talents.includes("-")) {
        const k = inferPriestSpecFromTalentString(sp.talents, sp.label).toLowerCase();
        byKind.set(k, { group: sp.group || (k === "shadow" ? 2 : 1), label: k === "shadow" ? "Shadow" : "Holy", talents: sp.talents.trim() });
      }
    });
    data.talentSpecs.forEach(sp => {
      if (sp && sp.talents && sp.talents.includes("-")) {
        const k = inferPriestSpecFromTalentString(sp.talents, sp.label).toLowerCase();
        byKind.set(k, { group: k === "shadow" ? 2 : 1, label: k === "shadow" ? "Shadow" : "Holy", talents: sp.talents.trim() });
      }
    });
    const merged = [];
    if (byKind.has("holy")) merged.push(byKind.get("holy"));
    if (byKind.has("shadow")) merged.push(byKind.get("shadow"));
    byKind.forEach((v, k) => { if (k !== "holy" && k !== "shadow") merged.push(v); });
    if (merged.length > 0) rec.character.talentSpecs = merged;
    rec.character.activeTalentGroup = Number(data.activeTalentGroup) || 1;
  }
  if (data.className) {
    rec.altMeta.className = data.className;
    if (data.level) {
      rec.character.raceClass = `${data.race ? data.race + " " : ""}${data.className} (Level ${data.level})`;
    }
  }
  if (typeof data.level === "number" && data.level > 0) rec.altMeta.level = data.level;
  if (typeof data.xp === "number" && data.xp >= 0) rec.altMeta.xp = data.xp;
  if (typeof data.xpMax === "number" && data.xpMax >= 0) rec.altMeta.xpMax = data.xpMax;
  if (typeof data.restedXp === "number" && data.restedXp >= 0) rec.altMeta.restedXp = data.restedXp;
  if (typeof data.isResting === "boolean") rec.altMeta.isResting = data.isResting;
  if (typeof data.zone === "string" && data.zone) rec.altMeta.zone = data.zone;
  if (typeof data.timestamp === "number" && data.timestamp > 0) rec.altMeta.lastSeen = data.timestamp;

  if (typeof data.gold === "number" && data.gold >= 0) {
    if (data.gold > 0 || data.goldVerified === true || !rec.character.gold) {
      rec.character.gold = data.gold;
    }
  }
  if (typeof data.reals === "number" && data.reals >= 0) {
    if (data.reals > 0 || data.realsVerified === true || !rec.character.reals) {
      rec.character.reals = Math.min(250, data.reals);
    }
  }

  const gReadyMs = sanitizeReadyAtMs(data.greaterReadyAt ? Number(data.greaterReadyAt) * 1000 : 0, 50);
  const lReadyMs = sanitizeReadyAtMs(data.lesserReadyAt ? Number(data.lesserReadyAt) * 1000 : 0, 3);
  const sReadyMs = sanitizeReadyAtMs(data.saltShakerReadyAt ? Number(data.saltShakerReadyAt) * 1000 : 0, 76);
  const mReadyMs = sanitizeReadyAtMs(data.moonclothReadyAt ? Number(data.moonclothReadyAt) * 1000 : 0, 100);

  rec.transmutes.greaterReadyAt = gReadyMs > Date.now() ? gReadyMs : 0;
  rec.transmutes.greaterType = gReadyMs > Date.now() ? (data.greaterType || "Greater Transmute") : "";
  rec.transmutes.lesserReadyAt = lReadyMs > Date.now() ? lReadyMs : 0;
  rec.altMeta.cooldowns.saltShakerReadyAt = sReadyMs > Date.now() ? sReadyMs : 0;
  rec.altMeta.cooldowns.moonclothReadyAt = mReadyMs > Date.now() ? mReadyMs : 0;

  let recipeHits = 0;
  if (Array.isArray(data.knownRecipes) && data.knownRecipes.length) {
    if (!rec.professions) rec.professions = { known: {}, wishlist: {}, recipeIds: {} };
    if (!rec.professions.known) rec.professions.known = {};
    const incomingSet = new Set(data.knownRecipes.map(r => normalizeRecipeKey(r)));
    ALCHEMY_RECIPES.forEach(ar => {
      if (incomingSet.has(normalizeRecipeKey(ar.name))) {
        if (!rec.professions.known[ar.id]) recipeHits++;
        rec.professions.known[ar.id] = true;
      }
    });
  }

  let raidHits = 0;
  if (Array.isArray(data.raidLockouts) && data.raidLockouts.length) {
    if (!rec.bossKills) rec.bossKills = {};
    data.raidLockouts.forEach(lk => {
      const rName = String(lk.name || "").toLowerCase();
      const killedList = (lk.bosses || []).map(b => String(b).toLowerCase());
      let targetRaid = null;
      if (rName.includes("barrow")) targetRaid = RAIDS.barrow;
      else if (rName.includes("hyjal")) targetRaid = RAIDS.hyjal;
      else if (rName.includes("onyxia")) targetRaid = RAIDS.onyxia;
      if (!targetRaid) return;

      if (targetRaid === RAIDS.onyxia && (lk.killed > 0 || killedList.length > 0)) {
        ["ony_p1", "ony_p2", "ony_p3"].forEach(id => {
          if (!rec.bossKills[id]) raidHits++;
          rec.bossKills[id] = true;
        });
        return;
      }

      targetRaid.bosses.forEach(b => {
        const cleanB = b.name.replace(/^\d+\.\s*/, "").toLowerCase();
        const hit = killedList.some(kb => kb.includes(cleanB) || cleanB.includes(kb));
        if (hit) {
          if (!rec.bossKills[b.id]) raidHits++;
          rec.bossKills[b.id] = true;
        }
      });
    });
  }


  // Sync Equipment Manager sets (keyed by persistent setId — safe to rename in-game!)
  if (!rec.character.loadouts) rec.character.loadouts = { holy: {}, shadow: {}, fr: {} };
  if (!rec.character.setMeta) rec.character.setMeta = {};

  function isWandOrRangedEntry(entry, resolvedCache) {
    if (!entry) return false;
    const nm = String(entry.name || (resolvedCache && resolvedCache.name) || "").toLowerCase();
    const st = ((entry.stats && entry.stats.length ? entry.stats : (resolvedCache && resolvedCache.stats)) || []).join(" ").toLowerCase();
    const sl = String((resolvedCache && resolvedCache.slot) || "").toLowerCase();
    if (/\bwand\b|ranged/i.test(sl)) return true;
    if (Number(entry.id) === 22408) return true;
    if (/\b(wand|rod of|baton)\b/i.test(nm)) return true;
    if (/damage per second/i.test(st) && !/weapon/i.test(nm)) return true;
    return false;
  }

  function buildGearMapFromSyncItems(itemsArr, prevMap) {
    const out = {};
    const strayWands = [];
    (itemsArr || []).forEach(it => {
      if (!it || !it.id) return;
      const slotId = mapSlotName(it.slot);
      if (!slotId) return;
      const old = prevMap && prevMap[slotId];
      const sameItem = old && Number(old.id) === Number(it.id);
      const enchId = it.enchant ? String(it.enchant) : (sameItem && old.enchantId ? String(old.enchantId) : "");
      const recObj = {
        id: Number(it.id),
        name: sameItem ? (old.name || "") : "",
        ilvl: sameItem ? (old.ilvl || null) : null,
        stats: sameItem ? (old.stats || []) : [],
        enchantId: enchId,
        enchant: (sameItem && old.enchant && (!enchId || String(old.enchantId || "") === enchId))
          ? old.enchant
          : (enchId ? `Enchant #${enchId}` : ""),
        notes: "Auto-synced from WoW"
      };
      // Guard: if a Wand/Ranged item was mis-indexed into Head or Off-Hand, move it to Ranged instead of polluting Head/Off-Hand!
      if ((slotId === "head" || slotId === "offhand") && isWandOrRangedEntry(recObj)) {
        strayWands.push(recObj);
        return;
      }
      out[slotId] = recObj;
    });
    if (strayWands.length && !out.ranged) {
      out.ranged = { ...strayWands[0], enchant: "", enchantId: "" };
    }
    if (out.head && isWandOrRangedEntry(out.head)) {
      if (!out.ranged) out.ranged = { ...out.head, enchant: "", enchantId: "" };
      delete out.head;
    }
    if (out.offhand && out.ranged && Number(out.offhand.id) === Number(out.ranged.id)) {
      delete out.offhand;
    } else if (out.offhand && isWandOrRangedEntry(out.offhand)) {
      delete out.offhand;
    }
    return out;
  }

  let gearUpdated = false;
  if (Array.isArray(data.equipmentSets) && data.equipmentSets.length > 0) {
    const seenSetKeys = new Set();
    data.equipmentSets.forEach(es => {
      if (!es || es.setId == null) return;
      const sk = `eqset_${es.setId}`;
      seenSetKeys.add(sk);
      const prevMeta = rec.character.setMeta[sk] || {};
      const role = prevMeta.role || inferRouteRoleFromSetName(es.name);
      rec.character.setMeta[sk] = {
        setId: Number(es.setId),
        name: es.name || prevMeta.name || `Set ${es.setId}`,
        isEquipped: !!es.isEquipped,
        role
      };
      const legacyFallbackMap = (role === "holy" || role === "shadow") ? rec.character.loadouts[role] : null;
      const prevSetMap = (rec.character.loadouts[sk] && Object.keys(rec.character.loadouts[sk]).length)
        ? rec.character.loadouts[sk]
        : (legacyFallbackMap || {});
      if (Array.isArray(es.items) && es.items.length > 0) {
        rec.character.loadouts[sk] = buildGearMapFromSyncItems(es.items, prevSetMap);
      } else if (es.isEquipped && Array.isArray(data.equipped) && data.equipped.length > 0) {
        rec.character.loadouts[sk] = buildGearMapFromSyncItems(data.equipped, prevSetMap);
      } else if (!rec.character.loadouts[sk] || Object.keys(rec.character.loadouts[sk]).length === 0) {
        if (legacyFallbackMap && Object.keys(legacyFallbackMap).length > 0) {
          rec.character.loadouts[sk] = JSON.parse(JSON.stringify(legacyFallbackMap));
        } else if (role === "holy" && Array.isArray(data.equipped) && data.equipped.length > 0) {
          rec.character.loadouts[sk] = buildGearMapFromSyncItems(data.equipped, prevSetMap);
        }
      }
      if (es.isEquipped && (!rec.character.activeLoadout || !rec.character.activeLoadout.startsWith("eqset_"))) {
        rec.character.activeLoadout = sk;
      }
      gearUpdated = true;
    });
    // Remove deleted Equipment Manager sets
    Object.keys(rec.character.setMeta).forEach(k => {
      if (k.startsWith("eqset_") && !seenSetKeys.has(k)) {
        delete rec.character.setMeta[k];
        delete rec.character.loadouts[k];
      }
    });
  } else if (Array.isArray(data.equipped) && data.equipped.length > 0) {
    // Fallback for leveling alts with no Equipment Manager sets: sync into Primary ("holy") loadout
    rec.character.loadouts.holy = buildGearMapFromSyncItems(data.equipped, rec.character.loadouts.holy);
    gearUpdated = true;
  }

  if (Array.isArray(data.bags)) {
    const prevBagById = new Map();
    (rec.character.bagItems || []).forEach(b => { if (b && b.id) prevBagById.set(Number(b.id), b); });
    rec.character.bagItems = data.bags
      .filter(b => b && b.id)
      .map(b => {
        const prev = prevBagById.get(Number(b.id));
        return {
          id: Number(b.id),
          name: (prev && prev.name) || "",
          ilvl: (prev && prev.ilvl) || null,
          stats: (prev && prev.stats) || []
        };
      });
  }

  return { recipeHits, raidHits, gearUpdated };
}

function applyWowHubSyncPayload(data, isAuto = false) {
  if (!data || typeof data !== "object") return false;
  snapshotActiveCharToRoster();

  const charEntries = (data.multiChar && data.characters && typeof data.characters === "object")
    ? Object.entries(data.characters)
    : [[data.charKey || data.charName || state.activeCharKey || "Stunna", data]];

  let syncedChars = 0;
  let totalRecipeHits = 0;
  let totalRaidHits = 0;

  charEntries.forEach(([rawKey, charData]) => {
    if (!charData || typeof charData !== "object") return;
    const matchedKey = findMatchingRosterKey(rawKey, charData.charName);
    if (!state.characters[matchedKey]) {
      state.characters[matchedKey] = createFreshCharRecord(
        charData.charName || matchedKey,
        charData.className || "Priest",
        charData.level || 1,
        (charData.level && charData.level >= 60) ? 60 : 60
      );
    }
    const { recipeHits, raidHits } = mergeSingleSyncCharIntoRecord(state.characters[matchedKey], charData);
    totalRecipeHits += recipeHits;
    totalRaidHits += raidHits;
    syncedChars++;
  });

  // Reload active character onto state mirror
  loadActiveCharFromRoster();
  xmuteAlerted.greater = false;
  xmuteAlerted.lesser = false;

  renderCharSwitcher();
  renderCharacter();
  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  renderProfessionsTab();
  renderRaidBosses();
  renderRosterTab();
  updateTransmuteUI();
  updateWowSyncBanner(data.timestamp);
  scheduleSave();

  // Auto-resolve any newly synced item names/stats/enchants in background
  const hasUnresolved = Object.values((state.character && state.character.loadouts) || {}).some(m =>
    Object.values(m || {}).some(it => it && it.id && (!it.name || /^Item #\d+$/i.test(it.name) || (it.enchant && /^Enchant #\d+$/i.test(it.enchant))))
  );
  if (hasUnresolved) {
    resolveAllCharacterItems(true);
  }

  const extraParts = [];
  if (syncedChars > 1) extraParts.push(`${syncedChars} characters`);
  if (totalRecipeHits > 0) extraParts.push(`${totalRecipeHits} recipe(s)`);
  if (totalRaidHits > 0) extraParts.push(`${totalRaidHits} raid kill(s)`);
  const extraMsg = extraParts.length ? ` (${extraParts.join(", ")})` : "";
  showToast((isAuto ? "🔄 Auto-synced from WoW!" : "✅ Synced from WoW!") + extraMsg);
  return true;
}

function updateWowSyncBanner(lastTsSec) {
  const el = document.getElementById("wowSyncStatusText");
  if (!el) return;
  const dir = state.wowForeverDir;
  const when = lastTsSec ? ` · Last WoW sync: ${new Date(lastTsSec * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
  if (dir) {
    el.innerHTML = `<strong style="color:var(--green);">Auto-Sync Linked:</strong> <code>${esc(dir)}</code>${when} — updates automatically whenever you <code>/reload</code> or log out (or paste <code>/hub</code> anytime).`;
  } else {
    el.innerHTML = `<strong>Auto-Sync from WoW:</strong> Click <strong>Set WoW Folder</strong> → <strong>Install Sync Addon</strong> to auto-pull live Legionite/Arcanite CDs, Gold &amp; Reals on <code>/reload</code> (or type <code>/hub</code> in-game and paste into <strong>📥 Paste /msim or /hub</strong>).`;
  }
}

async function pickWowFolderUI() {
  const res = await window.wowHub.pickWowFolder();
  if (!res || res.canceled) return;
  if (res.ok && res.wowDir) {
    state.wowForeverDir = res.wowDir;
    updateWowSyncBanner();
    scheduleSave();
    showToast(`Linked WoW folder: ${res.wowDir}`);
  }
}

async function installWowSyncAddonUI() {
  let dir = state.wowForeverDir;
  if (!dir) {
    const picked = await window.wowHub.pickWowFolder();
    if (!picked || picked.canceled || !picked.wowDir) return;
    dir = picked.wowDir;
    state.wowForeverDir = dir;
    scheduleSave();
  }
  const res = await window.wowHub.installSyncAddon(dir);
  if (res && res.ok) {
    state.wowForeverDir = res.wowDir;
    updateWowSyncBanner();
    scheduleSave();
    showToast("✅ Installed WoWForeverHubSync addon! Restart WoW once, open Alchemy, then /reload or /hub.");
  } else {
    showToast(`Install failed: ${(res && res.error) || "Unknown error"}`);
  }
}

async function syncFromWowNowUI() {
  const res = await window.wowHub.syncFromWow(state.wowForeverDir || "");
  if (res && res.ok && res.data) {
    if (res.wowDir && !state.wowForeverDir) state.wowForeverDir = res.wowDir;
    applyWowHubSyncPayload(res.data, false);
  } else {
    showToast((res && res.error) || "Could not read WoW SavedVariables.");
  }
}

function clearXmute(which) {
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  if (which === "greater") { state.transmutes.greaterReadyAt = 0; state.transmutes.greaterType = ""; }
  else state.transmutes.lesserReadyAt = 0;
  updateTransmuteUI();
  scheduleSave();
  showToast("Transmute timer reset to Ready.");
}

function jumpToTransmutes() {
  const keys = Object.keys((state && state.characters) || {});
  if (keys.length > 1) {
    switchMode("roster");
    return;
  }
  switchMode("character");
  setTimeout(() => {
    const el = document.getElementById("transmuteCard");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 60);
}

function updateTransmuteUI() {
  const xm = state.transmutes || { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  const now = Date.now();

  const gDiff = (xm.greaterReadyAt || 0) - now;
  const gBox = document.getElementById("greaterXmuteBox");
  const gTimer = document.getElementById("greaterXmuteTimer");
  const gSub = document.getElementById("greaterXmuteSub");
  const chipBtn = document.getElementById("xmuteChipBtn");
  const chipTxt = document.getElementById("xmuteChipText");

  if (gDiff <= 0) {
    if (xm.greaterReadyAt > 0 && !xmuteAlerted.greater) {
      xmuteAlerted.greater = true;
      showToast("⚗️ Your Greater Alchemy Transmute is READY!");
    }
    if (gBox) gBox.classList.add("ready");
    if (gTimer) gTimer.textContent = "READY NOW";
    if (gSub) gSub.textContent = "Legionite (47h), Arcanite (47h) & Undeath→Water (23h) share this cooldown in WoW: Forever.";
  } else {
    const readyStr = new Date(xm.greaterReadyAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
    if (gBox) gBox.classList.remove("ready");
    if (gTimer) gTimer.textContent = formatDiff(gDiff);
    if (gSub) gSub.textContent = `${xm.greaterType || "Greater"} on CD — ready ${readyStr}`;
  }
  if (typeof updateAccountCooldownChip === "function") updateAccountCooldownChip();

  const lDiff = (xm.lesserReadyAt || 0) - now;
  const lBox = document.getElementById("lesserXmuteBox");
  const lTimer = document.getElementById("lesserXmuteTimer");
  const lSub = document.getElementById("lesserXmuteSub");
  if (lDiff <= 0) {
    if (lBox) lBox.classList.add("ready");
    if (lTimer) lTimer.textContent = "READY NOW";
    if (lSub) lSub.textContent = "Separate 1-hour timer (does NOT lock Arcanite / Undeath→Water).";
  } else {
    if (lBox) lBox.classList.remove("ready");
    if (lTimer) lTimer.textContent = formatDiff(lDiff);
    if (lSub) lSub.textContent = `Ready at ${new Date(xm.lesserReadyAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  }
}

/* ============================================================================
   RESET TIMERS, WEEKLY QUESTS & DARKMOON FAIRE SCHEDULE
   ============================================================================ */
function formatDiff(ms) {
  if (ms < 0) ms = 0;
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`;
}

function computeDmfMonth(year, monthIndex) {
  const firstDayUtc = Date.UTC(year, monthIndex, 1, 8, 0, 0);
  const firstDow = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysToFri = (5 - firstDow + 7) % 7;
  const setupMs = firstDayUtc + daysToFri * 86400000;
  const openMs = setupMs + 3 * 86400000;
  const lastSunMs = setupMs + 9 * 86400000;
  const closeMs = setupMs + 10 * 86400000 + 4 * 3600000;
  const location = ((year * 12 + monthIndex) % 2 === 1) ? "Mulgore" : "Elwynn Forest";
  return { year, monthIndex, location, setupMs, openMs, lastSunMs, closeMs };
}

function getDmfStatus(nowMs) {
  const d = new Date(nowMs);
  const baseY = d.getUTCFullYear();
  const baseM = d.getUTCMonth();
  const windows = [];
  for (let offset = -1; offset <= 5; offset++) {
    const dt = new Date(Date.UTC(baseY, baseM + offset, 1));
    windows.push(computeDmfMonth(dt.getUTCFullYear(), dt.getUTCMonth()));
  }

  for (const w of windows) {
    if (nowMs >= w.openMs && nowMs < w.closeMs) {
      return { phase: "open", current: w, remainingMs: w.closeMs - nowMs, upcoming: windows.filter(x => x.closeMs > nowMs).slice(0, 5) };
    }
    if (nowMs >= w.setupMs && nowMs < w.openMs) {
      return { phase: "setup", current: w, remainingMs: w.openMs - nowMs, upcoming: windows.filter(x => x.closeMs > nowMs).slice(0, 5) };
    }
  }
  const next = windows.find(w => w.openMs > nowMs) || windows[1];
  return { phase: "away", current: next, remainingMs: next.openMs - nowMs, upcoming: windows.filter(x => x.closeMs > nowMs).slice(0, 5) };
}

function fmtPstDate(ms) {
  return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" });
}
function fmtPstMonth(ms) {
  return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "long", year: "numeric" });
}

function updateResetTimers() {
  const now = new Date();
  const nowMs = now.getTime();

  const nextDaily = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 15, 0, 0));
  if (nextDaily <= now) nextDaily.setUTCDate(nextDaily.getUTCDate() + 1);

  const nextWeekly = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 15, 0, 0));
  const daysToTue = (2 - now.getUTCDay() + 7) % 7;
  nextWeekly.setUTCDate(nextWeekly.getUTCDate() + daysToTue);
  if (nextWeekly <= now) nextWeekly.setUTCDate(nextWeekly.getUTCDate() + 7);

  document.getElementById("dailyResetTimer").textContent = formatDiff(nextDaily - now);
  document.getElementById("weeklyResetTimer").textContent = formatDiff(nextWeekly - now);

  const wq = state.weeklyQuests || { inDemandRotation: "elven", inDemand: false };
  const rot = IN_DEMAND_ROTATIONS[wq.inDemandRotation] || IN_DEMAND_ROTATIONS.elven;
  document.getElementById("weeklyQuestHint").textContent = wq.inDemand ? "· ✓" : `· ${rot.short}`;

  const dmf = getDmfStatus(nowMs);
  const dmfBtn = document.getElementById("dmfChipBtn");
  const dmfTxt = document.getElementById("dmfChipText");
  if (dmf.phase === "open") {
    dmfBtn.classList.add("live");
    dmfBtn.classList.remove("gold");
    dmfTxt.textContent = `${dmf.current.location} (${formatDiff(dmf.remainingMs)} left)`;
  } else if (dmf.phase === "setup") {
    dmfBtn.classList.remove("live");
    dmfBtn.classList.add("gold");
    dmfTxt.textContent = `Setup ${dmf.current.location} (${formatDiff(dmf.remainingMs)})`;
  } else {
    dmfBtn.classList.remove("live", "gold");
    dmfTxt.textContent = `${dmf.current.location} in ${formatDiff(dmf.remainingMs)}`;
  }

  updateTransmuteUI();
}

function openResetModal(tab) {
  renderResetModalContent();
  switchResetModalTab(tab || "weekly");
  openModal("resetModal");
}

function switchResetModalTab(tab) {
  ["weekly", "daily", "dmf"].forEach(k => {
    document.getElementById(`rmTab-${k}`).classList.toggle("active", k === tab);
    document.getElementById(`rmPanel-${k}`).style.display = k === tab ? "block" : "none";
  });
}

function renderResetModalContent() {
  const wq = state.weeklyQuests || { inDemandRotation: "elven", inDemand: false, pvp: false };
  document.getElementById("activeInDemandSelect").value = wq.inDemandRotation || "elven";
  document.getElementById("weeklyInDemandDone").checked = !!wq.inDemand;
  document.getElementById("weeklyPvpDone").checked = !!wq.pvp;

  const rot = IN_DEMAND_ROTATIONS[wq.inDemandRotation] || IN_DEMAND_ROTATIONS.elven;
  document.getElementById("inDemandDetailsBox").innerHTML = `
    <div style="font-weight:700;color:var(--gold);margin-bottom:5px;">${esc(rot.title)}</div>
    <ul style="margin:0;padding-left:18px;color:#cbd5e1;line-height:1.6;">
      ${rot.items.map(x => `<li>${esc(x)}</li>`).join("")}
    </ul>
  `;

  const kills = state.bossKills || {};
  const bdKilled = RAIDS.barrow.bosses.filter(b => kills[b.id]).length;
  const hsKilled = RAIDS.hyjal.bosses.filter(b => kills[b.id]).length;
  const onyKilled = kills.ony_p3 ? 1 : 0;
  document.getElementById("weeklyRaidSummary").innerHTML = `
    <div style="padding:8px 10px;border-radius:7px;background:#0b0e16;border:1px solid var(--border);">
      <div style="font-size:11px;color:var(--muted);">Barrow Deeps (10p)</div>
      <strong style="color:${bdKilled >= 5 ? "var(--green)" : "#fff"};">${bdKilled} / 8 Bosses</strong>
    </div>
    <div style="padding:8px 10px;border-radius:7px;background:#0b0e16;border:1px solid var(--border);">
      <div style="font-size:11px;color:var(--muted);">Hyjal Summit (20p)</div>
      <strong style="color:${hsKilled >= 13 ? "var(--green)" : "#fff"};">${hsKilled} / 13 Bosses</strong>
    </div>
    <div style="padding:8px 10px;border-radius:7px;background:#0b0e16;border:1px solid var(--border);">
      <div style="font-size:11px;color:var(--muted);">Onyxia's Lair (40p)</div>
      <strong style="color:${onyKilled ? "var(--green)" : "#fff"};">${onyKilled} / 1 Cleared</strong>
    </div>
  `;

  const dmf = getDmfStatus(Date.now());
  const banner = document.getElementById("dmfStatusBanner");
  banner.classList.toggle("live", dmf.phase === "open");
  if (dmf.phase === "open") {
    banner.innerHTML = `
      <div>
        <strong style="color:var(--green);font-size:14px;">🎪 LIVE RIGHT NOW in ${esc(dmf.current.location)}!</strong>
        <div style="font-size:12px;color:var(--muted);">Closes Monday ${fmtPstDate(dmf.current.closeMs)} at 4:00 AM PST</div>
      </div>
      <span class="tag green" style="font-size:12px;padding:4px 10px;">${formatDiff(dmf.remainingMs)} remaining</span>
    `;
  } else if (dmf.phase === "setup") {
    banner.innerHTML = `
      <div>
        <strong style="color:var(--gold);font-size:14px;">🎪 Setting Up in ${esc(dmf.current.location)}</strong>
        <div style="font-size:12px;color:var(--muted);">Vendors &amp; buffs open Monday ${fmtPstDate(dmf.current.openMs)}</div>
      </div>
      <span class="tag holy" style="font-size:12px;padding:4px 10px;">Opens in ${formatDiff(dmf.remainingMs)}</span>
    `;
  } else {
    banner.innerHTML = `
      <div>
        <strong style="color:#fff;font-size:14px;">🎪 Next Faire: ${esc(dmf.current.location)}</strong>
        <div style="font-size:12px;color:var(--muted);">Setup starts ${fmtPstDate(dmf.current.setupMs)} · Opens Monday ${fmtPstDate(dmf.current.openMs)}</div>
      </div>
      <span class="tag accent" style="font-size:12px;padding:4px 10px;">Opens in ${formatDiff(dmf.remainingMs)}</span>
    `;
  }

  document.getElementById("dmfScheduleBody").innerHTML = dmf.upcoming.map(w => `
    <tr>
      <td style="font-weight:700;color:#fff;">${fmtPstMonth(w.openMs)}</td>
      <td><span class="tag ${w.location === "Elwynn Forest" ? "accent" : "fire"}">${w.location}</span></td>
      <td style="color:var(--muted);">Fri ${fmtPstDate(w.setupMs)}</td>
      <td style="font-weight:600;">Mon ${fmtPstDate(w.openMs)} – Sun ${fmtPstDate(w.lastSunMs)}</td>
      <td style="color:var(--muted);">Mon ${fmtPstDate(w.closeMs)} 4:00 AM</td>
    </tr>
  `).join("");
}

function setInDemandRotation(val) {
  if (!state.weeklyQuests) state.weeklyQuests = { inDemandRotation: "elven", inDemand: false, pvp: false };
  state.weeklyQuests.inDemandRotation = val;
  renderResetModalContent();
  updateResetTimers();
  scheduleSave();
}

function toggleWeeklyCheck(key, val) {
  if (!state.weeklyQuests) state.weeklyQuests = { inDemandRotation: "elven", inDemand: false, pvp: false };
  state.weeklyQuests[key] = val;
  updateResetTimers();
  scheduleSave();
}

/* ============================================================================
   PERSISTENT MULTI-TAB BROWSER, MODE SWITCHING, SITES & OMNIBAR (v1.4.0)
   ============================================================================ */
function switchMode(mode) {
  state.activeMode = mode;
  const isWeb = mode === "web";

  const tabBar = document.getElementById("browserTabBar");
  if (tabBar) tabBar.style.display = isWeb ? "flex" : "none";
  document.getElementById("webViewport").style.display = isWeb ? "flex" : "none";
  ["character", "roster", "route", "raid", "professions", "watchlist", "macros"].forEach(id => {
    document.getElementById(`panel-${id}`).classList.toggle("active", mode === id);
    document.getElementById(`nav-${id}`).classList.toggle("active", mode === id);
  });

  renderPinnedSites();
  renderBrowserTabs();
  window.wowHub.setWebVisible(isWeb);
  setTimeout(pushLayoutBounds, 20);
  if (mode === "character") setTimeout(refreshWowhead, 60);
  if (mode === "roster") renderRosterTab();
  if (mode === "route") renderUpgradeRoute();
  if (mode === "professions") renderProfessionsTab();
  scheduleSave();
}

function openSite(url, siteId = null, opts = {}) {
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;

  state.lastUrl = url;
  currentWebUrl = url;
  document.getElementById("omniInput").value = url;

  if (siteId) {
    const pinned = (state.pinnedSites || []).find(s => s.id === siteId);
    state.activeSiteId = siteId;
    switchMode("web");
    window.wowHub.selectTab({
      tabId: siteId,
      url: url,
      label: (pinned && pinned.label) || opts.label || "",
      isSubTab: false,
      forceNavigate: !!opts.forceNavigate
    });
    return;
  }

  if (opts.inActiveTab && activeTabId) {
    switchMode("web");
    window.wowHub.navigate(url);
    return;
  }

  // Open non-pinned links (Wowhead item lookups, Watchlist, Raid guides) in a fresh sub-tab
  // so your open Wowhead/Zockify/MythicSim tabs stay untouched!
  state.activeSiteId = null;
  switchMode("web");
  window.wowHub.openSubTab({ url, label: opts.label || "" });
}

function selectBrowserTab(tabId) {
  const pinned = (state.pinnedSites || []).find(s => s.id === tabId);
  state.activeSiteId = pinned ? pinned.id : null;
  switchMode("web");
  window.wowHub.selectTab({ tabId });
}

function closeBrowserTab(tabId, ev) {
  if (ev) ev.stopPropagation();
  window.wowHub.closeTab(tabId);
}

function resetPinnedSiteTab(siteId, ev) {
  if (ev) ev.stopPropagation();
  const site = (state.pinnedSites || []).find(s => s.id === siteId);
  if (!site) return;
  state.activeSiteId = site.id;
  switchMode("web");
  window.wowHub.resetTab(site.id, site.url);
  showToast(`🏠 Reset "${site.label}" to home page`);
}

function openNewBlankSubTab() {
  state.activeSiteId = null;
  switchMode("web");
  window.wowHub.openSubTab({ url: "https://www.wowhead.com/forever", label: "New Tab" });
  setTimeout(() => {
    const el = document.getElementById("omniInput");
    if (el) { el.focus(); el.select(); }
  }, 60);
}

function getTabDisplayIcon(tab) {
  const pinned = (state.pinnedSites || []).find(s => s.id === tab.id);
  if (pinned && pinned.icon) return pinned.icon;
  const u = tab.url || "";
  if (/wowhead\.com/i.test(u)) return "📘";
  if (/mythicsim\.com/i.test(u)) return "📊";
  if (/zockify\.com/i.test(u)) return "✨";
  if (/youtube\.com|youtu\.be/i.test(u)) return "▶️";
  if (/reddit\.com/i.test(u)) return "💬";
  if (/method\.gg/i.test(u)) return "⚔️";
  return "🌐";
}

function getTabShortTitle(tab) {
  const pinned = (state.pinnedSites || []).find(s => s.id === tab.id);
  let raw = tab.title || (pinned && pinned.label) || tab.label || tab.url || "Tab";
  raw = raw.replace(/\s*[-–|]\s*(Wowhead|YouTube|Zockify|Method|MythicSim).*$/i, "").trim();
  if (!raw || /^https?:\/\//i.test(raw)) {
    if (pinned && pinned.label) return pinned.label;
    try {
      return new URL(tab.url).hostname.replace(/^www\./, "");
    } catch (_) {
      return "Tab";
    }
  }
  return raw;
}

function renderBrowserTabs() {
  const mount = document.getElementById("browserTabsList");
  if (!mount) return;
  if (!openTabs.length) {
    mount.innerHTML = `<span style="font-size:11.5px;color:var(--muted);padding:0 6px;">No open tabs — click any pinned site on the left or +</span>`;
    return;
  }
  mount.innerHTML = openTabs.map(t => {
    const isActive = t.id === activeTabId;
    const icon = t.isLoading ? "⏳" : getTabDisplayIcon(t);
    const title = getTabShortTitle(t);
    return `
      <div class="btab ${isActive ? "active" : ""} ${t.isSubTab ? "subtab" : ""}"
           onclick="selectBrowserTab('${esc(t.id)}')"
           onauxclick="if(event.button===1){event.preventDefault();closeBrowserTab('${esc(t.id)}', event);}"
           title="${esc(t.title || t.url)}">
        <span class="btab-icon">${icon}</span>
        <span class="btab-title">${esc(title)}</span>
        <button class="btab-close" onclick="closeBrowserTab('${esc(t.id)}', event)" title="Close tab (frees memory; keeps sidebar pin)">×</button>
      </div>
    `;
  }).join("");
}

function handleOmnibarSubmit(e) {
  e.preventDefault();
  const raw = document.getElementById("omniInput").value.trim();
  if (!raw) return;

  const stayInActive = state.activeMode === "web" && !!activeTabId;

  if (/^https?:\/\//i.test(raw) || (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(raw) && !raw.includes(" "))) {
    openSite(raw, null, { inActiveTab: stayInActive });
    return;
  }

  const engine = document.getElementById("searchEngine").value;
  const q = encodeURIComponent(raw);
  let target = `https://www.wowhead.com/forever/search?q=${q}`;
  if (engine === "youtube") target = `https://www.youtube.com/results?search_query=${encodeURIComponent("wow forever " + raw)}`;
  else if (engine === "google") target = `https://www.google.com/search?q=${encodeURIComponent("wow forever " + raw)}`;
  else if (engine === "armory") {
    const slug = raw.toLowerCase().trim().replace(/\s+/g, "-");
    target = slug.includes("-")
      ? `https://worldofwarcraft.blizzard.com/en-us/forever/us/armory/character/${encodeURIComponent(slug)}`
      : `https://foreverarmoury.com/search?q=${q}`;
  }
  openSite(target, null, { inActiveTab: stayInActive });
}

function renderPinnedSites() {
  const list = document.getElementById("pinnedSitesList");
  const loadedSet = new Set(openTabs.map(t => t.id));
  list.innerHTML = (state.pinnedSites || []).map(s => {
    const isLoaded = loadedSet.has(s.id);
    const active = state.activeMode === "web" && activeTabId === s.id;
    return `
      <button class="side-item ${active ? "active" : ""}" onclick="openSite('${esc(s.url)}', '${s.id}')" title="${esc(s.url)}${isLoaded ? " (Live in background — click to switch without reloading)" : ""}">
        <span class="side-item-left">
          <span>${esc(s.icon || "🌐")}</span>
          <span class="side-item-label">${esc(s.label)}</span>
        </span>
        <span class="side-item-right">
          ${isLoaded ? `<span class="side-home-btn" title="Reset to pinned home URL" onclick="resetPinnedSiteTab('${s.id}', event)">⌂</span>` : ""}
          ${isLoaded ? `<span class="side-live-dot" title="Open in memory (no reload on switch)"></span>` : ""}
          <span class="side-del" title="Remove pin" onclick="event.stopPropagation(); removePinnedSite('${s.id}')">×</span>
        </span>
      </button>
    `;
  }).join("");
}

function removePinnedSite(id) {
  state.pinnedSites = state.pinnedSites.filter(s => s.id !== id);
  if (openTabs.some(t => t.id === id)) {
    window.wowHub.closeTab(id);
  }
  renderPinnedSites();
  scheduleSave();
  showToast("Removed pinned site.");
}

async function pinCurrentPage() {
  const info = await window.wowHub.clipCurrentPage();
  const url = (info && info.url) || currentWebUrl;
  const title = ((info && info.title) || url).replace(/\s*[-|–]\s*(Wowhead|YouTube|Zockify|Method).*$/i, "").slice(0, 26);
  document.getElementById("siteLabel").value = title || "New Site";
  document.getElementById("siteIcon").value = /youtube/i.test(url) ? "▶️" : /wowhead/i.test(url) ? "📘" : "⭐";
  document.getElementById("siteUrl").value = url;
  openModal("siteModal");
}

function openAddSiteModal() {
  document.getElementById("siteLabel").value = "";
  document.getElementById("siteIcon").value = "🌐";
  document.getElementById("siteUrl").value = "";
  openModal("siteModal");
}

function saveNewSite(e) {
  e.preventDefault();
  const label = document.getElementById("siteLabel").value.trim();
  const icon = document.getElementById("siteIcon").value.trim() || "🌐";
  const url = document.getElementById("siteUrl").value.trim();
  if (!label || !url) return;
  state.pinnedSites.push({ id: "site_" + Date.now(), icon, label, url });
  closeAllModals();
  renderPinnedSites();
  scheduleSave();
  showToast(`Pinned "${label}"!`);
}

/* ============================================================================
   GEMINI DRAWER & ADBLOCK
   ============================================================================ */
function toggleGemini(forceState) {
  state.geminiOpen = typeof forceState === "boolean" ? forceState : !state.geminiOpen;
  const drawer = document.getElementById("geminiDrawer");
  drawer.style.width = `${state.geminiWidth || 440}px`;
  drawer.classList.toggle("open", state.geminiOpen);
  document.getElementById("btnGemini").classList.toggle("gemini-active", state.geminiOpen);
  window.wowHub.setGeminiOpen(state.geminiOpen, state.pinnedGeminiUrl || "");
  setTimeout(pushLayoutBounds, 25);
  scheduleSave();
}

function setGeminiWidth(px) {
  state.geminiWidth = px;
  document.getElementById("geminiDrawer").style.width = `${px}px`;
  setTimeout(pushLayoutBounds, 25);
  scheduleSave();
}

async function toggleAdblock() {
  state.adblockEnabled = !state.adblockEnabled;
  await window.wowHub.setAdblockEnabled(state.adblockEnabled);
  updateAdblockBtn();
  scheduleSave();
  showToast(state.adblockEnabled ? "Ad & Video Blocker ON" : "Ad Blocker paused");
}

function updateAdblockBtn() {
  const btn = document.getElementById("btnAdblock");
  btn.classList.toggle("green", state.adblockEnabled);
  btn.textContent = state.adblockEnabled ? `🛡️ ${blockedAds}` : "🛡️ Off";
}

/* ============================================================================
   MODALS
   ============================================================================ */
function openModal(id) {
  window.wowHub.setViewsSuspended(true);
  document.getElementById(id).classList.add("open");
}

function closeAllModals() {
  document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.remove("open"));
  window.wowHub.setViewsSuspended(false);
  setTimeout(pushLayoutBounds, 20);
}

/* ============================================================================
   CLIP CURRENT PAGE TO WATCHLIST
   ============================================================================ */
async function triggerClipCurrentPage() {
  const info = await window.wowHub.clipCurrentPage();
  const url = (info && info.url) || currentWebUrl || "";
  const title = (info && info.title) || "Saved WoW Page";
  document.getElementById("clipTitle").value = title;
  document.getElementById("clipUrl").value = url;
  document.getElementById("clipNotes").value = (info && info.note) || "";
  const cat = document.getElementById("clipCategory");
  if (/youtube\.com|youtu\.be/i.test(url)) cat.value = "Video / Guide";
  else if (/quest=/i.test(url)) cat.value = "Quest / Attunement";
  else if (/item=/i.test(url)) cat.value = "Gear / Drop";
  else cat.value = "General";
  openModal("clipModal");
}

function saveClippedItem(e) {
  e.preventDefault();
  state.watchlist.unshift({
    id: "wl_" + Date.now(),
    title: document.getElementById("clipTitle").value.trim(),
    url: document.getElementById("clipUrl").value.trim(),
    category: document.getElementById("clipCategory").value,
    priority: document.getElementById("clipPriority").value,
    way: "",
    notes: document.getElementById("clipNotes").value.trim(),
    done: false
  });
  closeAllModals();
  renderProfessionsTab();
  renderWatchlist();
  scheduleSave();
  showToast("Clipped straight to your Watchlist!");
}

/* ============================================================================
   MY CHARACTER TAB (Paperdoll + Live Resolved Stats + /msim Import)
   ============================================================================ */
function updateCharMeta() {
  state.character.name = document.getElementById("charName").value;
  state.character.raceClass = document.getElementById("charRaceClass").value;
  state.character.profs = document.getElementById("charProfs").value;
  state.character.talents = document.getElementById("charTalents").value;
  state.character.reals = Math.max(0, Math.min(250, parseInt(document.getElementById("charReals").value, 10) || 0));
  state.character.gold = Math.max(0, parseInt(document.getElementById("charGold").value, 10) || 0);
  scheduleSave();
}

function switchLoadout(key) {
  state.character.activeLoadout = key;
  renderCharacter();
  renderSimExportSelectors(true);
  scheduleSave();
}

function getActiveLoadoutMap() {
  const k = state.character.activeLoadout || "holy";
  if (!state.character.loadouts[k]) state.character.loadouts[k] = {};
  return state.character.loadouts[k];
}


/* ============================================================================
   EQUIPMENT MANAGER DYNAMIC LOADOUTS & AUTO-/MSIM BUILDER (v1.9.0)
   ============================================================================ */
function inferRouteRoleFromSetName(name) {
  const s = String(name || "").toLowerCase();
  if (/\b(shadow|dps|offspec|off-spec|off|feral|cat|ret|arms|fury|enhance|ele|boomkin|balance)\b/i.test(s)) return "shadow";
  if (/\b(fr|nr|sr|ar|resist|fire|nature|frost|pvp|speed|farm|utility|onyxia)\b/i.test(s)) return "utility";
  if (/\b(holy|heal|healer|disc|main|primary|raid|tank|prot|resto)\b/i.test(s)) return "holy";
  return "utility";
}

function getAllLoadoutKeysForCharacter(c) {
  const ch = c || (state && state.character) || {};
  const setMeta = ch.setMeta || {};
  const eqKeys = Object.keys(setMeta).filter(k => k.startsWith("eqset_")).sort((a, b) => {
    const sa = Number(setMeta[a] && setMeta[a].setId) || 0;
    const sb = Number(setMeta[b] && setMeta[b].setId) || 0;
    return sa - sb;
  });
  if (eqKeys.length > 0) return eqKeys;
  const loadouts = ch.loadouts || {};
  const fallback = ["holy", "shadow", "fr"];
  Object.keys(loadouts).forEach(k => { if (!fallback.includes(k)) fallback.push(k); });
  return fallback;
}

function getLoadoutKeyForRouteRole(role, c) {
  const ch = c || (state && state.character) || {};
  const setMeta = ch.setMeta || {};
  const eqKeys = Object.keys(setMeta).filter(k => k.startsWith("eqset_"));
  if (eqKeys.length > 0) {
    const match = eqKeys.find(k => (setMeta[k] && setMeta[k].role) === role);
    if (match) return match;
    if (role === "holy") {
      const equippedKey = eqKeys.find(k => setMeta[k] && setMeta[k].isEquipped);
      return equippedKey || eqKeys[0];
    }
    return null;
  }
  return role === "shadow" ? "shadow" : "holy";
}

function getLoadoutDisplayName(loadoutKey, c) {
  const ch = c || (state && state.character) || {};
  const meta = ch.setMeta && ch.setMeta[loadoutKey];
  if (meta && meta.name) return meta.name;
  const cls = ((state.altMeta && state.altMeta.className) || ch.raceClass || "Priest");
  const isPriest = /priest/i.test(cls);
  if (loadoutKey === "holy") return isPriest ? "Holy (Main Spec)" : "Primary Spec";
  if (loadoutKey === "shadow") return isPriest ? "Shadow (Off-Spec)" : "Off-Spec";
  if (loadoutKey === "fr") return "Onyxia FR Set";
  return loadoutKey;
}

function setActiveLoadoutRouteRole(role) {
  const c = state.character || {};
  if (!c.setMeta) c.setMeta = {};
  const k = c.activeLoadout;
  if (!k || !c.setMeta[k]) return;
  c.setMeta[k].role = role;
  renderLoadoutTabs();
  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  scheduleSave();
  showToast(`🔗 Linked "${c.setMeta[k].name}" to ${role === "holy" ? "Primary / Holy Route" : role === "shadow" ? "Off-Spec / Shadow Route" : "Utility / Resist"}!`);
}

function renderLoadoutTabs() {
  const mount = document.getElementById("charLoadoutTabs");
  const roleSel = document.getElementById("loadoutRoleSelect");
  if (!mount) return;
  const c = state.character || {};
  const keys = getAllLoadoutKeysForCharacter(c);
  if (!keys.includes(c.activeLoadout)) {
    c.activeLoadout = keys[0] || "holy";
  }
  const setMeta = c.setMeta || {};
  const hasEqSets = keys.some(k => k.startsWith("eqset_"));

  mount.innerHTML = keys.map(k => {
    const isActive = k === c.activeLoadout;
    const meta = setMeta[k] || {};
    const role = meta.role || (k === "shadow" ? "shadow" : k === "fr" ? "utility" : "holy");
    const cls = role === "shadow" ? "shadow" : role === "utility" ? "fire" : "holy";
    const eqDot = "";
    const label = getLoadoutDisplayName(k, c);
    return `<button class="pill-tab ${isActive ? "active " : ""}${cls}" id="loadout-${esc(k)}" onclick="switchLoadout('${esc(k)}')">${eqDot}${esc(label)}</button>`;
  }).join("");

  if (roleSel) {
    if (hasEqSets && setMeta[c.activeLoadout]) {
      roleSel.style.display = "inline-block";
      roleSel.value = setMeta[c.activeLoadout].role || "utility";
    } else {
      roleSel.style.display = "none";
    }
  }
}

function inferPriestSpecFromTalentString(talStr, fallbackLabel = "") {
  const parts = String(talStr || "").trim().split("-");
  if (parts.length >= 3) {
    const sumDigits = s => String(s || "").split("").reduce((acc, ch) => acc + (parseInt(ch, 10) || 0), 0);
    const holyPts = sumDigits(parts[1]);
    const shadowPts = sumDigits(parts[2]);
    if (shadowPts > holyPts) return "Shadow";
    if (holyPts > shadowPts) return "Holy";
  }
  const low = String(fallbackLabel || "").toLowerCase();
  if (/shadow/i.test(low)) return "Shadow";
  if (/holy|disc|heal/i.test(low)) return "Holy";
  return fallbackLabel || "Spec";
}

function openTalentSpecsModal() {
  const c = state.character || {};
  const specs = getSavedTalentSpecsForChar(c);
  let holyVal = "";
  let shadowVal = "";
  specs.forEach(sp => {
    const kind = inferPriestSpecFromTalentString(sp.talents, sp.label);
    if (kind === "Shadow" && !shadowVal) shadowVal = sp.talents;
    else if (kind === "Holy" && !holyVal) holyVal = sp.talents;
  });
  if (!holyVal && !shadowVal && specs[0]) {
    const k0 = inferPriestSpecFromTalentString(specs[0].talents, specs[0].label);
    if (k0 === "Shadow") shadowVal = specs[0].talents;
    else holyVal = specs[0].talents;
  }
  document.getElementById("tsHolyInput").value = holyVal;
  document.getElementById("tsShadowInput").value = shadowVal;
  openModal("talentSpecsModal");
}

function saveTalentSpecsForm(e) {
  e.preventDefault();
  const hRaw = document.getElementById("tsHolyInput").value.trim().replace(/^Talents:\s*/i, "");
  const sRaw = document.getElementById("tsShadowInput").value.trim().replace(/^Talents:\s*/i, "");
  const c = state.character || {};
  const nextSpecs = [];
  if (hRaw) nextSpecs.push({ group: 1, label: "Holy", talents: hRaw });
  if (sRaw) nextSpecs.push({ group: 2, label: "Shadow", talents: sRaw });
  c.talentSpecs = nextSpecs;
  if (hRaw) c.talents = `Talents: ${hRaw}`;
  else if (sRaw) c.talents = `Talents: ${sRaw}`;
  closeAllModals();
  renderCharacter();
  renderSimExportSelectors(true);
  scheduleSave();
  showToast("✅ Saved Dual-Spec talent strings!");
}

function getSavedTalentSpecsForChar(c) {
  const ch = c || (state && state.character) || {};
  const out = [];
  const seenTalents = new Set();

  if (Array.isArray(ch.talentSpecs) && ch.talentSpecs.length > 0) {
    ch.talentSpecs.forEach(sp => {
      if (sp && sp.talents && sp.talents.includes("-")) {
        const t = sp.talents.trim();
        if (!seenTalents.has(t)) {
          seenTalents.add(t);
          out.push({ group: sp.group || (out.length + 1), label: sp.label || `Spec ${out.length + 1}`, talents: t });
        }
      }
    });
  }

  const rawField = String(ch.talents || "").replace(/^Talents:\s*/i, "").trim();
  const dashMatch = rawField.match(/\d[\dA-Za-z]*-\d[\dA-Za-z]*(?:-\d[\dA-Za-z]*)?/);
  if (dashMatch && !seenTalents.has(dashMatch[0])) {
    seenTalents.add(dashMatch[0]);
    out.push({ group: out.length + 1, label: "Synced Build", talents: dashMatch[0] });
  }

  if (ch.lastMsimRaw) {
    try {
      const prev = JSON.parse(ch.lastMsimRaw);
      if (prev && typeof prev.talents === "string" && prev.talents.includes("-")) {
        const t = prev.talents.trim();
        if (!seenTalents.has(t)) {
          seenTalents.add(t);
          out.push({ group: out.length + 1, label: "Last /msim", talents: t });
        }
      }
    } catch (_) {}
  }

  return out;
}

function renderSimExportSelectors(syncToActive = false) {
  const gearSel = document.getElementById("simGearSetSelect");
  const talSel = document.getElementById("simTalentSpecSelect");
  if (!gearSel || !talSel) return;
  const c = state.character || {};
  const keys = getAllLoadoutKeysForCharacter(c);
  const prevGear = gearSel.value;
  gearSel.innerHTML = keys.map(k =>
    `<option value="${esc(k)}">Gear: ${esc(getLoadoutDisplayName(k, c))}</option>`
  ).join("");
  if (!syncToActive && prevGear && keys.includes(prevGear)) {
    gearSel.value = prevGear;
  } else {
    gearSel.value = (c.activeLoadout && keys.includes(c.activeLoadout)) ? c.activeLoadout : (keys[0] || "holy");
  }

  const specs = getSavedTalentSpecsForChar(c);
  const prevTal = talSel.value;
  if (specs.length > 0) {
    talSel.innerHTML = specs.map((sp, idx) => {
      const lbl = inferPriestSpecFromTalentString(sp.talents, sp.label);
      return `<option value="${idx}">${esc(lbl)} Talents</option>`;
    }).join("");
    if (prevTal !== "" && specs[Number(prevTal)]) {
      talSel.value = prevTal;
    } else {
      talSel.value = "0";
    }
  } else {
    talSel.innerHTML = `<option value="">Talents: /reload to save</option>`;
  }
}

function autoPairSimTalentForGearSet(loadoutKey) {
  const talSel = document.getElementById("simTalentSpecSelect");
  if (!talSel) return;
  const c = state.character || {};
  const specs = getSavedTalentSpecsForChar(c);
  if (!specs.length) return;
  const gearName = getLoadoutDisplayName(loadoutKey, c).toLowerCase();
  const role = (c.setMeta && c.setMeta[loadoutKey] && c.setMeta[loadoutKey].role) || inferRouteRoleFromSetName(gearName);

  let matchIdx = specs.findIndex(sp => {
    const lbl = String(sp.label || "").toLowerCase();
    if (role === "shadow") return /shadow|dps|feral|arms|fury|ret|enhance|ele|balance/i.test(lbl);
    if (role === "holy") return /holy|disc|heal|resto|prot/i.test(lbl);
    return gearName && lbl && gearName.includes(lbl);
  });
  if (matchIdx === -1) matchIdx = 0;
  talSel.value = String(matchIdx);
}

function onSimGearSetChange(loadoutKey) {
  // Keep user's selected talent spec untouched so any gear set + any saved talent tree can be paired freely
}

function parseProfessionsForSim(profsStr) {
  const known = ["Alchemy", "Blacksmithing", "Enchanting", "Engineering", "Herbalism", "Leatherworking", "Mining", "Skinning", "Tailoring"];
  const s = String(profsStr || "").toLowerCase();
  return known.filter(p => s.includes(p.toLowerCase()));
}

function buildAutoMsimJsonFromActiveLoadout() {
  const c = state.character || {};
  const am = state.altMeta || {};
  const gearSel = document.getElementById("simGearSetSelect");
  const talSel = document.getElementById("simTalentSpecSelect");
  const targetLoadoutKey = (gearSel && gearSel.value) || c.activeLoadout || "holy";
  const map = (c.loadouts && c.loadouts[targetLoadoutKey]) || getActiveLoadoutMap();

  const items = WOWSIMS_ORDER.map(slotId => {
    const eq = map[slotId];
    if (!eq || !eq.id) return null;
    const obj = { id: Number(eq.id) };
    const enchRaw = eq.enchantId || extractEnchantId(eq.enchant);
    const enchNum = parseInt(enchRaw, 10);
    if (enchNum && !isNaN(enchNum) && enchNum > 0) obj.enchant = enchNum;
    return obj;
  });
  const hasAny = items.some(Boolean);
  if (!hasAny) return "";

  const specs = getSavedTalentSpecsForChar(c);
  const specIdx = (talSel && talSel.value !== "") ? Number(talSel.value) : 0;
  const chosenSpec = specs[specIdx] || specs[0] || null;
  const talents = chosenSpec ? chosenSpec.talents : "";
  if (!talents) return "";

  const raceMatch = String(c.raceClass || "").match(/^(Gnome|Human|Dwarf|Night Elf|Orc|Undead|Tauren|Troll|High Elf|Goblin)/i);
  const race = am.race || (raceMatch ? raceMatch[1] : "");
  const bags = (c.bagItems || []).filter(b => b && b.id).map(b => ({ id: Number(b.id) }));
  const profs = parseProfessionsForSim(c.profs);

  const chosenKind = inferPriestSpecFromTalentString(talents, chosenSpec && chosenSpec.label);
  const payload = {
    name: c.name || "Character",
    class: am.className || "Priest",
    level: Number(am.level) || 60,
    talents,
    gear: { items },
    bags: bags
  };
  if (chosenKind === "Holy" || chosenKind === "Shadow") {
    payload.spec = chosenKind.toLowerCase();
  }
  if (race) payload.race = race;
  if (profs.length) payload.professions = profs;
  return JSON.stringify(payload);
}

function isResolvedSlotCompatible(targetSlotId, resolvedSlotStr, itemNameStr) {
  const s = String(resolvedSlotStr || "").trim().toLowerCase().replace(/\s+\[12\]$/, "");
  const nm = String(itemNameStr || "").toLowerCase();
  if (!s && !nm) return true;
  if (s === "head" || /\b(hat|helm|helmet|crown|cowl|hood|circlet|diadem)\b/.test(nm)) return targetSlotId === "head";
  if (s === "neck" || /\b(necklace|pendant|amulet|choker|collar)\b/.test(nm)) return targetSlotId === "neck";
  if (s === "shoulder" || s === "shoulders" || /\b(shoulders|spaulders|mantle|epaulets|pauldrons|amice)\b/.test(nm)) return targetSlotId === "shoulder";
  if (s === "back" || s === "cloak" || /\b(cloak|cape|drape|shawl)\b/.test(nm)) return targetSlotId === "back";
  if (s === "chest" || /\b(robe|robes|vestments|vest|tunic|raiment|chestguard|breastplate|hauberk)\b/.test(nm)) return targetSlotId === "chest";
  if (s === "wrist" || /\b(bracers|bracer|wrists|wristguards|cuffs|bindings)\b/.test(nm)) return targetSlotId === "wrist";
  if (s === "hands" || /\b(gloves|gauntlets|handwraps|handguards|mitts|grips)\b/.test(nm)) return targetSlotId === "hands";
  if (s === "waist" || /\b(belt|cord|sash|cinch|girdle)\b/.test(nm)) return targetSlotId === "waist";
  if (s === "legs" || /\b(pants|leggings|trousers|legplates|legwraps|kilt|skirt|breeches)\b/.test(nm)) return targetSlotId === "legs";
  if (s === "feet" || /\b(boots|sandals|slippers|treads|striders|greaves|sabatons)\b/.test(nm)) return targetSlotId === "feet";
  if (s === "finger" || s === "ring" || /\b(ring|band|signet|seal|loop|circle of)\b/.test(nm)) return targetSlotId === "ring1" || targetSlotId === "ring2";
  if (s === "trinket") return targetSlotId === "trinket1" || targetSlotId === "trinket2";
  if (s === "two-hand" || s === "main hand" || /\b(staff|stave|spire|gallowsbough|benediction|anathema)\b/.test(nm)) return targetSlotId === "mainhand";
  if (s === "one-hand") return targetSlotId === "mainhand" || targetSlotId === "offhand";
  if (s === "held in off-hand" || s === "off hand" || s === "off-hand" || s === "shield") return targetSlotId === "offhand";
  if (s === "ranged" || s === "wand" || /\b(wand|rod of|baton)\b/.test(nm)) return targetSlotId === "ranged";
  return true;
}

function isTwoHandMainHand(gearMap) {
  const mh = gearMap && gearMap.mainhand;
  if (!mh) return false;
  const nm = String(mh.name || "").toLowerCase();
  if (/\b(staff|stave|spire|gallowsbough|benediction|anathema|polearm|greatsword|greataxe|maul|halberd|spear|warstaff|quarterstaff)\b/i.test(nm)) {
    return true;
  }
  return false;
}

function renderCharacter() {
  const c = state.character;
  document.getElementById("charName").value = c.name || "";
  document.getElementById("charRaceClass").value = c.raceClass || "";
  document.getElementById("charProfs").value = c.profs || "";
  document.getElementById("charTalents").value = c.talents || "";
  document.getElementById("charReals").value = c.reals || 0;
  document.getElementById("charGold").value = c.gold || 0;

  renderLoadoutTabs();
  renderSimExportSelectors(false);

  const gear = getActiveLoadoutMap();
  let filledCount = 0;

  function slotCardHtml(slotDef) {
    const entry = gear[slotDef.id];
    const hasItem = entry && (entry.id || entry.name);
    if (hasItem) filledCount++;

    const offhandBlockedBy2H = slotDef.id === "offhand" && !hasItem && isTwoHandMainHand(gear);
    let itemHtml = offhandBlockedBy2H
      ? `<span class="pd-empty">Occupied by 2H weapon</span>`
      : `<span class="pd-empty">Empty — click to set</span>`;
    if (hasItem) {
      const ilvlBadge = entry.ilvl ? `<span class="pd-ilvl">${entry.ilvl}</span>` : "";
      if (entry.id) {
        const label = esc(entry.name || `Item #${entry.id}`);
        itemHtml = `<a class="wow-link" href="https://www.wowhead.com/forever/item=${entry.id}" data-wowhead="item=${entry.id}&domain=forever" onclick="event.preventDefault(); event.stopPropagation(); openSite('https://www.wowhead.com/forever/item=${entry.id}')">${label}</a>${ilvlBadge}`;
      } else {
        itemHtml = `<strong style="color:#fff;">${esc(entry.name)}</strong>${ilvlBadge}`;
      }
    }

    const statsLine = entry && entry.stats && entry.stats.length
      ? `<span class="pd-stats" title="${esc(entry.stats.join(" | "))}">${esc(entry.stats.slice(0, 3).join(" · "))}</span>`
      : "";
    const enchHtml = entry && entry.enchant
      ? `<span class="pd-enchant">✦ ${esc(entry.enchant)}</span>`
      : (hasItem && slotDef.enchantable && !(slotDef.id === "offhand" && isTwoHandMainHand(gear)) ? `<span class="pd-missing-ench">⚠ Missing enchant</span>` : "");

    return `
      <div class="pd-slot ${hasItem ? "filled" : ""}" onclick="openSlotModal('${slotDef.id}')">
        <span class="pd-slot-name">${slotDef.label}</span>
        <div class="pd-slot-main">${itemHtml}${statsLine}${enchHtml}</div>
        <span style="font-size:11px;color:var(--muted);">✎</span>
      </div>
    `;
  }

  document.getElementById("charPaperdoll").innerHTML = `
    <div class="pd-col">${GEAR_SLOTS.filter(s => s.col === "left").map(slotCardHtml).join("")}</div>
    <div class="pd-col">${GEAR_SLOTS.filter(s => s.col === "right").map(slotCardHtml).join("")}</div>
  `;
  document.getElementById("charPaperdollWeapons").innerHTML = GEAR_SLOTS.filter(s => s.col === "weapon").map(slotCardHtml).join("");
  document.getElementById("badge-char").textContent = `${filledCount}/${GEAR_SLOTS.length}`;

  const bags = getDeduplicatedBagItems();
  const bagCard = document.getElementById("bagItemsCard");
  if (bags.length) {
    bagCard.style.display = "block";
    document.getElementById("bagCountTag").textContent = `${bags.length} unique swap items`;
    document.getElementById("bagItemsList").innerHTML = bags.map(b => {
      const id = b.id || b;
      const lbl = esc(b.name || `Item #${id}`);
      return `<span class="tag muted" style="padding:4px 8px;"><a class="wow-link" href="https://www.wowhead.com/forever/item=${id}" data-wowhead="item=${id}&domain=forever" onclick="event.preventDefault(); openSite('https://www.wowhead.com/forever/item=${id}')">${lbl}</a></span>`;
    }).join("");
  } else {
    bagCard.style.display = "none";
  }

  updateTransmuteUI();
  setTimeout(refreshWowhead, 60);
}

function openSlotModal(slotId) {
  editingSlotId = slotId;
  const def = GEAR_SLOTS.find(s => s.id === slotId);
  const entry = getActiveLoadoutMap()[slotId] || {};
  document.getElementById("slotModalTitle").textContent = `Edit ${def ? def.label : slotId} (${(state.character.activeLoadout || "holy").toUpperCase()})`;
  document.getElementById("slotItemIdInput").value = entry.id ? String(entry.id) : "";
  document.getElementById("slotItemNameInput").value = entry.name || "";
  document.getElementById("slotEnchantInput").value = entry.enchant || "";
  document.getElementById("slotNotesInput").value = entry.notes || "";
  openModal("slotModal");
}

function extractItemId(raw) {
  if (!raw) return null;
  const m = String(raw).match(/item=(\d+)|^\s*(\d{2,7})\s*$/i);
  return m ? parseInt(m[1] || m[2], 10) : null;
}

async function saveSlotEdit(e) {
  e.preventDefault();
  if (!editingSlotId) return;
  const id = extractItemId(document.getElementById("slotItemIdInput").value.trim());
  const name = document.getElementById("slotItemNameInput").value.trim();
  const enchant = document.getElementById("slotEnchantInput").value.trim();
  const notes = document.getElementById("slotNotesInput").value.trim();
  const map = getActiveLoadoutMap();
  if (!id && !name) {
    delete map[editingSlotId];
  } else {
    map[editingSlotId] = { id, name, enchant, enchantId: extractEnchantId(enchant), notes, ilvl: null, stats: [] };
  }
  closeAllModals();
  renderCharacter();
  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  scheduleSave();
  if (id) {
    await resolveAllCharacterItems(true);
    showToast("Gear slot saved & live stats resolved!");
  } else {
    const autoHits = syncUpgradeRouteWithOwnedGear(false);
    renderUpgradeRoute();
    showToast(autoHits.length ? `Slot updated · 🎉 Checked off ${autoHits[0]} in Upgrade Route!` : "Gear slot updated!");
  }
}

function clearCurrentSlot() {
  if (!editingSlotId) return;
  delete getActiveLoadoutMap()[editingSlotId];
  closeAllModals();
  renderCharacter();
  scheduleSave();
  showToast("Slot cleared.");
}

function openImportModal() {
  const lbl = state.character.activeLoadout === "shadow" ? "Shadow (Off-Spec)" : state.character.activeLoadout === "fr" ? "Onyxia FR" : "Holy (Main Spec)";
  document.getElementById("importTargetLabel").textContent = lbl;
  document.getElementById("importText").value = "";
  openModal("importModal");
}

function mapSlotName(raw) {
  const s = String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const alias = {
    head: "head", helm: "head", "1": "head",
    neck: "neck", "2": "neck",
    shoulder: "shoulder", shoulders: "shoulder", "3": "shoulder",
    back: "back", cloak: "back", "15": "back",
    chest: "chest", robe: "chest", "5": "chest",
    wrist: "wrist", bracer: "wrist", bracers: "wrist", "9": "wrist",
    hands: "hands", gloves: "hands", "10": "hands",
    waist: "waist", belt: "waist", "6": "waist",
    legs: "legs", "7": "legs",
    feet: "feet", boots: "feet", "8": "feet",
    finger1: "ring1", ring1: "ring1", "11": "ring1",
    finger2: "ring2", ring2: "ring2", "12": "ring2",
    trinket1: "trinket1", "13": "trinket1",
    trinket2: "trinket2", "14": "trinket2",
    mainhand: "mainhand", mh: "mainhand", weapon: "mainhand", "16": "mainhand",
    offhand: "offhand", oh: "offhand", "17": "offhand",
    ranged: "ranged", wand: "ranged", relic: "ranged", "18": "ranged"
  };
  return alias[s] || null;
}

async function runCharacterImport() {
  const raw = document.getElementById("importText").value.trim();
  if (!raw) return;

  const gearMap = getActiveLoadoutMap();
  let importedCount = 0;

  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.source === "wowhub-sync") {
      closeAllModals();
      applyWowHubSyncPayload(parsed, false);
      return;
    }
    state.character.lastMsimRaw = raw;

    if (parsed.name) state.character.name = parsed.name;
    if (parsed.race || parsed.class) {
      const lvl = parsed.level ? ` (Level ${parsed.level})` : "";
      state.character.raceClass = `${parsed.race || ""} ${parsed.class || ""}${lvl}`.trim();
    }
    if (Array.isArray(parsed.professions) && parsed.professions.length) {
      state.character.profs = parsed.professions
        .map(p => (typeof p === "string" ? p : `${p.level || ""} ${p.name || ""}`.trim()))
        .join(" / ");
    }
    if (parsed.talents && typeof parsed.talents === "string") {
      const tClean = parsed.talents.trim();
      state.character.talents = `Talents: ${tClean}`;
      if (tClean.includes("-")) {
        const k = inferPriestSpecFromTalentString(tClean, "").toLowerCase();
        const existing = Array.isArray(state.character.talentSpecs) ? state.character.talentSpecs : [];
        const byKind = new Map();
        existing.forEach(sp => {
          if (sp && sp.talents && sp.talents.includes("-")) {
            const sk = inferPriestSpecFromTalentString(sp.talents, sp.label).toLowerCase();
            byKind.set(sk, { group: sk === "shadow" ? 2 : 1, label: sk === "shadow" ? "Shadow" : "Holy", talents: sp.talents.trim() });
          }
        });
        byKind.set(k, { group: k === "shadow" ? 2 : 1, label: k === "shadow" ? "Shadow" : "Holy", talents: tClean });
        const merged = [];
        if (byKind.has("holy")) merged.push(byKind.get("holy"));
        if (byKind.has("shadow")) merged.push(byKind.get("shadow"));
        byKind.forEach((v, bk) => { if (bk !== "holy" && bk !== "shadow") merged.push(v); });
        state.character.talentSpecs = merged;
      }
    }

    const itemsArr =
      (parsed.gear && Array.isArray(parsed.gear.items) && parsed.gear.items) ||
      (Array.isArray(parsed.items) && parsed.items) ||
      (Array.isArray(parsed.equipment) && parsed.equipment) ||
      null;

    if (itemsArr) {
      itemsArr.forEach((it, idx) => {
        if (!it || (!it.id && !it.itemId)) return;
        const itemId = parseInt(it.id || it.itemId, 10);
        const slotId =
          (it.slot != null && mapSlotName(it.slot)) ||
          (it.slotId != null && mapSlotName(it.slotId)) ||
          WOWSIMS_ORDER[idx] ||
          null;
        if (slotId && itemId) {
          const enchId = it.enchant ? String(it.enchant) : "";
          gearMap[slotId] = {
            id: itemId,
            name: it.name || "",
            enchantId: enchId,
            enchant: it.enchantName || (enchId ? `Enchant #${enchId}` : ""),
            notes: "Imported via /msim",
            ilvl: null,
            stats: []
          };
          importedCount++;
        }
      });
    } else {
      const obj = parsed.equipment || parsed.slots || parsed.gear || {};
      Object.entries(obj).forEach(([k, val]) => {
        const slotId = mapSlotName(k);
        if (!slotId || !val) return;
        const itemId = parseInt(typeof val === "object" ? (val.id || val.itemId) : val, 10);
        if (itemId) {
          const enchId = typeof val === "object" && val.enchant ? String(val.enchant) : "";
          gearMap[slotId] = {
            id: itemId,
            name: (typeof val === "object" && val.name) || "",
            enchantId: enchId,
            enchant: (typeof val === "object" && val.enchantName) || (enchId ? `Enchant #${enchId}` : ""),
            notes: "Imported via JSON",
            ilvl: null,
            stats: []
          };
          importedCount++;
        }
      });
    }

    const rawBags =
      (parsed.bags && Array.isArray(parsed.bags.items) && parsed.bags.items) ||
      (Array.isArray(parsed.bags) && parsed.bags) ||
      (Array.isArray(parsed.bagItems) && parsed.bagItems) ||
      [];
    // Always replace previous bag items on a new /msim import so sold/banked gear never lingers
    state.character.bagItems = rawBags
      .map(b => (typeof b === "object" ? { id: parseInt(b.id || b.itemId, 10), name: b.name || "" } : { id: parseInt(b, 10), name: "" }))
      .filter(b => b.id && !isNaN(b.id));
  } catch (_) {
    const matches = [...raw.matchAll(/item=(\d+)/gi)].map(m => parseInt(m[1], 10));
    matches.slice(0, WOWSIMS_ORDER.length).forEach((id, idx) => {
      gearMap[WOWSIMS_ORDER[idx]] = { id, name: "", enchant: "", enchantId: "", notes: "Imported from links", ilvl: null, stats: [] };
      importedCount++;
    });
  }

  closeAllModals();
  renderCharacter();
  scheduleSave();

  if (importedCount > 0) {
    showToast(`Imported ${importedCount} slots — resolving live WoW: Forever stats...`);
    await resolveAllCharacterItems(false);
  } else {
    showToast("No item IDs found — check pasted /msim JSON.");
  }
}

function clearBagItems() {
  state.character.bagItems = [];
  renderCharacter();
  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  scheduleSave();
  showToast("Cleared imported bag items & refreshed Upgrade Route.");
}

function openArmoryForChar() {
  const name = (state.character.name || "").trim();
  if (name && name.includes(" ")) {
    const slug = name.toLowerCase().replace(/\s+/g, "-");
    openSite(`https://worldofwarcraft.blizzard.com/en-us/forever/us/armory/character/${encodeURIComponent(slug)}`);
  } else {
    openSite("https://worldofwarcraft.blizzard.com/en-us/forever/us/armory", "site_ba");
    showToast("Tip: Enter your full First + Last name for a direct Armory link!");
  }
}

/* ============================================================================
   RAID PREP HUB
   ============================================================================ */
function switchRaidTab(tabKey) {
  state.activeRaidTab = tabKey;
  ["barrow", "hyjal", "onyxia", "prep"].forEach(k => {
    document.getElementById(`raidTab-${k}`).classList.toggle("active", k === tabKey);
  });
  const isPrep = tabKey === "prep";
  document.getElementById("raidBossesView").style.display = isPrep ? "none" : "block";
  document.getElementById("raidPrepView").style.display = isPrep ? "block" : "none";
  if (isPrep) renderRaidPrepSubtab();
  else renderRaidBosses();
  scheduleSave();
}

function setBossFilter(f, btn) {
  bossFilter = f;
  document.querySelectorAll("#bossFilterTabs .pill-tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderRaidBosses();
}

function updateRaidBadge() {
  const allBossIds = [...RAIDS.barrow.bosses.map(b => b.id), ...RAIDS.hyjal.bosses.map(b => b.id), "ony_p3"];
  const killed = allBossIds.filter(id => state.bossKills && state.bossKills[id]).length;
  document.getElementById("badge-raid").textContent = `${killed}/${allBossIds.length}`;
}


function getBossUpgradeMatches(bossName, raidName) {
  const ur = ensureUpgradeRoutesState();
  const sp = ur.activeSpec === "shadow" ? "shadow" : "holy";
  const steps = (ur[sp] && ur[sp].steps) || [];
  const cleanBoss = String(bossName || "").replace(/^\d+\.\s*/, "").replace(/\s*—.*$/, "").trim().toLowerCase();
  const cleanRaid = String(raidName || "").toLowerCase();
  if (!cleanBoss || cleanBoss.length < 3) return [];

  // Match boss name (or first significant word like "chillhowl", "kathris", "onyxia")
  const tokens = cleanBoss.split(/\s+/).filter(w => w.length >= 4 && !/^(phase|elder|ancient|tracker|council|the|ground|airborne|landing|execute)$/i.test(w));
  return steps.filter(s => {
    if (s.done) return false;
    const src = String(s.source || "").toLowerCase();
    if (!src) return false;
    if (src.includes(cleanBoss)) return true;
    if (cleanRaid.includes("onyxia") && src.includes("onyxia")) return true;
    return tokens.some(tk => src.includes(tk));
  });
}

function jumpToRaidUpgrades() {
  routeFilter = "Raid";
  switchMode("route");
  document.querySelectorAll("#routeCategoryFilters .pill-tab").forEach(b => {
    b.classList.toggle("active", b.textContent.trim() === "Raids");
  });
  renderUpgradeRoute();
}


const WATCHERS_SHARDS = [
  { id: "bd_chillhowl", label: "Chillhowl Shard" },
  { id: "bd_tangleclaw", label: "Tangleclaw Shard" },
  { id: "bd_khalith", label: "Khalith Shard" },
  { id: "bd_well", label: "Well of Sorrow Shard" },
  { id: "bd_amethrax", label: "Amethrax Shard" }
];

function ensureWatchersState() {
  if (!state.watchersRep) state.watchersRep = defaultState().watchersRep;
  if (!state.watchersRep.shards) state.watchersRep.shards = {};
  return state.watchersRep;
}

function setWatchersStanding(val) {
  ensureWatchersState().standing = val;
  renderRaidBosses();
  scheduleSave();
}

function setWatchersRepNum(val) {
  ensureWatchersState().currentRep = Math.max(0, parseInt(val, 10) || 0);
  scheduleSave();
}

function toggleWatchersShard(id) {
  const wr = ensureWatchersState();
  wr.shards[id] = !wr.shards[id];
  renderRaidBosses();
  scheduleSave();
}

function toggleWatchersFlag(flag) {
  const wr = ensureWatchersState();
  wr[flag] = !wr[flag];
  renderRaidBosses();
  scheduleSave();
}

function buildWatchersTrackerHtml() {
  const wr = ensureWatchersState();
  const shardCount = WATCHERS_SHARDS.filter(s => wr.shards[s.id]).length;
  const maxByStanding = { Neutral: 3000, Friendly: 6000, Honored: 12000, Revered: 21000, Exalted: 999 };
  const cap = maxByStanding[wr.standing] || 6000;
  const doorReady = wr.brooch || (shardCount >= 5 && wr.filigree);
  return `
    <div class="watchers-card">
      <div class="watchers-head">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="color:#fff;font-size:13.5px;">🦉 The Watchers Rep &amp; Vord'anaar Prison Unlock</strong>
          <span class="tag ${doorReady ? "green" : "shadow"}">${doorReady ? "Prison Door Ready ✓" : `${shardCount}/5 Shards · ${esc(wr.standing)}`}</span>
        </div>
        <div class="watchers-controls">
          <select onchange="setWatchersStanding(this.value)" style="padding:4px 7px;border-radius:6px;border:1px solid var(--border);background:#0a0d15;color:var(--gold);font-size:11.5px;font-weight:700;">
            ${["Neutral", "Friendly", "Honored", "Revered", "Exalted"].map(st => `<option value="${st}" ${wr.standing === st ? "selected" : ""}>${st}</option>`).join("")}
          </select>
          <input type="number" min="0" max="${cap}" value="${wr.currentRep || 0}" oninput="setWatchersRepNum(this.value)" title="Current numeric reputation" style="width:74px;padding:4px 6px;border-radius:6px;border:1px solid var(--border);background:#0a0d15;color:#fff;font-size:11.5px;" />
          <span style="font-size:11px;color:var(--muted);">/ ${cap.toLocaleString()}</span>
          <button class="mini-btn gold" onclick="copySimple('/way #1452 52.89 40.38 Nelanna Keeneye', 'Copied Nelanna Keeneye (Watchers QM) /way!')">📍 Nelanna Keeneye /way</button>
        </div>
      </div>
      <div class="watchers-shards-row">
        ${WATCHERS_SHARDS.map(s => `
          <button type="button" class="shard-chip ${wr.shards[s.id] ? "have" : ""}" onclick="toggleWatchersShard('${s.id}')">
            ${wr.shards[s.id] ? "✓" : "○"} ${esc(s.label)}
          </button>
        `).join("")}
        <button type="button" class="shard-chip gold-chip ${wr.filigree ? "have" : ""}" onclick="toggleWatchersFlag('filigree')" title="Sold by Nelanna Keeneye at Honored">
          ${wr.filigree ? "✓" : "○"} Intricate Filigree (Honored)
        </button>
        <button type="button" class="shard-chip gold-chip ${wr.brooch ? "have" : ""}" onclick="toggleWatchersFlag('brooch')" title="Unlocks the 3 Vord'anaar Prison bosses">
          ${wr.brooch ? "✓" : "○"} Brooch of the Wardens
        </button>
      </div>
      <div style="font-size:11.2px;color:var(--muted);">
        <strong style="color:#cbd5e1;">Rep Tips:</strong> Trash gives rep up to <strong>Friendly</strong>; bosses &amp; <strong>Unsullied Owl Statuette</strong> (+1,500 rep) push you to <strong>Honored</strong> (Prison Door) → <strong>Exalted</strong> (Watchers Ring BiS).
      </div>
    </div>
  `;
}

function renderRaidBosses() {
  const key = state.activeRaidTab && RAIDS[state.activeRaidTab] ? state.activeRaidTab : "barrow";
  const raid = RAIDS[key];
  const kills = state.bossKills || {};
  const notes = state.bossNotes || {};

  document.getElementById("raidBannerMount").innerHTML = `
    <div class="raid-banner">
      <div class="raid-banner-info">
        <h3>${esc(raid.name)} <span class="tag accent" style="margin-left:6px;">${esc(raid.subtitle)}</span></h3>
        <p>${esc(raid.desc)}</p>
      </div>
      <div class="raid-banner-actions">
        <button class="mini-btn gold" onclick="copySimple('${esc(raid.wayCmd)}', 'Copied entrance /way!')">📍 ${esc(raid.wayLabel)}</button>
        ${raid.links.map(l => `<button class="mini-btn accent" onclick="openSite('${esc(l.url)}')">${esc(l.label)} ↗</button>`).join("")}
      </div>
    </div>
    ${key === "barrow" ? buildWatchersTrackerHtml() : ""}
  `;

  const list = raid.bosses.filter(b => {
    const isKilled = !!kills[b.id];
    if (bossFilter === "remaining" && isKilled) return false;
    if (bossFilter === "killed" && !isKilled) return false;
    return true;
  });

  if (!list.length) {
    document.getElementById("bossGrid").innerHTML = `<div class="card"><div class="card-body" style="text-align:center;color:var(--muted);">No bosses match this filter.</div></div>`;
    updateRaidBadge();
    return;
  }

  document.getElementById("bossGrid").innerHTML = list.map(b => {
    const killed = !!kills[b.id];
    const isLocked = b.status === "locked";
    const userNote = notes[b.id] || "";
    const tagClass = isLocked ? "shadow" : killed ? "green" : "fire";
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`wow forever ${raid.name} ${b.name.replace(/^\d+\.\s*/, "")} guide`)}`;
    const wingBadge = b.wing ? `<span class="tag muted">${esc(b.wing)}</span>` : "";
    const bossUpgrades = getBossUpgradeMatches(b.name, raid.name);
    const upgradeBadge = bossUpgrades.length
      ? `<button type="button" class="boss-upgrade-pill" onclick="jumpToRaidUpgrades()" title="${esc(bossUpgrades.map(u => u.item + (u.gain ? ' (' + u.gain + ')' : '')).join(' · '))}">🎯 ${bossUpgrades.length} Upgrade${bossUpgrades.length === 1 ? "" : "s"}</button>`
      : "";
    const consumesHtml = b.consumes
      ? `<div class="boss-consumes-line"><strong>🧪 Prep / Consumes:</strong> ${esc(b.consumes)}</div>`
      : "";
    const trashHtml = b.trash
      ? `<div class="boss-trash-line"><strong>🧭 Trash / Event:</strong> ${esc(b.trash)}</div>`
      : "";
    const tipsHtml = Array.isArray(b.raidTips) && b.raidTips.length
      ? `<ul class="boss-tips-list">${b.raidTips.map(t => `<li>${esc(t)}</li>`).join("")}</ul>`
      : "";

    return `
      <div class="boss-card ${killed ? "killed" : ""} ${isLocked ? "locked" : ""}">
        <div class="boss-head">
          <div class="boss-title-wrap">
            <input type="checkbox" ${killed ? "checked" : ""} title="Mark boss/phase cleared this week" onchange="toggleBossKill('${b.id}', this.checked)" />
            <span class="boss-title">${esc(b.name)}</span>
          </div>
          <div class="boss-meta-bar">
            ${upgradeBadge}
            ${wingBadge}
            <span class="tag ${tagClass}">${killed ? "Cleared ✓" : esc(b.tag)}</span>
          </div>
        </div>
        <div class="boss-body">
          ${consumesHtml}
          ${trashHtml}
          ${tipsHtml}
          <div class="boss-line"><strong>Holy Priest:</strong> ${esc(b.holy)}</div>
          <div class="boss-line danger-line"><strong>Watch Out:</strong> ${esc(b.danger)}</div>
          <input type="text" class="boss-notes-input" placeholder="My guild strat / tank assignment / CD notes..." value="${esc(userNote)}" oninput="updateBossNote('${b.id}', this.value)" />
        </div>
        <div class="boss-foot">
          <div class="boss-links">
            <button class="mini-btn accent" onclick="openSite('${esc(b.guideUrl)}')">${esc(b.guideLabel)}</button>
            <button class="mini-btn" onclick="openSite('${esc(ytUrl)}')">▶ YouTube</button>
          </div>
          <div class="boss-foot-right">
            <button class="mini-btn gold" onclick="quickCopyBoss('${key}','${b.id}')" title="1-click copy boss strats (uses your selected export format)">📋 Copy</button>
            <button class="mini-btn" onclick="openRaidExportModal('${b.id}')" title="Customize export format / copy WoW /raid chat lines for this boss">📤</button>
            <button class="mini-btn purple" onclick="askBossById('${key}','${b.id}')">✨ Ask Gemini</button>
          </div>
        </div>
      </div>
    `;
  }).join("");

  updateRaidBadge();
}

function toggleBossKill(bossId, val) {
  if (!state.bossKills) state.bossKills = {};
  state.bossKills[bossId] = val;
  renderRaidBosses();
  scheduleSave();
}
function updateBossNote(bossId, val) {
  if (!state.bossNotes) state.bossNotes = {};
  state.bossNotes[bossId] = val;
  scheduleSave();
}
function askBossById(raidKey, bossId) {
  const raid = RAIDS[raidKey];
  const boss = raid && raid.bosses.find(b => b.id === bossId);
  if (!boss) return;
  askGeminiForBoss(raid.name, boss.name.replace(/^\d+\.\s*/, ""), (state.bossNotes && state.bossNotes[bossId]) || "");
}
function resetWeeklyKills() {
  state.bossKills = {};
  renderRaidBosses();
  scheduleSave();
  showToast("Weekly raid boss kills reset!");
}

/* ============================================================================
   RAID STRAT EXPORTER
   ============================================================================ */
let activeExportRaidKey = "hyjal";
let lastExportFullText = "";
let lastExportChunks = [];
let lastExportWowLines = [];

function getActiveRaidKeyForExport() {
  return (state.activeRaidTab && RAIDS[state.activeRaidTab]) ? state.activeRaidTab : "hyjal";
}

function getRaidExportFormat() {
  const f = state.raidExportFormat || "discord";
  return ["discord", "wow", "tldr"].includes(f) ? f : "discord";
}

function splitIntoWowChatLines(prefix, text, maxLen = 240) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const full = `${prefix}${clean}`;
  if (full.length <= maxLen) return [full];

  const out = [];
  const words = clean.split(" ");
  let cur = prefix;
  for (const w of words) {
    if ((cur + (cur === prefix ? "" : " ") + w).length <= maxLen) {
      cur += (cur === prefix ? "" : " ") + w;
    } else {
      if (cur.trim() && cur !== prefix) out.push(cur.trim());
      cur = `${prefix}(cont.) ${w}`;
    }
  }
  if (cur.trim() && cur !== prefix) out.push(cur.trim());
  return out;
}

function formatBossDiscord(b, opts) {
  const notes = (state.bossNotes && state.bossNotes[b.id]) ? state.bossNotes[b.id].trim() : "";
  const wingPart = b.wing ? ` (${b.wing})` : "";
  const lines = [`### ${b.name}${wingPart}`];
  if (opts.consumes && b.consumes) lines.push(`> **Consumes / Prep:** ${b.consumes}`);
  if (opts.mechanics && b.trash) lines.push(`* **Trash / Event:** ${b.trash}`);
  if (opts.mechanics && Array.isArray(b.raidTips)) {
    b.raidTips.forEach(t => lines.push(`* ${t}`));
  }
  if (opts.holy && b.holy) lines.push(`* **Healers / Holy Priest:** ${b.holy}`);
  if (opts.danger && b.danger) lines.push(`* **Watch Out:** ${b.danger}`);
  if (opts.notes && notes) lines.push(`* **Guild Notes:** ${notes}`);
  return lines.join("\n");
}

function formatBossTldr(b, opts) {
  const notes = (state.bossNotes && state.bossNotes[b.id]) ? state.bossNotes[b.id].trim() : "";
  const shortName = b.name;
  const parts = [];
  if (opts.consumes && b.consumes) parts.push(`Prep: ${b.consumes}`);
  if (opts.mechanics && Array.isArray(b.raidTips) && b.raidTips.length) {
    parts.push(b.raidTips.slice(0, 2).join(" "));
  }
  if (opts.danger && b.danger) parts.push(`Avoid: ${b.danger}`);
  if (opts.holy && b.holy) parts.push(`Healers: ${b.holy}`);
  if (opts.notes && notes) parts.push(`Note: ${notes}`);
  return `${shortName} — ${parts.join(" | ")}`;
}

function formatBossWowLines(b, opts) {
  const notes = (state.bossNotes && state.bossNotes[b.id]) ? state.bossNotes[b.id].trim() : "";
  const tag = `[${b.name.replace(/^\d+\.\s*/, "")}] `;
  const lines = [];
  if (opts.consumes && b.consumes) {
    lines.push(...splitIntoWowChatLines(tag, `Prep: ${b.consumes}`));
  }
  if (opts.mechanics && b.trash) {
    lines.push(...splitIntoWowChatLines(tag, `Trash/Event: ${b.trash}`));
  }
  if (opts.mechanics && Array.isArray(b.raidTips)) {
    b.raidTips.forEach(t => {
      lines.push(...splitIntoWowChatLines(tag, t));
    });
  }
  if (opts.holy && b.holy) {
    lines.push(...splitIntoWowChatLines(tag, `Healers: ${b.holy}`));
  }
  if (opts.danger && b.danger) {
    lines.push(...splitIntoWowChatLines(tag, `WATCH OUT: ${b.danger}`));
  }
  if (opts.notes && notes) {
    lines.push(...splitIntoWowChatLines(tag, `Note: ${notes}`));
  }
  return lines;
}

function splitDiscordMessages(blocks, headerLine, maxChars = 1950) {
  const chunks = [];
  let cur = headerLine ? headerLine + "\n\n" : "";
  for (const blk of blocks) {
    if (!blk) continue;
    const candidate = cur ? `${cur}${blk}\n\n` : `${blk}\n\n`;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (cur.trim()) chunks.push(cur.trim());
      cur = `${blk}\n\n`;
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

function buildRaidExportBundle(raidKey, scopeId, fmt, opts) {
  const raid = RAIDS[raidKey];
  if (!raid) return { text: "", chunks: [], wowLines: [], bossCount: 0 };
  const kills = state.bossKills || {};
  let targets = [];

  if (scopeId && scopeId !== "ALL") {
    const found = raid.bosses.find(b => b.id === scopeId);
    if (found) targets = [found];
  } else {
    targets = raid.bosses.filter(b => {
      if (opts.onlyRemaining && kills[b.id]) return false;
      if (opts.skipLocked && b.status === "locked") return false;
      return true;
    });
  }

  if (!targets.length) {
    return { text: "(No bosses match the current filter/options.)", chunks: [], wowLines: [], bossCount: 0 };
  }

  if (fmt === "wow") {
    const wowLines = [];
    targets.forEach(b => {
      wowLines.push(...formatBossWowLines(b, opts));
    });
    return { text: wowLines.join("\n"), chunks: [], wowLines, bossCount: targets.length };
  }

  if (fmt === "tldr") {
    const header = scopeId === "ALL" ? `${raid.name} — Quick Strat TL;DR (${targets.length} Bosses)` : "";
    const blocks = targets.map(b => formatBossTldr(b, opts));
    const text = (header ? header + "\n" : "") + blocks.join("\n");
    const chunks = text.length > 1950 ? splitDiscordMessages(blocks, header, 1950) : [];
    return { text, chunks, wowLines: [], bossCount: targets.length };
  }

  const header = scopeId === "ALL"
    ? `## ⚔️ ${raid.name} — Raid Strats (${targets.length} Bosses)\n*${raid.subtitle}*`
    : "";
  const blocks = targets.map(b => formatBossDiscord(b, opts));
  const text = (header ? header + "\n\n" : "") + blocks.join("\n\n");
  const chunks = text.length > 1950 ? splitDiscordMessages(blocks, header, 1950) : [];
  return { text, chunks, wowLines: [], bossCount: targets.length };
}

function quickCopyBoss(raidKey, bossId) {
  const raid = RAIDS[raidKey];
  const boss = raid && raid.bosses.find(b => b.id === bossId);
  if (!boss) return;
  const fmt = getRaidExportFormat();
  const bundle = buildRaidExportBundle(raidKey, bossId, fmt, {
    mechanics: true, consumes: true, danger: true, holy: true, notes: true,
    onlyRemaining: false, skipLocked: false
  });
  window.wowHub.copyText(bundle.text);
  const fmtLabel = fmt === "wow" ? "WoW /raid" : fmt === "tldr" ? "TL;DR" : "Discord";
  showToast(`📋 Copied ${boss.name} (${fmtLabel})!`);
}

function quickCopyActiveRaid() {
  const key = getActiveRaidKeyForExport();
  const raid = RAIDS[key];
  if (!raid) return;
  const fmt = getRaidExportFormat();
  const bundle = buildRaidExportBundle(key, "ALL", fmt, {
    mechanics: true, consumes: true, danger: true, holy: true, notes: true,
    onlyRemaining: bossFilter === "remaining", skipLocked: true
  });
  if (!bundle.bossCount) {
    showToast("No bosses matched to copy.");
    return;
  }
  window.wowHub.copyText(bundle.text);
  const fmtLabel = fmt === "wow" ? "WoW /raid" : fmt === "tldr" ? "TL;DR" : "Discord";
  const splitHint = bundle.chunks.length > 1 ? ` · >2k chars: use 📤 Export for Discord Part buttons` : "";
  showToast(`📋 Copied ${bundle.bossCount} ${raid.name} bosses (${fmtLabel})${splitHint}`);
}

function openRaidExportModal(bossId) {
  activeExportRaidKey = getActiveRaidKeyForExport();
  const raid = RAIDS[activeExportRaidKey];
  if (!raid) return;

  document.getElementById("reModalTitle").textContent = `📤 Export Raid Strats — ${raid.name}`;
  const sel = document.getElementById("reScopeSelect");
  sel.innerHTML = [
    `<option value="ALL">All Bosses in ${esc(raid.name)} (${raid.bosses.length})</option>`,
    ...raid.bosses.map(b => `<option value="${esc(b.id)}">${esc(b.name)}${b.wing ? ` — ${esc(b.wing)}` : ""}</option>`)
  ].join("");
  sel.value = bossId || "ALL";

  document.getElementById("reOnlyRemaining").checked = (bossFilter === "remaining");
  document.getElementById("reSkipLocked").checked = true;

  updateRaidExportFormatTabs();
  refreshRaidExportPreview();
  openModal("raidExportModal");
}

function updateRaidExportFormatTabs() {
  const fmt = getRaidExportFormat();
  ["discord", "wow", "tldr"].forEach(k => {
    const btn = document.getElementById(`reFmt-${k}`);
    if (btn) btn.classList.toggle("active", k === fmt);
  });
}

function setRaidExportFormat(fmt) {
  state.raidExportFormat = fmt;
  updateRaidExportFormatTabs();
  refreshRaidExportPreview();
  scheduleSave();
}

function refreshRaidExportPreview() {
  const scopeId = document.getElementById("reScopeSelect").value || "ALL";
  const isAll = scopeId === "ALL";
  document.getElementById("reOnlyRemWrap").style.display = isAll ? "inline-flex" : "none";
  document.getElementById("reSkipLockWrap").style.display = isAll ? "inline-flex" : "none";

  const opts = {
    mechanics: document.getElementById("reIncMechanics").checked,
    consumes: document.getElementById("reIncConsumes").checked,
    danger: document.getElementById("reIncDanger").checked,
    holy: document.getElementById("reIncHoly").checked,
    notes: document.getElementById("reIncNotes").checked,
    onlyRemaining: document.getElementById("reOnlyRemaining").checked,
    skipLocked: document.getElementById("reSkipLocked").checked
  };

  const fmt = getRaidExportFormat();
  const bundle = buildRaidExportBundle(activeExportRaidKey, scopeId, fmt, opts);
  lastExportFullText = bundle.text;
  lastExportChunks = bundle.chunks;
  lastExportWowLines = bundle.wowLines;

  const statsEl = document.getElementById("reStatsLine");
  const chunkBar = document.getElementById("reChunkBar");
  const textWrap = document.getElementById("reTextPreviewWrap");
  const wowWrap = document.getElementById("reWowLinesWrap");

  if (fmt === "wow") {
    textWrap.style.display = "none";
    wowWrap.style.display = "block";
    statsEl.innerHTML = `<strong style="color:#fff;">${bundle.bossCount}</strong> boss(es) · <strong style="color:var(--gold);">${bundle.wowLines.length}</strong> WoW chat line(s) (all ≤240 chars)`;
    chunkBar.innerHTML = "";
    const mount = document.getElementById("reWowLinesMount");
    if (!bundle.wowLines.length) {
      mount.innerHTML = `<div style="color:var(--muted);padding:12px;text-align:center;">Nothing selected to export.</div>`;
    } else {
      mount.innerHTML = bundle.wowLines.map((ln, idx) => `
        <div class="wow-chat-line-row">
          <div class="wow-chat-line-text">${esc(ln)}</div>
          <div class="wow-chat-line-meta">
            <span class="tag muted">${ln.length}/240</span>
            <button type="button" class="mini-btn gold" onclick="copyWowChatLine(${idx})">Copy</button>
          </div>
        </div>
      `).join("");
    }
  } else {
    textWrap.style.display = "block";
    wowWrap.style.display = "none";
    document.getElementById("rePreviewText").value = bundle.text;
    const len = bundle.text.length;
    const warn = len > 2000
      ? ` · <span style="color:var(--gold);">Exceeds 2,000-char Discord limit — use Part buttons →</span>`
      : ` · <span style="color:var(--green);">Fits in 1 Discord message ✓</span>`;
    statsEl.innerHTML = `<strong style="color:#fff;">${bundle.bossCount}</strong> boss(es) · <strong>${len.toLocaleString()}</strong> chars${warn}`;
    if (bundle.chunks.length > 1) {
      chunkBar.innerHTML = bundle.chunks.map((c, idx) =>
        `<button type="button" class="mini-btn accent" onclick="copyExportChunk(${idx})" title="${c.length} chars">Copy Part ${idx + 1}/${bundle.chunks.length}</button>`
      ).join("");
    } else {
      chunkBar.innerHTML = "";
    }
  }
}

function copyCurrentRaidExport() {
  if (!lastExportFullText) {
    showToast("Nothing to copy!");
    return;
  }
  window.wowHub.copyText(lastExportFullText);
  showToast("📋 Copied full raid strats to clipboard!");
}

function copyExportChunk(idx) {
  const chunk = lastExportChunks[idx];
  if (!chunk) return;
  window.wowHub.copyText(chunk);
  showToast(`📋 Copied Discord Part ${idx + 1}/${lastExportChunks.length} (${chunk.length} chars)!`);
}

function copyWowChatLine(idx) {
  const ln = lastExportWowLines[idx];
  if (!ln) return;
  window.wowHub.copyText(ln);
  showToast(`📋 Copied line ${idx + 1}/${lastExportWowLines.length} — paste into /raid!`);
}

function renderRaidPrepSubtab() {
  let unbuffed = 0;
  document.getElementById("frBody").innerHTML = (state.frItems || []).map(r => {
    if (r.have) unbuffed += Number(r.fr) || 0;
    return `
      <tr class="${r.have ? "done" : ""}">
        <td style="text-align:center;" class="keep-bright"><input type="checkbox" ${r.have ? "checked" : ""} onchange="toggleFr('${r.id}', this.checked)" /></td>
        <td style="font-weight:700;color:#fff;">${esc(r.slot)}</td>
        <td>${esc(r.item)}</td>
        <td style="font-weight:700;color:var(--fire);">+${r.fr} FR</td>
        <td style="color:var(--muted);">${esc(r.source)}</td>
        <td style="text-align:right;" class="keep-bright">${r.custom ? `<button class="mini-btn danger" onclick="deleteFr('${r.id}')">×</button>` : ""}</td>
      </tr>
    `;
  }).join("");

  const buffed = unbuffed + 60;
  document.getElementById("frUnbuffedVal").textContent = `${unbuffed} FR`;
  document.getElementById("frBuffedVal").textContent = `${buffed} FR`;
  document.getElementById("frBuffedVal").style.color = buffed >= 135 ? "var(--green)" : "var(--gold)";
  document.getElementById("frStatusSub").textContent = buffed >= 135 ? "✓ Safe Onyxia target hit (135+)" : `Need ${135 - buffed} more FR for 135+ floor`;
  document.getElementById("frFoot").innerHTML = `
    <tr>
      <td colspan="3" style="color:var(--muted);">Total w/ Alliance Paladin Fire Resistance Aura (+60 FR)</td>
      <td style="color:var(--fire);">${unbuffed} Unbuffed</td>
      <td colspan="2" style="color:${buffed >= 135 ? "var(--green)" : "var(--gold)"};">${buffed} Total Buffed FR</td>
    </tr>
  `;

  document.getElementById("consumeGrid").innerHTML = CONSUME_BUCKETS.map(b => {
    const rows = b.items.filter(it => {
      if (consumeFilter === "holy") return it.spec === "holy" || it.spec === "both";
      if (consumeFilter === "shadow") return it.spec === "shadow" || it.spec === "both";
      return true;
    });
    if (!rows.length) return "";
    return `
      <div class="macro-box">
        <div class="macro-head">
          <strong style="color:#fff;font-size:13px;">${b.title}</strong>
          <span class="tag ${b.tag}">${b.tagLabel}</span>
        </div>
        <div style="font-size:11.5px;color:var(--muted);">${b.desc}</div>
        <table>
          <tbody>
            ${rows.map(it => {
              const checked = !!state.consumeChecked[it.id];
              const sTag = it.spec === "holy" ? "holy" : it.spec === "shadow" ? "shadow" : "accent";
              return `
                <tr class="${checked ? "done" : ""}">
                  <td style="width:28px;" class="keep-bright"><input type="checkbox" ${checked ? "checked" : ""} onchange="toggleConsume('${it.id}', this.checked)" /></td>
                  <td><strong style="color:#fff;">${esc(it.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(it.effect)}</div></td>
                  <td style="text-align:right;"><span class="tag ${sTag}">${it.spec === "both" ? "Shared" : it.spec}</span></td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }).join("");
}

function toggleFr(id, have) { const r = state.frItems.find(x => x.id === id); if (r) { r.have = have; renderRaidPrepSubtab(); scheduleSave(); } }
function openAddFrModal() { openModal("frModal"); }
function saveNewFr(e) {
  e.preventDefault();
  state.frItems.push({ id: "fr_" + Date.now(), slot: document.getElementById("frSlotInput").value.trim(), item: document.getElementById("frItemInput").value.trim(), fr: parseInt(document.getElementById("frValInput").value, 10) || 10, source: document.getElementById("frSourceInput").value.trim(), have: true, custom: true });
  e.target.reset(); closeAllModals(); renderRaidPrepSubtab(); scheduleSave(); showToast("Added custom FR piece!");
}
function deleteFr(id) { state.frItems = state.frItems.filter(x => x.id !== id); renderRaidPrepSubtab(); scheduleSave(); }
function setConsumeFilter(f, btn) { consumeFilter = f; btn.parentElement.querySelectorAll(".pill-tab").forEach(b => b.classList.remove("active")); btn.classList.add("active"); renderRaidPrepSubtab(); }
function toggleConsume(id, checked) { state.consumeChecked[id] = checked; renderRaidPrepSubtab(); scheduleSave(); }
function copyPawn(spec) { window.wowHub.copyText(PAWN_STRINGS[spec]); showToast(`Copied ${spec.toUpperCase()} Pawn string!`); }

/* ============================================================================
   UPGRADE ROUTE TRACKER
   ============================================================================ */
function ensureUpgradeRoutesState() {
  if (!state.upgradeRoutes) {
    state.upgradeRoutes = defaultState().upgradeRoutes;
  }
  ["holy", "shadow"].forEach(sp => {
    if (!state.upgradeRoutes[sp]) {
      state.upgradeRoutes[sp] = { updatedAt: 0, equippedScore: "", summary: "", sourceUrl: "", rawNotes: "", steps: [], history: [] };
    }
    if (!Array.isArray(state.upgradeRoutes[sp].steps)) state.upgradeRoutes[sp].steps = [];
    if (!Array.isArray(state.upgradeRoutes[sp].history)) state.upgradeRoutes[sp].history = [];
  });
  return state.upgradeRoutes;
}

function getActiveRouteObj() {
  const ur = ensureUpgradeRoutesState();
  const sp = ur.activeSpec === "shadow" ? "shadow" : "holy";
  return ur[sp];
}

function normalizeItemKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[’'`]/g, "'")
    .replace(/[^a-z0-9']+/g, " ")
    .trim();
}

function getOwnedGearLookupForSpec(targetSpec) {
  const sp = targetSpec === "shadow" ? "shadow" : "holy";
  const c = (state && state.character) || {};
  const loadouts = c.loadouts || {};
  const equippedSet = new Set();
  const otherSpecMap = new Map(); // normalizedName -> "Holy" | "Shadow" | "Onyxia FR"
  const bagSet = new Set();

  function addKeysToSet(it, setObj) {
    if (!it) return;
    if (it.name && !/^Item #\d+$/i.test(it.name)) {
      setObj.add(normalizeItemKey(it.name));
    }
    if (it.id) {
      const pix = PIX_XIZZIX_CASTER_ITEMS.find(p => p.id === Number(it.id));
      if (pix) setObj.add(normalizeItemKey(pix.name));
    }
  }

  const primaryLoadoutKey = getLoadoutKeyForRouteRole(sp, c);
  // 1. Items equipped in THIS spec's own loadout (supports dynamic Equipment Manager setId keys)
  if (primaryLoadoutKey && loadouts[primaryLoadoutKey]) {
    Object.values(loadouts[primaryLoadoutKey] || {}).forEach(it => addKeysToSet(it, equippedSet));
  }

  // 2. Items equipped in OTHER loadouts (never falsely marked "Equipped" on this spec!)
  Object.keys(loadouts).forEach(lk => {
    if (lk === primaryLoadoutKey) return;
    const lbl = getLoadoutDisplayName(lk, c);
    Object.values(loadouts[lk] || {}).forEach(it => {
      if (!it) return;
      const keys = [];
      if (it.name && !/^Item #\d+$/i.test(it.name)) keys.push(normalizeItemKey(it.name));
      if (it.id) {
        const pix = PIX_XIZZIX_CASTER_ITEMS.find(p => p.id === Number(it.id));
        if (pix) keys.push(normalizeItemKey(pix.name));
      }
      keys.forEach(k => {
        if (k && !equippedSet.has(k) && !otherSpecMap.has(k)) {
          otherSpecMap.set(k, lbl);
        }
      });
    });
  });

  // 3. Items in imported bags
  (c.bagItems || []).forEach(b => addKeysToSet(b, bagSet));

  return { equippedSet, otherSpecMap, bagSet };
}

function normalizeEnchantCore(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\([^\x29]*\)/g, "")
    .replace(/^enchant\s+(head|neck|necklace|shoulder|back|cloak|chest|bracer|wrist|gloves?|hands?|legs?|boots?|feet|weapon|2h\s*weapon|off[- ]?hand)\s*[-—:]\s*/i, "")
    .replace(/^(lesser\s+)?arcanum\s+of\s+/i, "")
    .replace(/[^a-z0-9+]+/g, " ")
    .trim();
}

function isEnchantAppliedOnLoadout(step, loadoutMap) {
  if (!loadoutMap) return false;
  const targetFull = normalizeItemKey(step.item);
  const targetCore = normalizeEnchantCore(step.item);
  if (!targetCore || targetCore.length < 4) return false;

  const slotId = step.slot ? mapSlotName(step.slot) : null;
  const candidates = slotId
    ? [loadoutMap[slotId]].filter(Boolean)
    : Object.values(loadoutMap).filter(Boolean);

  for (const eq of candidates) {
    if (!eq.enchant) continue;
    const eqFull = normalizeItemKey(eq.enchant);
    const eqCore = normalizeEnchantCore(eq.enchant);
    if (
      (targetFull && eqFull && (eqFull === targetFull || eqFull.includes(targetFull) || targetFull.includes(eqFull))) ||
      (eqCore && (eqCore === targetCore || eqCore.includes(targetCore) || targetCore.includes(eqCore)))
    ) {
      return true;
    }
  }
  return false;
}

function syncUpgradeRouteWithOwnedGear(showFeedback = false) {
  const ur = ensureUpgradeRoutesState();
  const loadouts = (state && state.character && state.character.loadouts) || {};
  const newlyFound = [];

  ["holy", "shadow"].forEach(sp => {
    const lk = getLoadoutKeyForRouteRole(sp);
    const specMap = (lk && loadouts[lk]) || loadouts[sp] || {};
    const { equippedSet, otherSpecMap, bagSet } = getOwnedGearLookupForSpec(sp);

    (ur[sp].steps || []).forEach(step => {
      if (step.category === "Enchant") {
        if (isEnchantAppliedOnLoadout(step, specMap)) {
          if (!step.done) newlyFound.push(step.item);
          step.done = true;
          step.autoChecked = true;
          step.ownedStatus = "applied";
          step.ownedDetail = "";
        } else {
          if (step.autoChecked) {
            step.done = false;
            step.autoChecked = false;
          }
          step.ownedStatus = "";
          step.ownedDetail = "";
        }
        return;
      }

      const k = normalizeItemKey(step.item);
      if (!k) return;
      if (equippedSet.has(k)) {
        if (!step.done) newlyFound.push(step.item);
        step.done = true;
        step.autoChecked = true;
        step.ownedStatus = "equipped";
        step.ownedDetail = "";
      } else if (otherSpecMap.has(k)) {
        // Equipped on another spec (e.g. Shadow Set) — show badge, do NOT falsely mark Equipped or auto-hide on this spec!
        if (step.autoChecked) {
          step.done = false;
          step.autoChecked = false;
        }
        step.ownedStatus = "other";
        step.ownedDetail = otherSpecMap.get(k);
      } else if (bagSet.has(k)) {
        if (step.autoChecked) {
          step.done = false;
          step.autoChecked = false;
        }
        step.ownedStatus = "bags";
        step.ownedDetail = "Imported Bags";
      } else {
        if (step.autoChecked) {
          step.done = false;
          step.autoChecked = false;
        }
        step.ownedStatus = "";
        step.ownedDetail = "";
      }
    });
  });

  if (showFeedback) {
    renderUpgradeRoute();
    scheduleSave();
    if (newlyFound.length) {
      showToast(`🎉 Detected ${newlyFound.length} equipped route item/enchant(s): ${newlyFound.slice(0, 3).join(", ")}`);
    } else {
      showToast("Route synced cleanly with your active spec's equipped gear & enchants.");
    }
  }
  return newlyFound;
}

function syncRouteWithGearUI() {
  syncUpgradeRouteWithOwnedGear(true);
}

function normalizeRouteCategory(rawCat, sourceStr, itemStr = "") {
  const s = `${rawCat || ""} ${sourceStr || ""} ${itemStr || ""}`.toLowerCase();
  if (/pix xizzix|undermine real|real vendor/i.test(s)) return "Pix Xizzix";
  if (/hyjal|barrow deeps|onyxia|raid/i.test(s)) return "Raid";
  if (/enchant|arcanum|libram|armor kit/i.test(s)) return "Enchant";
  if (/quest|azshara|in dreams|kirtonos|tribute quest/i.test(s)) return "Quest";
  if (/craft|tailor|alchemy|auction|boe|world drop|ah\b/i.test(s)) return "Crafted / AH";
  if (/reputation|honored|revered|exalted|argent|timbermaw|watchers|cenarion/i.test(s)) return "Reputation";
  return "Dungeon";
}

function parseAiRoutePayload(rawInput, extraCodeBlocks = []) {
  const text = String(rawInput || "").trim();
  const candidateJsonStrings = [];

  const fenceMatches = [...text.matchAll(/```(?:wowhub-route|json)?\s*([\s\S]*?)```/gi)];
  for (const m of fenceMatches) {
    if (m[1] && m[1].includes('"steps"')) candidateJsonStrings.push(m[1].trim());
  }
  for (const blk of (extraCodeBlocks || [])) {
    if (blk && blk.includes('"steps"')) candidateJsonStrings.push(blk.trim());
  }
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const slice = text.slice(firstBrace, lastBrace + 1);
    if (slice.includes('"steps"')) candidateJsonStrings.push(slice);
  }

  const cleanProse = text
    .replace(/```(?:wowhub-route|json)?\s*[\s\S]*?```/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  for (const cand of candidateJsonStrings) {
    try {
      const cleaned = cand.replace(/,\s*([\x7d\x5d])/g, "$1");
      const obj = JSON.parse(cleaned);
      if (obj && Array.isArray(obj.steps) && obj.steps.length > 0) {
        const steps = obj.steps
          .filter(st => st && (st.item || st.name))
          .map((st, idx) => {
            const src = String(st.source || "Unspecified").trim();
            return {
              id: "rs_" + Date.now() + "_" + idx,
              priority: parseInt(st.priority, 10) || (idx + 1),
              item: String(st.item || st.name).trim(),
              slot: String(st.slot || "").trim(),
              source: src,
              category: normalizeRouteCategory(st.category, src, st.item || st.name || ""),
              gain: String(st.gain || st.delta || "").trim(),
              notes: String(st.notes || st.tip || "").trim(),
              classicData: !!(st.classicData || st.classicFlag || /classic data/i.test(String(st.notes || "") + " " + src)),
              done: false,
              ownedStatus: ""
            };
          });
        if (steps.length > 0) {
          return {
            parsedJson: true,
            spec: /shadow/i.test(String(obj.spec || "")) ? "shadow" : "holy",
            equippedScore: String(obj.equippedScore || obj.equippedHps || obj.equippedDps || "").trim(),
            summary: String(obj.summary || "").trim(),
            steps,
            rawNotes: cleanProse || text
          };
        }
      }
    } catch (_) {}
  }

  const steps = [];
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let currentSource = "";
  let prio = 1;

  for (const line of lines) {
    if (/^#{1,4}\s+/.test(line)) {
      const h = line.replace(/^#{1,4}\s+/, "").replace(/\*\*/g, "").trim();
      if (h.length > 2 && h.length < 70 && !/summary|overview|how to|prevent|note/i.test(h)) {
        currentSource = h;
      }
      continue;
    }

    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (!bullet) continue;
    const body = bullet[1].trim();
    const gainMatch = body.match(/([+-]\d+(?:\.\d+)?\s*(?:HPS|DPS)(?:\s*\/\s*[+-]?\d+(?:\.\d+)?%|\s*\([+-]?\d+(?:\.\d+)?%\))?|[+-]\d+(?:\.\d+)?%)/i);
    const boldMatch = body.match(/\*\*([^*]{3,55})\*\*/);

    if (gainMatch || (boldMatch && currentSource)) {
      let itemName = boldMatch ? boldMatch[1].trim() : body.split(/[-—:(]/)[0].replace(/\*\*/g, "").trim();
      itemName = itemName.replace(/^(Item|Target|Upgrade):\s*/i, "").trim();
      if (!itemName || itemName.length < 3 || itemName.length > 60) continue;
      if (/^(Fastest Route|Source|Priority|Immediate|Step \d+|Note|Summary|Top \d)/i.test(itemName)) continue;

      const src = currentSource || "AI Route";
      steps.push({
        id: "rs_" + Date.now() + "_" + prio,
        priority: prio++,
        item: itemName,
        slot: "",
        source: src,
        category: normalizeRouteCategory("", body + " " + src),
        gain: gainMatch ? gainMatch[1].trim() : "",
        notes: body.replace(/\*\*/g, "").slice(0, 180),
        classicData: /classic data/i.test(body),
        done: false,
        ownedStatus: ""
      });
    }
  }

  return {
    parsedJson: false,
    spec: /shadow/i.test(text.slice(0, 400)) ? "shadow" : (state.character.activeLoadout === "shadow" ? "shadow" : "holy"),
    equippedScore: (text.match(/(\d{3,4}(?:\.\d+)?\s*(?:HPS|DPS))/i) || [])[1] || "",
    summary: "",
    steps,
    rawNotes: cleanProse || text
  };
}

let pendingRouteCodeBlocks = [];

async function captureRouteFromGemini() {
  const res = await window.wowHub.captureGeminiResponse();
  if (!res || !res.ok) {
    showToast((res && res.error) || "Couldn't read Gemini drawer — opening Paste AI Route instead.");
    openPasteRouteModal();
    return;
  }

  pendingRouteCodeBlocks = [...(res.routeCodeBlocks || []), ...(res.codeBlocks || [])];
  const combinedText = res.rawText || (pendingRouteCodeBlocks[pendingRouteCodeBlocks.length - 1] || "");
  document.getElementById("riRawInput").value = combinedText;

  const parsed = parseAiRoutePayload(combinedText, pendingRouteCodeBlocks);
  document.getElementById("riSpecSelect").value = parsed.spec || ensureUpgradeRoutesState().activeSpec || "holy";
  document.getElementById("riModeSelect").value = "overwrite";
  previewRouteImportText();
  openModal("routeImportModal");
}

function openPasteRouteModal() {
  pendingRouteCodeBlocks = [];
  document.getElementById("riSpecSelect").value = ensureUpgradeRoutesState().activeSpec || "holy";
  document.getElementById("riModeSelect").value = "overwrite";
  document.getElementById("riRawInput").value = "";
  previewRouteImportText();
  openModal("routeImportModal");
}

function previewRouteImportText() {
  const raw = document.getElementById("riRawInput").value.trim();
  const banner = document.getElementById("riPreviewBanner");
  if (!raw) {
    banner.innerHTML = `<span style="color:var(--muted);">Waiting for AI route text or <code>wowhub-route</code> JSON...</span>`;
    return;
  }
  const parsed = parseAiRoutePayload(raw, pendingRouteCodeBlocks);
  if (parsed.parsedJson) {
    banner.innerHTML = `<strong style="color:var(--green);">✅ Structured wowhub-route JSON detected!</strong> Found <strong>${parsed.steps.length}</strong> upgrade targets${parsed.equippedScore ? ` (Baseline: ${esc(parsed.equippedScore)})` : ""}.${parsed.summary ? `<div style="margin-top:3px;color:var(--muted);">${esc(parsed.summary)}</div>` : ""}`;
  } else if (parsed.steps.length > 0) {
    banner.innerHTML = `<strong style="color:var(--gold);">⚡ Parsed ${parsed.steps.length} targets from plain text</strong> (no JSON block found, so your full readable AI writeup will also be saved underneath).`;
  } else {
    banner.innerHTML = `<strong style="color:var(--accent);">📄 Full AI Route Notes Ready</strong> — no individual JSON targets found, so this will save your full readable writeup cleanly into the Upgrade Route tab (and you can add checklist targets anytime).`;
  }
}

function confirmSaveRouteImport() {
  const raw = document.getElementById("riRawInput").value.trim();
  if (!raw) {
    showToast("Paste or capture a Gemini response first.");
    return;
  }

  const ur = ensureUpgradeRoutesState();
  const targetSpec = document.getElementById("riSpecSelect").value === "shadow" ? "shadow" : "holy";
  const mode = document.getElementById("riModeSelect").value;
  const parsed = parseAiRoutePayload(raw, pendingRouteCodeBlocks);
  const slotObj = ur[targetSpec];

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
  ur.activeSpec = targetSpec;

  syncUpgradeRouteWithOwnedGear(false);

  pendingRouteCodeBlocks = [];
  closeAllModals();
  renderUpgradeRoute();
  scheduleSave();
  switchMode("route");
  showToast(`🗺️ Saved ${slotObj.steps.length} target(s) to ${targetSpec.toUpperCase()} Upgrade Route!`);
}

function switchRouteSpec(sp) {
  const ur = ensureUpgradeRoutesState();
  ur.activeSpec = sp === "shadow" ? "shadow" : "holy";
  renderUpgradeRoute();
  scheduleSave();
}


function toggleRouteMoreMenu(ev) {
  if (ev) ev.stopPropagation();
  const menu = document.getElementById("routeMoreMenu");
  if (menu) menu.classList.toggle("open");
}
function closeRouteMoreMenu() {
  const menu = document.getElementById("routeMoreMenu");
  if (menu) menu.classList.remove("open");
}

function setRouteFilter(f, btn) {
  routeFilter = f;
  document.querySelectorAll("#routeCategoryFilters .pill-tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderUpgradeRoute();
}


function parseStepGainNum(step) {
  if (typeof step.gainNum === "number" && !isNaN(step.gainNum)) return step.gainNum;
  const m = String(step.gain || "").match(/([+]?\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

function computeSlotRanks(steps) {
  const bySlot = new Map();
  (steps || []).forEach(s => {
    if (s.done || s.category === "Enchant" || !s.slot) return;
    const key = normalizeItemKey(s.slot);
    if (!bySlot.has(key)) bySlot.set(key, []);
    bySlot.get(key).push(s);
  });
  const rankMap = new Map();
  bySlot.forEach(list => {
    list.sort((a, b) => parseStepGainNum(b) - parseStepGainNum(a) || (a.priority || 99) - (b.priority || 99));
    list.forEach((s, idx) => rankMap.set(s.id, idx + 1));
  });
  return rankMap;
}

function setRouteMinGain(val) {
  routeMinGain = parseFloat(val) || 0;
  renderUpgradeRoute();
}


const FOREVER_P1_ENCHANTS = {
  holy: {
    head: { name: "Lesser Arcanum of Voracity (+8 Spirit/Int)", gain: "+8 Stat", notes: "Hold if upgrading Head soon (Libram of Voracity)" },
    neck: { name: "Enchant Necklace - Healing Power (+11 Heal / +4 SP)", gain: "+11 Healing", notes: "WoW: Forever exclusive — apply on keeper neck" },
    back: { name: "Enchant Cloak - Greater Resistance (+5 All Resist)", gain: "+5 All Resist", notes: "Cheap raid survival (or +15 FR for Onyxia swap)" },
    chest: { name: "Enchant Chest - Greater Stats (+4 All Stats)", gain: "+4 All Stats", notes: "Or Major Mana (+100 Mana) on budget chest" },
    wrist: { name: "Enchant Bracer - Healing Power (+24 Healing)", gain: "+24 Healing", notes: "Or Mana Regen (+4 MP5) for long fights" },
    hands: { name: "Enchant Gloves - Healing Power (+35 Heal / +12 SP)", gain: "+35 Healing", notes: "Or Minor Haste (+1% Haste) on budget gloves" },
    legs: { name: "Lesser Arcanum of Voracity (+8 Spirit/Int)", gain: "+8 Stat", notes: "Hold if upgrading Legs soon (Libram of Voracity)" },
    feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Mandatory cheap raid survival enchant — apply now" },
    mainhand: { name: "Enchant Weapon - Insight (or +55 Healing)", gain: "Forever BiS", notes: "Apply on keeper weapon; +55 Healing is classic alt" },
    offhand: { name: "Enchant Off-Hand - Wisdom", gain: "Forever BiS", notes: "WoW: Forever exclusive off-hand enchant" }
  },
  shadow: {
    head: { name: "Lesser Arcanum of Focus (+8 Spell Power)", gain: "+8 SP", notes: "Hold if upgrading Head soon" },
    neck: { name: "Enchant Necklace - Spell Power (+6 SP)", gain: "+6 SP", notes: "WoW: Forever exclusive — apply on keeper neck" },
    back: { name: "Enchant Cloak - Subtlety (or +5 All Resist)", gain: "-2% Threat", notes: "Raid survival / threat reduction" },
    chest: { name: "Enchant Chest - Greater Stats (+4 All Stats)", gain: "+4 All Stats", notes: "Or Major Mana (+100 Mana) on budget chest" },
    wrist: { name: "Enchant Bracer - Mana Regeneration (+4 MP5)", gain: "+4 MP5", notes: "Or +7 Intellect" },
    hands: { name: "Enchant Gloves - Shadow Power (+20 Shadow)", gain: "+20 Shadow", notes: "BiS Shadow gloves enchant" },
    legs: { name: "Lesser Arcanum of Focus (+8 Spell Power)", gain: "+8 SP", notes: "Hold if upgrading Legs soon" },
    feet: { name: "Enchant Boots - Minor Speed", gain: "+8% Run Speed", notes: "Mandatory cheap raid survival enchant — apply now" },
    mainhand: { name: "Enchant Weapon - Spell Power (+30 SP)", gain: "+30 SP", notes: "Apply on keeper Shadow weapon" },
    offhand: { name: "Enchant Off-Hand - Wisdom", gain: "Forever BiS", notes: "WoW: Forever exclusive off-hand enchant" }
  }
};

function buildAutoEnchantStepsForSpec(spec) {
  const sp = spec === "shadow" ? "shadow" : "holy";
  const recs = FOREVER_P1_ENCHANTS[sp];
  const loadouts = (state.character && state.character.loadouts) || {};
  const lk = getLoadoutKeyForRouteRole(sp);
  const gearMap = (lk && loadouts[lk] && Object.keys(loadouts[lk]).length) ? loadouts[lk] : ((loadouts[sp] && Object.keys(loadouts[sp]).length) ? loadouts[sp] : (loadouts.holy || {}));
  const out = [];
  let idx = 0;

  GEAR_SLOTS.filter(s => s.enchantable && recs[s.id]).forEach(slotDef => {
    if (slotDef.id === "offhand" && isTwoHandMainHand(gearMap)) return;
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
}

function auditMissingEnchantsToRouteUI() {
  const ur = ensureUpgradeRoutesState();
  const sp = ur.activeSpec === "shadow" ? "shadow" : "holy";
  const route = ur[sp];
  const existingKeys = new Set((route.steps || []).filter(s => s.category === "Enchant").map(s => normalizeItemKey(s.slot || s.item)));
  const fresh = buildAutoEnchantStepsForSpec(sp).filter(s => !existingKeys.has(normalizeItemKey(s.slot || s.item)));
  if (!fresh.length) {
    showToast("All missing equipped enchants are already in your Enchants tab (or every slot is enchanted)!");
    return;
  }
  route.steps = [...(route.steps || []), ...fresh];
  route.updatedAt = Date.now();
  renderUpgradeRoute();
  scheduleSave();
  showToast(`✨ Added ${fresh.length} missing ${sp.toUpperCase()} Phase 1 enchant(s) to your Enchants tab!`);
}

async function pullRouteFromMythicSimTab() {
  showToast("⚡ Reading live Droptimizer results from MythicSim tab...");
  const res = await window.wowHub.pullMythicSim();
  if (!res || !res.ok) {
    if (res && res.noTab) {
      showToast(res.error);
      launchMythicSimWithCopy();
      return;
    }
    showToast((res && res.error) || "Could not pull from MythicSim tab.");
    return;
  }

  const ur = ensureUpgradeRoutesState();
  const targetSpec = res.spec === "shadow" ? "shadow" : "holy";
  const slotObj = ur[targetSpec];

  // If MythicSim was on the Best Enchants tab, merge exact +HPS/+DPS enchant upgrades without wiping gear!
  if (res.mode === "enchants") {
    const nonEnch = (slotObj.steps || []).filter(s => s.category !== "Enchant");
    const newEnch = (res.items || []).map((it, idx) => ({
      id: "rs_ms_ench_" + Date.now() + "_" + idx,
      priority: 80 + idx,
      item: it.item,
      itemId: null,
      slot: it.slot || "",
      source: it.source || "MythicSim Best Enchants",
      category: "Enchant",
      gain: it.gain || "",
      gainNum: typeof it.gainNum === "number" ? it.gainNum : parseStepGainNum(it),
      notes: it.notes || "Pulled from MythicSim Best Enchants",
      classicData: false,
      done: false,
      ownedStatus: ""
    }));
    slotObj.steps = [...nonEnch, ...newEnch];
    slotObj.updatedAt = Date.now();
    if (res.equippedScore) slotObj.equippedScore = res.equippedScore;
    ur.activeSpec = targetSpec;
    syncUpgradeRouteWithOwnedGear(false);
    routeFilter = "Enchant";
    document.querySelectorAll("#routeCategoryFilters .pill-tab").forEach(b => {
      b.classList.toggle("active", b.id === "routeEnchFilterBtn");
    });
    renderUpgradeRoute();
    scheduleSave();
    showToast(`✨ Pulled ${newEnch.length} Best Enchants upgrades from MythicSim (${targetSpec.toUpperCase()})!`);
    return;
  }

  // Archive current route to history before replacing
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

  // Preserve any existing open Enchant steps from prior AI audits — or auto-audit missing Phase 1 enchants from equipped gear!
  let keptEnchants = (slotObj.steps || []).filter(s => s.category === "Enchant" && !s.done);
  if (keptEnchants.length === 0) {
    keptEnchants = buildAutoEnchantStepsForSpec(targetSpec);
  }

  const newSteps = (res.items || []).map((it, idx) => ({
    id: "rs_" + Date.now() + "_" + idx,
    priority: idx + 1,
    item: it.item,
    itemId: it.itemId || null,
    slot: it.slot || "",
    source: it.source || "MythicSim Droptimizer",
    category: it.category || normalizeRouteCategory("", it.source, it.item),
    gain: it.gain || "",
    gainNum: typeof it.gainNum === "number" ? it.gainNum : parseStepGainNum(it),
    notes: it.notes || "",
    classicData: !!it.classicData,
    done: false,
    ownedStatus: ""
  }));

  slotObj.steps = [...newSteps, ...keptEnchants];
  slotObj.updatedAt = Date.now();
  slotObj.equippedScore = res.equippedScore || slotObj.equippedScore || "";
  slotObj.sourceUrl = res.url || "";
  slotObj.summary = `Direct MythicSim Droptimizer pull (${newSteps.length} upgrades across all slots${keptEnchants.length ? ` + ${keptEnchants.length} tracked enchants` : ""}). Switch to "By Slot (Top 5)" or "By Boss / Source" to see every realistic drop worth rolling on!`;
  ur.activeSpec = targetSpec;

  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  renderRaidBosses();
  scheduleSave();
  showToast(`⚡ Pulled ${newSteps.length} upgrades directly from MythicSim (${targetSpec.toUpperCase()})!`);
}

function setRouteViewMode(mode) {
  const ur = ensureUpgradeRoutesState();
  ur.viewMode = ["ranked", "byslot", "grouped"].includes(mode) ? mode : "ranked";
  renderUpgradeRoute();
  scheduleSave();
}

function updateRouteBadge() {
  const ur = ensureUpgradeRoutesState();
  const active = ur[ur.activeSpec || "holy"];
  const total = (active.steps || []).length;
  const open = (active.steps || []).filter(s => !s.done).length;
  const badge = document.getElementById("badge-route");
  if (badge) badge.textContent = total === 0 ? "0" : (open === 0 ? "✓" : `${open}/${total}`);
}

function getCategoryTagClass(cat) {
  if (cat === "Pix Xizzix") return "holy";
  if (cat === "Raid") return "fire";
  if (cat === "Quest") return "green";
  if (cat === "Enchant") return "shadow";
  if (cat === "Crafted / AH") return "muted";
  return "accent";
}


async function verifyRouteForeverIdsUI() {
  const route = getActiveRouteObj();
  const steps = route.steps || [];
  if (!steps.length) {
    showToast("No route targets to verify yet.");
    return;
  }
  const btn = document.getElementById("btnVerifyForeverRoute");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Verifying..."; }
  showToast("📘 Checking WoW: Forever DB for item IDs, slots & Classic Data updates...");
  try {
    const res = await window.wowHub.enrichRouteItems(steps);
    if (res && res.ok && Array.isArray(res.items)) {
      route.steps = res.items;
      renderUpgradeRoute();
      scheduleSave();
      const linked = route.steps.filter(s => s.itemId).length;
      showToast(`✅ Verified Forever tooltips & slots (${linked}/${route.steps.length} items linked)!`);
    }
  } catch (_) {
    showToast("Could not reach Wowhead Forever right now.");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "📘 Verify Forever IDs"; }
  }
}

function renderRouteItemTitleHtml(s) {
  if (s.itemId) {
    const url = `https://www.wowhead.com/forever/item=${s.itemId}`;
    return `<a class="wow-link" href="${url}" data-wowhead="item=${s.itemId}&domain=forever" onclick="event.preventDefault(); event.stopPropagation(); openSite('${url}')">${esc(s.item)}</a>`;
  }
  return `<strong style="color:#fff;">${esc(s.item)}</strong>`;
}

function renderRouteRowHtml(s, slotRankMap) {
  const catClass = getCategoryTagClass(s.category);
  const ownedBadge = s.ownedStatus === "equipped"
    ? `<span class="tag green" style="margin-left:5px;" title="Currently equipped on this spec's paperdoll">Equipped ✓</span>`
    : s.ownedStatus === "applied"
    ? `<span class="tag shadow" style="margin-left:5px;" title="Enchant already applied on this spec">Applied ✓</span>`
    : s.ownedStatus === "other"
    ? `<span class="tag shadow" style="margin-left:5px;" title="Equipped in your ${esc(s.ownedDetail || "other")} loadout — swap over if it's an upgrade here">On ${esc(s.ownedDetail || "Other Set")}</span>`
    : s.ownedStatus === "bags"
    ? `<span class="tag accent" style="margin-left:5px;" title="Found in Imported Bag Items on My Character — click Clear there if you sold/DE'd it">In Bags</span>`
    : "";
  const classicBadge = s.classicData
    ? `<span class="tag fire" style="margin-left:5px;" title="Flagged as Classic data — verify drop exists in WoW: Forever">⚠ Classic data</span>`
    : "";
  const sRank = slotRankMap ? slotRankMap.get(s.id) : null;
  const rankBadge = sRank === 1
    ? `<span class="slot-rank-badge bis" title="#1 highest-simming upgrade for this slot">#1 BiS</span>`
    : (sRank && sRank <= 5 ? `<span class="slot-rank-badge alt" title="#${sRank} upgrade for this slot">#${sRank}</span>` : "");
  const whUrl = s.itemId
    ? `https://www.wowhead.com/forever/item=${s.itemId}`
    : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(s.item)}`;

  return `
    <tr class="${s.done ? "done" : ""}">
      <td style="width:36px;text-align:center;" class="keep-bright">
        <input type="checkbox" ${s.done ? "checked" : ""} onchange="toggleRouteStep('${s.id}', this.checked)" />
      </td>
      <td style="width:48px;"><span class="route-prio-pill">#${s.priority || "?"}</span></td>
      <td>
        ${renderRouteItemTitleHtml(s)}${s.slot ? ` <span class="tag muted">${esc(s.slot)}</span>` : ""}${rankBadge}${ownedBadge}${classicBadge}
        ${s.notes ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${esc(s.notes)}</div>` : ""}
      </td>
      <td><span class="tag ${catClass}">${esc(s.category || "Dungeon")}</span></td>
      <td style="color:#cbd5e1;">${esc(s.source || "—")}</td>
      <td class="route-gain">${esc(s.gain || "—")}</td>
      <td class="keep-bright" style="text-align:right;white-space:nowrap;">
        <button class="mini-btn accent" onclick="openSite('${esc(whUrl)}')" title="Look up on Wowhead Forever">🔍</button>
        <button class="mini-btn gold" onclick="sendRouteStepToWatchlist('${s.id}')" title="Copy target to Watchlist & To-Do">📌</button>
        <button class="mini-btn danger" onclick="deleteRouteStep('${s.id}')" title="Remove target">×</button>
      </td>
    </tr>
  `;
}

function renderUpgradeRoute() {
  const ur = ensureUpgradeRoutesState();
  const sp = ur.activeSpec === "shadow" ? "shadow" : "holy";
  const route = ur[sp];
  const viewMode = ["ranked", "byslot", "grouped"].includes(ur.viewMode) ? ur.viewMode : "ranked";

  ["holy", "shadow"].forEach(k => {
    const el = document.getElementById(`routeSpec-${k}`);
    if (el) el.classList.toggle("active", k === sp);
  });
  ["ranked", "byslot", "grouped"].forEach(m => {
    const el = document.getElementById(`routeView-${m}`);
    if (el) el.classList.toggle("active", viewMode === m);
  });
  const minSel = document.getElementById("routeMinGainSelect");
  if (minSel) minSel.value = String(routeMinGain || 0);

  const steps = route.steps || [];
  const doneCount = steps.filter(s => s.done).length;
  const progTag = document.getElementById("routeProgressTag");
  if (progTag) progTag.textContent = `${doneCount} / ${steps.length} obtained`;
  const enchBtn = document.getElementById("routeEnchFilterBtn");
  if (enchBtn) {
    const openEnch = steps.filter(s => s.category === "Enchant" && !s.done).length;
    const totalEnch = steps.filter(s => s.category === "Enchant").length;
    enchBtn.textContent = totalEnch > 0 ? `Enchants (${openEnch}/${totalEnch})` : "Enchants";
  }
  updateRouteBadge();

  const sumMount = document.getElementById("routeSummaryMount");
  if (steps.length > 0 || route.rawNotes) {
    const whenStr = route.updatedAt
      ? new Date(route.updatedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
      : "Just now";
    sumMount.innerHTML = `
      <div class="route-summary-banner">
        <div>
          <strong style="color:#fff;">Active ${sp.toUpperCase()} Upgrade Route</strong>
          ${route.equippedScore ? `<span class="tag accent" style="margin-left:6px;">Sim Baseline: ${esc(route.equippedScore)}</span>` : ""}
          <span class="tag muted" style="margin-left:6px;">Updated ${esc(whenStr)}</span>
          ${route.summary ? `<p>${esc(route.summary)}</p>` : ""}
        </div>
        <button class="mini-btn purple" onclick="launchMythicSimWithCopy()">📊 Re-Sim in MythicSim</button>
      </div>
    `;
  } else {
    sumMount.innerHTML = `
      <div class="route-summary-banner">
        <div>
          <strong style="color:#fff;">No ${sp.toUpperCase()} Upgrade Route Saved Yet</strong>
          <p>Run MythicSim Droptimizer → click <strong>📄 Ask Page</strong> (or <strong>🧠 AI Gear Review</strong>) → once Gemini replies, click <strong>💾 Route</strong> in the Gemini header or <strong>📥 Pull Latest from Gemini</strong> above to save and track it here!</p>
        </div>
        <button class="bar-btn gold" onclick="launchMythicSimWithCopy()">📊 Launch MythicSim</button>
      </div>
    `;
  }

  const slotRankMap = computeSlotRanks(steps);
  const routeQ = ((document.getElementById("routeSearchInput") && document.getElementById("routeSearchInput").value) || "").trim().toLowerCase();
  const filtered = steps.filter(s => {
    if (routeFilter === "open" && s.done) return false;
    if (routeFilter !== "all" && routeFilter !== "open" && s.category !== routeFilter) return false;
    if (routeMinGain > 0 && s.category !== "Enchant") {
      const g = parseStepGainNum(s);
      if (g > 0 && g < routeMinGain) return false;
    }
    if (routeQ) {
      const hay = `${s.item} ${s.source} ${s.slot} ${s.notes} ${s.category}`.toLowerCase();
      if (!hay.includes(routeQ)) return false;
    }
    return true;
  });

  const mount = document.getElementById("routeStepsMount");
  if (!filtered.length) {
    mount.innerHTML = `
      <div class="card">
        <div class="card-body" style="text-align:center;color:var(--muted);padding:22px;">
          ${steps.length ? "No route targets match this filter (try lowering Min Gain or switching to All)." : "Run a MythicSim Droptimizer and click ⚡ Pull from MythicSim above to populate your upgrades!"}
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
              <th style="width:48px;">Rank</th>
              <th>Upgrade Item &amp; Route Tip</th>
              <th>Type</th>
              <th>Source / Boss</th>
              <th>Sim Gain</th>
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
    const loadoutMap = (state.character && state.character.loadouts && state.character.loadouts[sp]) || {};
    mount.innerHTML = `<div class="slot-upgrade-grid">` + [...slotGroups.entries()].map(([slotLabel, list]) => {
      list.sort((a, b) => parseStepGainNum(b) - parseStepGainNum(a) || (a.priority || 99) - (b.priority || 99));
      const topList = list.slice(0, 5);
      const slotKey = mapSlotName(slotLabel);
      const eq = slotKey ? loadoutMap[slotKey] : null;
      const eqName = eq && (eq.name || (eq.id ? `Item #${eq.id}` : "")) || "";
      const eqIlvl = eq && eq.ilvl ? ` (ilvl ${eq.ilvl})` : "";
      return `
        <div class="slot-upgrade-card">
          <div class="slot-upgrade-head">
            <strong style="color:#fff;font-size:13.5px;">🛡️ ${esc(slotLabel)}</strong>
            <span class="tag accent">Top ${topList.length}${list.length > 5 ? ` of ${list.length}` : ""} Upgrades</span>
          </div>
          ${eqName ? `<div class="slot-equipped-bar"><span>Equipped: <strong>${esc(eqName)}</strong>${esc(eqIlvl)}</span>${eq.enchant ? `<span style="color:var(--green);">✦ ${esc(eq.enchant)}</span>` : ""}</div>` : ""}
          <table>
            <tbody>
              ${topList.map((s, idx) => {
                const whUrl = s.itemId
                  ? `https://www.wowhead.com/forever/item=${s.itemId}`
                  : `https://www.wowhead.com/forever/search?q=${encodeURIComponent(s.item)}`;
                const rBadge = idx === 0 ? `<span class="slot-rank-badge bis">#1 BiS</span>` : `<span class="slot-rank-badge alt">#${idx + 1}</span>`;
                return `
                  <tr class="${s.done ? "done" : ""}">
                    <td style="width:32px;text-align:center;" class="keep-bright"><input type="checkbox" ${s.done ? "checked" : ""} onchange="toggleRouteStep('${s.id}', this.checked)" /></td>
                    <td>
                      ${renderRouteItemTitleHtml(s)}${rBadge}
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
      const baseSrc = String(s.source || "Other").split(/\s+[—–-]\s+/)[0].trim() || "Other";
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

  const notesCard = document.getElementById("routeRawNotesCard");
  if (route.rawNotes && route.rawNotes.trim().length > 40) {
    notesCard.style.display = "block";
    document.getElementById("routeRawNotesPre").textContent = route.rawNotes;
  } else {
    notesCard.style.display = "none";
  }

  const hist = route.history || [];
  const histCard = document.getElementById("routeHistoryCard");
  if (hist.length) {
    histCard.style.display = "block";
    document.getElementById("routeHistoryCount").textContent = String(hist.length);
    document.getElementById("routeHistoryList").innerHTML = hist.map((h, idx) => {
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
  } else {
    histCard.style.display = "none";
  }
  setTimeout(refreshWowhead, 60);
}

function toggleRouteStep(stepId, done) {
  const route = getActiveRouteObj();
  const s = (route.steps || []).find(x => x.id === stepId);
  if (s) {
    s.done = done;
    s.autoChecked = false;
    renderUpgradeRoute();
    scheduleSave();
  }
}

function deleteRouteStep(stepId) {
  const route = getActiveRouteObj();
  route.steps = (route.steps || []).filter(x => x.id !== stepId);
  renderUpgradeRoute();
  scheduleSave();
}

function sendRouteStepToWatchlist(stepId) {
  const route = getActiveRouteObj();
  const s = (route.steps || []).find(x => x.id === stepId);
  if (!s) return;
  state.watchlist.unshift({
    id: "wl_" + Date.now(),
    title: `${s.item}${s.gain ? ` (${s.gain})` : ""} — ${s.source}`,
    category: s.category === "Quest" ? "Quest / Attunement" : "Gear / Drop",
    priority: (s.priority && s.priority <= 3) ? "High" : "Normal",
    url: `https://www.wowhead.com/forever/search?q=${encodeURIComponent(s.item)}`,
    way: "",
    notes: s.notes || "",
    done: false
  });
  renderWatchlist();
  scheduleSave();
  showToast(`📌 Added "${s.item}" to Watchlist!`);
}

function openAddRouteStepModal() {
  const route = getActiveRouteObj();
  document.getElementById("rsItemInput").value = "";
  document.getElementById("rsSlotInput").value = "";
  document.getElementById("rsSourceInput").value = "";
  document.getElementById("rsCategoryInput").value = "Dungeon";
  document.getElementById("rsGainInput").value = "";
  document.getElementById("rsPrioInput").value = (route.steps || []).length + 1;
  document.getElementById("rsNotesInput").value = "";
  document.getElementById("rsClassicFlag").checked = false;
  openModal("routeStepModal");
}

function saveManualRouteStep(e) {
  e.preventDefault();
  const route = getActiveRouteObj();
  route.steps.push({
    id: "rs_" + Date.now(),
    priority: parseInt(document.getElementById("rsPrioInput").value, 10) || (route.steps.length + 1),
    item: document.getElementById("rsItemInput").value.trim(),
    slot: document.getElementById("rsSlotInput").value.trim(),
    source: document.getElementById("rsSourceInput").value.trim(),
    category: document.getElementById("rsCategoryInput").value,
    gain: document.getElementById("rsGainInput").value.trim(),
    notes: document.getElementById("rsNotesInput").value.trim(),
    classicData: document.getElementById("rsClassicFlag").checked,
    done: false,
    ownedStatus: ""
  });
  route.steps.sort((a, b) => (a.priority || 99) - (b.priority || 99));
  route.updatedAt = Date.now();
  closeAllModals();
  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  scheduleSave();
  showToast("Added target to Upgrade Route!");
}

function clearActiveRoute() {
  const route = getActiveRouteObj();
  if (!route.steps.length && !route.rawNotes) return;
  route.history = route.history || [];
  route.history.unshift({
    savedAt: route.updatedAt || Date.now(),
    equippedScore: route.equippedScore || "",
    summary: route.summary || "",
    stepCount: route.steps.length,
    doneCount: route.steps.filter(s => s.done).length,
    rawNotes: route.rawNotes || "",
    steps: JSON.parse(JSON.stringify(route.steps))
  });
  route.history = route.history.slice(0, 3);
  route.steps = [];
  route.summary = "";
  route.equippedScore = "";
  route.rawNotes = "";
  route.updatedAt = 0;
  renderUpgradeRoute();
  scheduleSave();
  showToast("Cleared active route (archived to History below).");
}

function restoreRouteHistory(idx) {
  const route = getActiveRouteObj();
  const snap = route.history && route.history[idx];
  if (!snap) return;
  route.steps = JSON.parse(JSON.stringify(snap.steps || []));
  route.equippedScore = snap.equippedScore || "";
  route.summary = snap.summary || "";
  route.rawNotes = snap.rawNotes || "";
  route.updatedAt = snap.savedAt || Date.now();
  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  scheduleSave();
  showToast("Restored previous route snapshot!");
}

function toggleRouteRawNotes() {
  const body = document.getElementById("routeRawNotesBody");
  const btn = document.getElementById("btnToggleRouteNotes");
  const show = body.style.display === "none";
  body.style.display = show ? "block" : "none";
  btn.textContent = show ? "Hide Writeup" : "Show Full Writeup";
}

function copyActiveRouteNotes() {
  const route = getActiveRouteObj();
  if (!route.rawNotes) return;
  window.wowHub.copyText(route.rawNotes);
  showToast("Copied saved AI route writeup!");
}

function toggleRouteHistory() {
  const body = document.getElementById("routeHistoryBody");
  const btn = document.getElementById("btnToggleRouteHistory");
  const show = body.style.display === "none";
  body.style.display = show ? "block" : "none";
  btn.textContent = show ? "Hide History" : "Show History";
}


/* ============================================================================
   PROFESSIONS HUB — WOW: FOREVER ALCHEMY RECIPE TRACKER (v1.6.0)
   ============================================================================ */
const NINA_WAY = "/way Redridge Mountains 10.8 72.4 Nina Surefire";

const ALCHEMY_RECIPES = [
  // --- FOREVER EXCLUSIVE NATURAL FLASKS (300) ---
  { id: "alc_fnat_swift", name: "Flask of Natural Swiftness", cat: "Flask", skill: 300, forever: true, srcType: "Dungeon / Raid", source: "Mount Hyjal / Hyjal Summit / Barrow Deeps Endgame", cost: "Drop / Raid", effect: "+60 Stamina & +5% Haste in Hyjal / Barrow Deeps (Holy BiS)", mats: "1 Death Lotus, 18 Marefoil, 6 Icecap, 1 Imbued Vial" },
  { id: "alc_fnat_aggr", name: "Flask of Natural Aggression", cat: "Flask", skill: 300, forever: true, srcType: "Dungeon / Raid", source: "Mount Hyjal / Hyjal Summit / Barrow Deeps Endgame", cost: "Drop / Raid", effect: "+60 Stamina & +4% Crit in Hyjal / Barrow Deeps", mats: "1 Death Lotus, 12 Demonsage, 9 Golden Sansam, 1 Imbued Vial" },
  { id: "alc_fnat_prec", name: "Flask of Natural Precision", cat: "Flask", skill: 300, forever: true, srcType: "Dungeon / Raid", source: "Mount Hyjal / Hyjal Summit / Barrow Deeps Endgame", cost: "Drop / Raid", effect: "+60 Stamina & 5% reduced Dodge/Parry in Hyjal / Barrow Deeps", mats: "1 Death Lotus, 18 Demonsage, 6 Mountain Silversage, 1 Imbued Vial" },
  { id: "alc_fnat_acc", name: "Flask of Natural Accuracy", cat: "Flask", skill: 300, forever: true, srcType: "Dungeon / Raid", source: "Mount Hyjal / Hyjal Summit / Barrow Deeps Endgame", cost: "Drop / Raid", effect: "+60 Stamina & +5% Hit in Hyjal / Barrow Deeps", mats: "1 Death Lotus, 12 Marefoil, 9 Dreamfoil, 1 Imbued Vial" },

  // --- CLASSIC RAID FLASKS (300) ---
  { id: "alc_f_wis", name: "Flask of Distilled Wisdom", cat: "Flask", skill: 300, forever: false, srcType: "Dungeon / Raid", source: "Stratholme Live — Balnazzar", cost: "Boss Drop", effect: "+2,000 Max Mana for 2h (Persists through death)", mats: "20 Dreamfoil, 6 Icecap, 1 Black Lotus, 1 Crystal Vial (Dec 11)" },
  { id: "alc_f_sup", name: "Flask of Supreme Power", cat: "Flask", skill: 300, forever: false, srcType: "Dungeon / Raid", source: "Scholomance — Ras Frostwhisper", cost: "Boss Drop", effect: "+150 Spell Damage for 2h (Shadow BiS)", mats: "20 Dreamfoil, 6 Mountain Silversage, 1 Black Lotus, 1 Crystal Vial (Dec 11)" },
  { id: "alc_f_titans", name: "Flask of the Titans", cat: "Flask", skill: 300, forever: false, srcType: "Dungeon / Raid", source: "UBRS — General Drakkisath", cost: "Boss Drop", effect: "+1,200 Max Health for 2h (Tank BiS)", mats: "20 Gromsblood, 6 Stonescale Oil, 1 Black Lotus, 1 Crystal Vial (Dec 11)" },
  { id: "alc_f_chrom", name: "Flask of Chromatic Resistance", cat: "Flask", skill: 300, forever: false, srcType: "Dungeon / Raid", source: "UBRS — Gyth", cost: "Boss Drop", effect: "+25 All Resistances for 2h", mats: "20 Icecap, 6 Mountain Silversage, 1 Black Lotus, 1 Crystal Vial (Dec 11)" },

  // --- TRANSMUTES (47h Greater / 23h Elemental / 1h Lesser) ---
  { id: "alc_xm_legion", name: "Transmute: Legionite", cat: "Transmute", skill: 275, forever: true, srcType: "World Drop / AH", source: "High-level Endgame Drop / AH (Forever Exclusive)", cost: "Drop / AH", effect: "47h Greater CD — Highest-demand Forever crafting bar", mats: "Heavy Thorium Bar + Fel/Endgame Catalysts" },
  { id: "alc_xm_arc", name: "Transmute: Arcanite", cat: "Transmute", skill: 275, forever: false, srcType: "Vendor", source: "Alchemist Pestlezugg — Gadgetzan, Tanaris", cost: "5g", way: "/way Tanaris 50.9 27.0 Alchemist Pestlezugg", effect: "47h Greater CD — Thorium Bar + Arcane Crystal -> Arcanite Bar", mats: "1 Thorium Bar, 1 Arcane Crystal" },
  { id: "alc_xm_u2w", name: "Transmute: Undeath to Water", cat: "Transmute", skill: 275, forever: false, srcType: "World Drop / AH", source: "Level 55+ World Drop / AH", cost: "BoE Drop", effect: "23h Greater CD — Essence of Undeath -> Essence of Water", mats: "1 Essence of Undeath" },
  { id: "alc_xm_efire", name: "Transmute: Elemental Fire", cat: "Transmute", skill: 300, forever: false, srcType: "Reputation", source: "Lokhtos Darkbargainer — Grim Guzzler, BRD", cost: "12g (Thorium Friendly)", way: "/way Blackrock Depths 50.6 59.2 Lokhtos Darkbargainer", effect: "Heart of Fire -> 3x Elemental Fire (GFPP mats)", mats: "1 Heart of Fire" },
  { id: "alc_xm_f2e", name: "Transmute: Fire to Earth", cat: "Transmute", skill: 275, forever: false, srcType: "Vendor", source: "Plugger Spazzring — Grim Guzzler, BRD", cost: "8g", effect: "23h Greater CD — Essence of Fire -> Essence of Earth", mats: "1 Essence of Fire" },
  { id: "alc_xm_w2a", name: "Transmute: Water to Air", cat: "Transmute", skill: 275, forever: false, srcType: "Dungeon / Raid", source: "Scholomance — Alzzin / Trash & Bosses", cost: "Drop / AH", effect: "23h Greater CD — Essence of Water -> Essence of Air", mats: "1 Essence of Water" },
  { id: "alc_xm_e2w", name: "Transmute: Earth to Water", cat: "Transmute", skill: 275, forever: false, srcType: "Reputation", source: "Meilosh — Timbermaw Hold, Felwood", cost: "8g (Timbermaw Honored)", way: "/way Felwood 65.7 2.8 Meilosh", effect: "23h Greater CD — Essence of Earth -> Essence of Water", mats: "1 Essence of Earth" },
  { id: "alc_xm_i2g", name: "Transmute: Iron to Gold", cat: "Transmute", skill: 225, forever: false, srcType: "Vendor", source: "Alchemist Pestlezugg — Gadgetzan, Tanaris", cost: "80s", way: "/way Tanaris 50.9 27.0 Alchemist Pestlezugg", effect: "1h Lesser CD (Separate from Greater CD!)", mats: "1 Iron Bar" },
  { id: "alc_xm_m2t", name: "Transmute: Mithril to Truesilver", cat: "Transmute", skill: 225, forever: false, srcType: "Vendor", source: "Alchemist Pestlezugg — Gadgetzan, Tanaris", cost: "80s", way: "/way Tanaris 50.9 27.0 Alchemist Pestlezugg", effect: "1h Lesser CD (Separate from Greater CD!)", mats: "1 Mithril Bar" },

  // --- NINA SUREFIRE: ALL 28 MERCHANT'S FAVOR RECIPES (Alliance Redridge / Horde Barrens) ---
  { id: "alc_nf_griz", name: "Elixir of the Grizzly", cat: "Elixir", skill: 300, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "240 Favor (Honored)", favorCost: 240, way: NINA_WAY, effect: "+25 Strength & +2% Crit (Melee Raid BiS)" },
  { id: "alc_nf_mfrenzy", name: "Major Frenzy Potion", cat: "Potion", skill: 290, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "240 Favor (Honored)", favorCost: 240, way: NINA_WAY, effect: "+80 Attack Power for 30s (Combat Pot)" },
  { id: "alc_nf_mspell", name: "Major Spellblasting Potion", cat: "Potion", skill: 285, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "+47 Spell Power for 30s (Shadow Burst Pot · Crystal Vial Dec 11)" },
  { id: "alc_nf_natpow", name: "Elixir of Nature Power", cat: "Elixir", skill: 285, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "+40 Nature Spell Damage" },
  { id: "alc_nf_wicked", name: "Elixir of Wicked Regeneration", cat: "Elixir", skill: 285, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "Restores Health and Mana every 5 sec" },
  { id: "alc_nf_mmend", name: "Major Mender's Potion", cat: "Potion", skill: 280, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "+88 Healing for 30s (Holy Burst Pot · Crystal Vial Dec 11)" },
  { id: "alc_nf_owl", name: "Elixir of the Owl", cat: "Elixir", skill: 280, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "+25 Int & +2% Crit · 1h (Int overwritten by AI · Crystal Vial Dec 11)" },
  { id: "alc_nf_purge", name: "Potion of Elemental Purging", cat: "Potion", skill: 280, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "Utility elemental purge combat potion" },
  { id: "alc_nf_sages", name: "Elixir of the Sages", cat: "Elixir", skill: 275, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "+25 Spi & +2% Crit · 1h (Spi overwritten by DS · Crystal Vial Dec 11)" },
  { id: "alc_nf_whale", name: "Elixir of the Whale", cat: "Elixir", skill: 275, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "+25 Spirit & +2% Crit / Tanky Caster Alt" },
  { id: "alc_nf_cunning", name: "Elixir of Cunning", cat: "Elixir", skill: 275, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "+Agility & +Intellect hybrid elixir" },
  { id: "alc_nf_feroc", name: "Elixir of Ferocity", cat: "Elixir", skill: 275, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "Melee/Physical offensive elixir" },
  { id: "alc_nf_venom", name: "Potion of Venomous Blood", cat: "Potion", skill: 275, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "Poison/Nature combat utility potion" },
  { id: "alc_nf_csmog", name: "Caustic Smog Potion", cat: "Potion", skill: 265, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "Creates a Nature damage cloud for 12s" },
  { id: "alc_nf_phal", name: "Elixir of the Phalanx", cat: "Elixir", skill: 250, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "180 Favor (Honored)", favorCost: 180, way: NINA_WAY, effect: "+400 Health & +500 Armor (Tank BiS)" },
  { id: "alc_nf_dfire", name: "Dragonfire Potion", cat: "Potion", skill: 245, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "120 Favor (Friendly)", favorCost: 120, way: NINA_WAY, effect: "Deals Fire damage in a frontal cone" },
  { id: "alc_nf_gfort", name: "Elixir of Greater Fortitude", cat: "Elixir", skill: 200, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "120 Favor (Friendly)", favorCost: 120, way: NINA_WAY, effect: "High-tier Max Health elixir" },
  { id: "alc_nf_gcleric", name: "Greater Cleric's Elixir", cat: "Elixir", skill: 195, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "120 Favor (Friendly)", favorCost: 120, way: NINA_WAY, effect: "+40 Healing Power · 1h (Holy Priest Raid BiS!)" },
  { id: "alc_nf_gmage", name: "Greater Mageblood Elixir", cat: "Elixir", skill: 175, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "120 Favor (Friendly)", favorCost: 120, way: NINA_WAY, effect: "+20 MP5 · 1h (Core Holy Priest Raid BiS!)" },
  { id: "alc_nf_gspir", name: "Elixir of Greater Spirit", cat: "Elixir", skill: 165, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "120 Favor (Friendly)", favorCost: 120, way: NINA_WAY, effect: "Mid-tier Spirit elixir" },
  { id: "alc_nf_frenzy", name: "Frenzy Potion", cat: "Potion", skill: 140, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "45 Favor (No Rep)", favorCost: 45, way: NINA_WAY, effect: "Mid-tier Attack Power combat potion" },
  { id: "alc_nf_spell", name: "Spellblasting Potion", cat: "Potion", skill: 135, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "45 Favor (No Rep)", favorCost: 45, way: NINA_WAY, effect: "Mid-tier Spell Power combat potion" },
  { id: "alc_nf_mend", name: "Mender's Potion", cat: "Potion", skill: 130, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "45 Favor (No Rep)", favorCost: 45, way: NINA_WAY, effect: "Mid-tier Healing burst combat potion" },
  { id: "alc_nf_larc", name: "Lesser Arcane Elixir", cat: "Elixir", skill: 120, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "45 Favor (No Rep)", favorCost: 45, way: NINA_WAY, effect: "Early-mid Spell Damage elixir" },
  { id: "alc_nf_lcler", name: "Lesser Cleric's Elixir", cat: "Elixir", skill: 95, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "45 Favor (No Rep)", favorCost: 45, way: NINA_WAY, effect: "Early-mid Healing Power elixir" },
  { id: "alc_nf_lint", name: "Elixir of Lesser Intellect", cat: "Elixir", skill: 95, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "45 Favor (No Rep)", favorCost: 45, way: NINA_WAY, effect: "Early-mid Intellect elixir" },
  { id: "alc_nf_lmage", name: "Lesser Mageblood Elixir", cat: "Elixir", skill: 75, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "45 Favor (No Rep)", favorCost: 45, way: NINA_WAY, effect: "+6 MP5 leveling elixir" },
  { id: "alc_nf_lspir", name: "Elixir of Lesser Spirit", cat: "Elixir", skill: 65, forever: true, srcType: "Merchant's Favor", source: "Nina Surefire — Three Corners, Redridge", cost: "45 Favor (No Rep)", favorCost: 45, way: NINA_WAY, effect: "Early Spirit leveling elixir" },

  // --- KEY ENDGAME VENDOR & RAID CONSUMABLE RECIPES ---
  { id: "alc_mmp", name: "Major Mana Potion", cat: "Potion", skill: 295, forever: false, srcType: "Vendor", source: "Magnus Frostwake (WPL) / Scholomance (Gandling)", cost: "4g (Vendor) / Drop", way: "/way Western Plaguelands 68.1 75.0 Magnus Frostwake", effect: "Restores 1,350–2,250 Mana (Mandatory Raid Pot)", mats: "2 Dreamfoil, 1 Icecap, 1 Crystal Vial (Dec 11)" },
  { id: "alc_gfpp", name: "Greater Fire Protection Potion", cat: "Potion", skill: 290, forever: false, srcType: "Dungeon / Raid", source: "LBRS — Firebrand Pyromancer", cost: "Dungeon Drop / AH", effect: "Absorbs 1,950–3,250 Fire (Onyxia Mandatory)", mats: "1 Elemental Fire, 1 Dreamfoil, 1 Crystal Vial" },
  { id: "alc_gnpp", name: "Greater Nature Protection Potion", cat: "Potion", skill: 290, forever: false, srcType: "World Drop / AH", source: "WPL — Rotting Behemoth / Decaying Horror", cost: "World Drop / AH", effect: "Absorbs 1,950–3,250 Nature (Hyjal / Khalith)", mats: "1 Elemental Earth, 1 Dreamfoil, 1 Crystal Vial" },
  { id: "alc_gspp", name: "Greater Shadow Protection Potion", cat: "Potion", skill: 290, forever: false, srcType: "World Drop / AH", source: "EPL — Dark Adept / Shadowmage", cost: "World Drop / AH", effect: "Absorbs 1,950–3,250 Shadow (Anara / Kathris)", mats: "1 Shadow Oil, 1 Dreamfoil, 1 Crystal Vial" },
  { id: "alc_gfrpp", name: "Greater Frost Protection Potion", cat: "Potion", skill: 290, forever: false, srcType: "World Drop / AH", source: "Winterspring — Frostmaul Giant", cost: "World Drop / AH", effect: "Absorbs 1,950–3,250 Frost (Chillhowl / Well of Sorrow)", mats: "1 Elemental Water, 1 Dreamfoil, 1 Crystal Vial" },
  { id: "alc_gapp", name: "Greater Arcane Protection Potion", cat: "Potion", skill: 290, forever: false, srcType: "World Drop / AH", source: "Winterspring — Cobalt Mageweaver", cost: "World Drop / AH", effect: "Absorbs 1,950–3,250 Arcane (Amethrax / Minderel)", mats: "1 Dream Dust, 1 Dreamfoil, 1 Crystal Vial" },
  { id: "alc_garc", name: "Greater Arcane Elixir", cat: "Elixir", skill: 285, forever: false, srcType: "World Drop / AH", source: "Level 55+ World Drop / AH", cost: "BoE Drop", effect: "+35 Spell Damage (Stacks with Shadow Power!)", mats: "3 Dreamfoil, 1 Mountain Silversage, 1 Crystal Vial" },
  { id: "alc_shad", name: "Elixir of Shadow Power", cat: "Elixir", skill: 250, forever: false, srcType: "Vendor", source: "Maria Lumere — Mage Quarter, Stormwind", cost: "1g 50s (Limited)", way: "/way Stormwind City 46.2 79.0 Maria Lumere", effect: "+40 Shadow Damage (Stacks w/ Greater Arcane!)", mats: "3 Ghost Mushroom, 1 Crystal Vial" },
  { id: "alc_mong", name: "Elixir of the Mongoose", cat: "Elixir", skill: 280, forever: false, srcType: "World Drop / AH", source: "Azshara (Legashi Rogue) / Felwood (Jadefire Rogue)", cost: "World Drop / AH", effect: "+25 Agility & +2% Crit (High AH Profit)" },
  { id: "alc_mrejuv", name: "Major Rejuvenation Potion", cat: "Potion", skill: 300, forever: false, srcType: "Dungeon / Raid", source: "Endgame Raid / High-Level Drop", cost: "Drop / AH", effect: "Restores Health & Mana simultaneously", mats: "1 Heart of the Wild, 4 Golden Sansam, 4 Dreamfoil, 1 Imbued Vial" },
  { id: "alc_lip", name: "Limited Invulnerability Potion", cat: "Potion", skill: 250, forever: false, srcType: "World Drop / AH", source: "Level 45–55 World Drop / AH", cost: "BoE Drop", effect: "6s Physical Immunity (Onyxia whelps / threat save)" },
  { id: "alc_fap", name: "Free Action Potion", cat: "Potion", skill: 150, forever: false, srcType: "Vendor", source: "Ulthir — Craftsmen's Terrace, Darnassus", cost: "18s (Limited)", way: "/way Darnassus 56.0 24.0 Ulthir", effect: "30s Stun & Movement-Impairing Immunity" },
  { id: "alc_smp", name: "Superior Mana Potion", cat: "Potion", skill: 260, forever: false, srcType: "Vendor", source: "Ulthir — Craftsmen's Terrace, Darnassus", cost: "1g 20s (Limited)", way: "/way Darnassus 56.0 24.0 Ulthir", effect: "Restores 900–1,500 Mana (Budget dungeon pot)" },
  { id: "alc_sdef", name: "Elixir of Superior Defense", cat: "Elixir", skill: 265, forever: false, srcType: "Vendor", source: "Soolie Berryfizz — Tinker Town, Ironforge", cost: "1g 30s (Limited)", way: "/way Ironforge 66.6 55.2 Soolie Berryfizz", effect: "+450 Armor for 1h (Great 265–285 skill-up)" },
  { id: "alc_beast", name: "Potion of Beast Slaying", cat: "Potion", skill: 280, forever: true, srcType: "World Drop / AH", source: "Level 55+ World Drop / AH (Forever Exclusive)", cost: "Drop / AH", effect: "+180 Attack Power vs Beasts for 5 min" },

  // --- FOREVER CAMP OBJECTS & CROSS-PROFESSION REAGENTS ---
  { id: "alc_camp_well", name: "Mana Well", cat: "Camp / Reagent", skill: 20, forever: true, srcType: "Trainer", source: "Any Alchemy Trainer", cost: "Trainer", effect: "Camp object — group MP5 regen while resting (1h CD)" },
  { id: "alc_camp_ferm", name: "Fermenter", cat: "Camp / Reagent", skill: 140, forever: true, srcType: "Dungeon / Raid", source: "Rath'mael — Ruins of Lordaeron (Blueprint)", cost: "Boss Drop", effect: "Camp station required for advanced Forever reagents + Mana Well" },
  { id: "alc_camp_lab", name: "Alchemy Laboratory", cat: "Camp / Reagent", skill: 300, forever: true, srcType: "Dungeon / Raid", source: "Blueprint: Alchemy Laboratory (Endgame Drop)", cost: "Drop", effect: "Portable Flask crafting station anywhere in the world!" },
  { id: "alc_dye_cer", name: "Cerulean Dye", cat: "Camp / Reagent", skill: 50, forever: true, srcType: "Trainer", source: "Any Alchemy Trainer", cost: "Trainer", effect: "Cross-profession Tailoring/Enchanting reagent (Frilled Lichen)" },
  { id: "alc_acid", name: "Sulfuric Acid", cat: "Camp / Reagent", skill: 50, forever: true, srcType: "Trainer", source: "Any Alchemy Trainer", cost: "Trainer", effect: "Cross-profession crafting reagent (Pyrite)" },
  { id: "alc_dye_mag", name: "Magenta Dye", cat: "Camp / Reagent", skill: 130, forever: true, srcType: "Trainer", source: "Any Alchemy Trainer", cost: "Trainer", effect: "Cross-profession reagent (Rosecap)" },
  { id: "alc_dye_vir", name: "Viridian Dye", cat: "Camp / Reagent", skill: 230, forever: true, srcType: "Trainer", source: "Any Alchemy Trainer", cost: "Trainer", effect: "High-tier cross-profession reagent (Stranglevine)" },
  { id: "alc_discol", name: "Discolored Healing Potion Line", cat: "Potion", skill: 50, forever: true, srcType: "Trainer", source: "Odd Child (Alliance Special Trainer)", cost: "Trainer", effect: "Forever Alchemy healing pot line (standard Healing Pots moved to First Aid)" }
];

function normalizeRecipeKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/^(recipe|blueprint|formula|pattern|schematic|plans):\s*/i, "")
    .replace(/[’'`]/g, "'")
    .replace(/[^a-z0-9']+/g, " ")
    .trim();
}

function ensureProfState() {
  if (!state.professions) state.professions = { known: {}, wishlist: {} };
  if (!state.professions.known) state.professions.known = {};
  if (!state.professions.wishlist) state.professions.wishlist = {};
  return state.professions;
}

function setProfOwnerFilter(f, btn) {
  profOwnerFilter = f;
  document.querySelectorAll("#profOwnerFilters .pill-tab").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  renderProfessionsTab();
}

function toggleRecipeKnown(id, val) {
  const ps = ensureProfState();
  if (val) ps.known[id] = true;
  else delete ps.known[id];
  renderProfessionsTab();
  scheduleSave();
}

function toggleRecipeWishlist(id) {
  const ps = ensureProfState();
  if (ps.wishlist[id]) delete ps.wishlist[id];
  else ps.wishlist[id] = true;
  renderProfessionsTab();
  scheduleSave();
}


const HERB_CALC_RECIPES = [
  { id: "f_wis", name: "Flask of Distilled Wisdom", sub: "2h · +2,000 Mana", mats: { "Dreamfoil": 20, "Icecap": 6, "Black Lotus": 1, "Crystal Vial": 1 } },
  { id: "fnat_swift", name: "Flask of Natural Swiftness", sub: "2h · Hyjal/BD Haste", mats: { "Death Lotus": 1, "Marefoil": 18, "Icecap": 6, "Imbued Vial": 1 } },
  { id: "f_sup", name: "Flask of Supreme Power", sub: "2h · +150 SP", mats: { "Dreamfoil": 20, "Mountain Silversage": 6, "Black Lotus": 1, "Crystal Vial": 1 } },
  { id: "g_cleric", name: "Greater Cleric's Elixir", sub: "1h · +40 Heal", mats: { "Dreamfoil": 2, "Sungrass": 1, "Crystal Vial": 1 } },
  { id: "g_mage", name: "Greater Mageblood Elixir", sub: "1h · +20 MP5", mats: { "Dreamfoil": 1, "Plaguebloom": 2, "Crystal Vial": 1 } },
  { id: "g_arcane", name: "Greater Arcane Elixir", sub: "1h · +35 SP", mats: { "Dreamfoil": 3, "Mountain Silversage": 1, "Crystal Vial": 1 } },
  { id: "shad_pow", name: "Elixir of Shadow Power", sub: "1h · +40 Shadow", mats: { "Ghost Mushroom": 3, "Crystal Vial": 1 } },
  { id: "mmp", name: "Major Mana Potion", sub: "Combat · Dec 11 Mats", mats: { "Dreamfoil": 2, "Icecap": 1, "Crystal Vial": 1 } },
  { id: "gfpp", name: "Greater Fire Prot Pot", sub: "Onyxia Mandatory", mats: { "Elemental Fire": 1, "Dreamfoil": 1, "Crystal Vial": 1 } },
  { id: "gnpp", name: "Greater Nature Prot Pot", sub: "Hyjal / Khalith", mats: { "Elemental Earth": 1, "Dreamfoil": 1, "Crystal Vial": 1 } }
];

function ensureHerbCalcState() {
  if (!state.herbCalc) state.herbCalc = defaultState().herbCalc;
  return state.herbCalc;
}

function adjustHerbQty(id, delta) {
  const hc = ensureHerbCalcState();
  hc[id] = Math.max(0, Math.min(99, (parseInt(hc[id], 10) || 0) + delta));
  renderHerbCalculator();
  scheduleSave();
}

function applyHerbPreset(preset) {
  const base = { fnat_swift: 0, f_wis: 0, f_sup: 0, g_cleric: 0, g_mage: 0, g_arcane: 0, shad_pow: 0, mmp: 0, gfpp: 0, gnpp: 0 };
  if (preset === "barrow") {
    Object.assign(base, { fnat_swift: 1, g_cleric: 2, g_mage: 2, mmp: 12, gnpp: 2 });
  } else if (preset === "hyjal") {
    Object.assign(base, { f_wis: 1, fnat_swift: 1, g_cleric: 3, g_mage: 3, mmp: 20, gnpp: 5 });
  } else if (preset === "onyxia") {
    Object.assign(base, { f_wis: 1, g_cleric: 1, g_mage: 1, mmp: 10, gfpp: 3 });
  } else if (preset === "shadow") {
    Object.assign(base, { f_sup: 1, g_arcane: 2, shad_pow: 2, mmp: 10 });
  }
  state.herbCalc = base;
  renderHerbCalculator();
  scheduleSave();
}

function computeHerbTotals() {
  const hc = ensureHerbCalcState();
  const totals = {};
  HERB_CALC_RECIPES.forEach(r => {
    const qty = parseInt(hc[r.id], 10) || 0;
    if (qty <= 0) return;
    Object.entries(r.mats).forEach(([mat, per]) => {
      totals[mat] = (totals[mat] || 0) + per * qty;
    });
  });
  return totals;
}

function renderHerbCalculator() {
  const inpMount = document.getElementById("herbCalcInputs");
  const totMount = document.getElementById("herbCalcTotals");
  if (!inpMount || !totMount) return;
  const hc = ensureHerbCalcState();

  inpMount.innerHTML = HERB_CALC_RECIPES.map(r => {
    const qty = parseInt(hc[r.id], 10) || 0;
    return `
      <div class="herb-calc-row ${qty > 0 ? "active-qty" : ""}">
        <div style="min-width:0;">
          <div style="font-size:12px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.name)}</div>
          <div style="font-size:10.5px;color:var(--muted);">${esc(r.sub)}</div>
        </div>
        <div class="herb-qty-ctrl">
          <button type="button" class="herb-qty-btn" onclick="adjustHerbQty('${r.id}', -1)">−</button>
          <span class="herb-qty-val">${qty}</span>
          <button type="button" class="herb-qty-btn" onclick="adjustHerbQty('${r.id}', 1)">+</button>
        </div>
      </div>
    `;
  }).join("");

  const totals = computeHerbTotals();
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    totMount.innerHTML = `<span style="font-size:12px;color:var(--muted);">Pick a raid preset above or add quantities on the left to calculate herbs &amp; vials.</span>`;
  } else {
    totMount.innerHTML = entries.map(([mat, cnt]) => `<span class="herb-pill"><strong>${cnt}×</strong> ${esc(mat)}</span>`).join("");
  }
}

function copyHerbShoppingList() {
  const totals = computeHerbTotals();
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    showToast("Add at least one craft first!");
    return;
  }
  const text = "Raid Night Alchemy Shopping List:\n" + entries.map(([m, c]) => `- ${c}x ${m}`).join("\n");
  window.wowHub.copyText(text);
  showToast("📋 Copied Raid Herb Shopping List!");
}

function jumpToHerbCalc() {
  switchMode("professions");
  setTimeout(() => {
    const el = document.getElementById("herbCalcCard");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 60);
}

async function linkProfRecipesTooltipsUI() {
  const ps = ensureProfState();
  if (!ps.recipeIds) ps.recipeIds = {};
  const missing = ALCHEMY_RECIPES.filter(r => !ps.recipeIds[r.id]).map(r => ({ id: r.id, name: r.name }));
  if (!missing.length) {
    showToast("All Alchemy recipes already have Forever tooltips linked!");
    return;
  }
  const btn = document.getElementById("btnLinkProfTooltips");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Linking..."; }
  showToast(`📘 Resolving Wowhead Forever tooltips for ${missing.length} Alchemy recipes...`);
  try {
    const res = await window.wowHub.enrichRecipes(missing);
    if (res && res.ok && res.idMap) {
      Object.assign(ps.recipeIds, res.idMap);
      renderProfessionsTab();
      scheduleSave();
      showToast(`✅ Linked ${Object.keys(res.idMap).length} Forever recipe tooltips!`);
    }
  } catch (_) {
    showToast("Could not reach Wowhead Forever right now.");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "📘 Link Tooltips"; }
  }
}

function renderProfessionsTab() {
  renderHerbCalculator();
  const ps = ensureProfState();
  const recIds = ps.recipeIds || {};
  const known = ps.known || {};
  const wish = ps.wishlist || {};

  const total = ALCHEMY_RECIPES.length;
  const knownCount = ALCHEMY_RECIPES.filter(r => !!known[r.id]).length;
  const wishRecipes = ALCHEMY_RECIPES.filter(r => !!wish[r.id] && !known[r.id]);
  const missingFavorRecipes = ALCHEMY_RECIPES.filter(r => r.favorCost && !known[r.id]);
  const totalFavorMissing = missingFavorRecipes.reduce((s, r) => s + (r.favorCost || 0), 0);
  const wishFavor = wishRecipes.reduce((s, r) => s + (r.favorCost || 0), 0);

  const badge = document.getElementById("badge-prof");
  if (badge) badge.textContent = `${knownCount}/${total}`;
  const kv = document.getElementById("profKnownVal");
  if (kv) kv.textContent = `${knownCount} / ${total}`;
  const fv = document.getElementById("profFavorVal");
  if (fv) fv.textContent = `${(wishFavor > 0 ? wishFavor : totalFavorMissing).toLocaleString()} Favor`;
  const fs = document.getElementById("profFavorSub");
  if (fs) {
    fs.textContent = wishFavor > 0
      ? `For ${wishRecipes.filter(r => r.favorCost).length} wishlisted Nina Surefire recipes (${totalFavorMissing.toLocaleString()} total missing)`
      : `${missingFavorRecipes.length} unlearned Nina Surefire recipes remaining`;
  }
  const wv = document.getElementById("profWishVal");
  if (wv) wv.textContent = String(wishRecipes.length);

  const srcF = (document.getElementById("profSourceFilter") && document.getElementById("profSourceFilter").value) || "all";
  const catF = (document.getElementById("profCatFilter") && document.getElementById("profCatFilter").value) || "all";
  const q = ((document.getElementById("profSearchInput") && document.getElementById("profSearchInput").value) || "").trim().toLowerCase();

  const filtered = ALCHEMY_RECIPES.filter(r => {
    const isKnown = !!known[r.id];
    const isWish = !!wish[r.id];
    if (profOwnerFilter === "missing" && isKnown) return false;
    if (profOwnerFilter === "known" && !isKnown) return false;
    if (profOwnerFilter === "wishlist" && !isWish) return false;
    if (srcF !== "all" && r.srcType !== srcF) return false;
    if (catF === "Forever Exclusive" && !r.forever) return false;
    if (catF !== "all" && catF !== "Forever Exclusive" && r.cat !== catF) return false;
    if (q) {
      const hay = `${r.name} ${r.source} ${r.effect} ${r.cost} ${r.mats || ""} ${r.cat} ${r.srcType}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const cntTag = document.getElementById("profFilterCountTag");
  if (cntTag) cntTag.textContent = `${filtered.length} shown`;

  const tbody = document.getElementById("profRecipesBody");
  if (!tbody) return;
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:22px;color:var(--muted);">No Alchemy recipes match these filters.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(r => {
    const isKnown = !!known[r.id];
    const isWish = !!wish[r.id];
    const srcTag = r.srcType === "Merchant's Favor" ? "holy"
      : r.srcType === "Dungeon / Raid" ? "fire"
      : r.srcType === "Vendor" ? "green"
      : r.srcType === "Reputation" ? "shadow"
      : "accent";
    const whUrl = `https://www.wowhead.com/forever/search?q=${encodeURIComponent(r.name)}`;
    return `
      <tr class="${isKnown ? "done" : ""}">
        <td style="text-align:center;" class="keep-bright">
          <input type="checkbox" ${isKnown ? "checked" : ""} onchange="toggleRecipeKnown('${r.id}', this.checked)" title="Mark recipe as known" />
        </td>
        <td style="text-align:center;" class="keep-bright">
          <button type="button" class="star-btn ${isWish ? "starred" : ""}" onclick="toggleRecipeWishlist('${r.id}')" title="Toggle Wishlist">★</button>
        </td>
        <td>
          ${recIds[r.id] ? `<a class="wow-link" href="https://www.wowhead.com/forever/item=${recIds[r.id]}" data-wowhead="item=${recIds[r.id]}&domain=forever" onclick="event.preventDefault(); event.stopPropagation(); openSite('https://www.wowhead.com/forever/item=${recIds[r.id]}')">${esc(r.name)}</a>` : `<strong style="color:#fff;">${esc(r.name)}</strong>`}
          <span class="tag muted" style="margin-left:4px;">${esc(r.cat)}</span>
          ${r.forever ? `<span class="forever-pill">FOREVER</span>` : ""}
          <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${esc(r.effect)}${r.mats ? ` · <span style="color:#94a3b8;">Mats: ${esc(r.mats)}</span>` : ""}</div>
        </td>
        <td style="font-weight:700;color:var(--gold);">${r.skill}</td>
        <td>
          <span class="tag ${srcTag}" style="margin-bottom:2px;">${esc(r.srcType)}</span>
          <div style="font-size:11.5px;color:#cbd5e1;">${esc(r.source)}</div>
        </td>
        <td style="font-weight:600;color:${r.favorCost ? "var(--gold)" : "#cbd5e1"};white-space:nowrap;">${esc(r.cost)}</td>
        <td class="keep-bright" style="text-align:right;white-space:nowrap;">
          ${r.way ? `<button class="mini-btn gold" onclick="copySimple('${esc(r.way)}', 'Copied ${esc(r.name)} vendor /way!')" title="${esc(r.way)}">📍 /way</button> ` : ""}
          <button class="mini-btn accent" onclick="openSite('${esc(whUrl)}')" title="Look up on Wowhead Forever">🔍</button>
        </td>
      </tr>
    `;
  }).join("");
  setTimeout(refreshWowhead, 60);
}

/* ============================================================================
   WATCHLIST & MACROS
   ============================================================================ */
function addWatchItem(e) {
  e.preventDefault();
  const title = document.getElementById("wTitle").value.trim();
  if (!title) return;
  state.watchlist.unshift({ id: "wl_" + Date.now(), title, category: document.getElementById("wCategory").value, priority: document.getElementById("wPriority").value, url: document.getElementById("wUrl").value.trim(), way: document.getElementById("wWay").value.trim(), notes: document.getElementById("wNotes").value.trim(), done: false });
  e.target.reset(); renderWatchlist(); scheduleSave(); showToast("Added to Watchlist!");
}
function setWatchFilter(f, btn) { watchFilter = f; document.querySelectorAll("#watchFilters .pill-tab").forEach(b => b.classList.remove("active")); btn.classList.add("active"); renderWatchlist(); }
function renderWatchlist() {
  const q = (document.getElementById("watchSearch").value || "").trim().toLowerCase();
  const openCount = (state.watchlist || []).filter(w => !w.done).length;
  document.getElementById("badge-watch").textContent = String(openCount);
  const items = (state.watchlist || []).filter(w => {
    if (watchFilter === "open" && w.done) return false;
    if (watchFilter !== "all" && watchFilter !== "open" && w.category !== watchFilter) return false;
    if (q && !(w.title + " " + (w.notes || "") + " " + w.category).toLowerCase().includes(q)) return false;
    return true;
  });
  const tbody = document.getElementById("watchBody");
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--muted);">Nothing here yet — use 📌 Clip on any guide/video or add an item above.</td></tr>`;
    return;
  }
  tbody.innerHTML = items.map(w => {
    const pTag = w.priority === "High" ? "fire" : w.priority === "Someday" ? "muted" : "accent";
    let actions = "";
    if (w.url) {
      const lbl = /youtu/i.test(w.url) ? "▶ Watch" : /wowhead/i.test(w.url) ? "📘 Open" : "🌐 Open";
      actions += `<button class="mini-btn accent" onclick="openSite('${esc(w.url)}')">${lbl}</button> `;
    }
    if (w.way) actions += `<button class="mini-btn" onclick="copySimple('${esc(w.way)}','Copied /way!')">Copy /way</button>`;
    if (!actions) actions = `<span style="color:var(--muted);">—</span>`;
    return `
      <tr class="${w.done ? "done" : ""}">
        <td style="text-align:center;" class="keep-bright"><input type="checkbox" ${w.done ? "checked" : ""} onchange="toggleWatch('${w.id}', this.checked)" /></td>
        <td><span class="tag ${pTag}">${esc(w.priority)}</span></td>
        <td><span class="tag muted">${esc(w.category)}</span></td>
        <td><strong style="color:#fff;">${esc(w.title)}</strong>${w.notes ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${esc(w.notes)}</div>` : ""}</td>
        <td class="keep-bright" style="white-space:nowrap;">${actions}</td>
        <td class="keep-bright" style="text-align:right;"><button class="mini-btn danger" onclick="deleteWatch('${w.id}')">Delete</button></td>
      </tr>
    `;
  }).join("");
}
function toggleWatch(id, done) { const it = state.watchlist.find(w => w.id === id); if (it) { it.done = done; renderWatchlist(); scheduleSave(); } }
function deleteWatch(id) { state.watchlist = state.watchlist.filter(w => w.id !== id); renderWatchlist(); scheduleSave(); }

function renderMacrosTab() {
  document.getElementById("macroGrid").innerHTML = (state.macros || []).map(m => {
    const sTag = m.spec === "Holy" ? "holy" : m.spec === "Shadow" ? "shadow" : "accent";
    return `
      <div class="macro-box">
        <div class="macro-head">
          <div><span class="tag ${sTag}" style="margin-right:6px;">${esc(m.spec)}</span><strong style="color:#fff;">${esc(m.title)}</strong></div>
          <div style="display:flex;gap:4px;"><button class="mini-btn accent" onclick="copyMacroById('${m.id}')">Copy</button><button class="mini-btn danger" onclick="deleteMacro('${m.id}')">×</button></div>
        </div>
        <pre class="macro-code">${esc(m.code)}</pre>
      </div>
    `;
  }).join("");
  document.getElementById("wayBody").innerHTML = (state.waypoints || []).map(w => `
    <tr>
      <td style="font-weight:600;color:#fff;">${esc(w.label)}</td>
      <td style="font-family:monospace;font-size:11.5px;color:var(--muted);">${esc(w.cmd)}</td>
      <td style="text-align:right;white-space:nowrap;"><button class="mini-btn accent" onclick="copyWayById('${w.id}')">Copy</button> <button class="mini-btn danger" onclick="deleteWay('${w.id}')">×</button></td>
    </tr>
  `).join("");
  document.getElementById("scratchpadInput").value = state.scratchpad || "";
}
function copyMacroById(id) { const m = state.macros.find(x => x.id === id); if (m) { window.wowHub.copyText(m.code); showToast(`Copied "${m.title}"!`); } }
function openAddMacroModal() { openModal("macroModal"); }
function saveNewMacro(e) { e.preventDefault(); state.macros.unshift({ id: "m_" + Date.now(), title: document.getElementById("mTitle").value.trim(), spec: document.getElementById("mSpec").value, code: document.getElementById("mCode").value.trim() }); e.target.reset(); closeAllModals(); renderMacrosTab(); scheduleSave(); showToast("Macro saved!"); }
function deleteMacro(id) { state.macros = state.macros.filter(x => x.id !== id); renderMacrosTab(); scheduleSave(); }
function copyWayById(id) { const w = state.waypoints.find(x => x.id === id); if (w) { window.wowHub.copyText(w.cmd); showToast(`Copied ${w.label} /way!`); } }
function openAddWayModal() { openModal("wayModal"); }
function saveNewWay(e) { e.preventDefault(); state.waypoints.push({ id: "w_" + Date.now(), label: document.getElementById("wayLabelInput").value.trim(), cmd: document.getElementById("wayCmdInput").value.trim() }); e.target.reset(); closeAllModals(); renderMacrosTab(); scheduleSave(); showToast("Waypoint saved!"); }
function deleteWay(id) { state.waypoints = state.waypoints.filter(x => x.id !== id); renderMacrosTab(); scheduleSave(); }
function updateScratchpad(val) { state.scratchpad = val; scheduleSave(); }
function copySimple(text, msg) { window.wowHub.copyText(text); showToast(msg || "Copied!"); }

/* ============================================================================
   BOOTSTRAP
   ============================================================================ */
function pickHigherVersion(a, b) {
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

async function init() {
  try {
    const info = await window.wowHub.getAppInfo();
    const displayVer = pickHigherVersion(RENDERER_VERSION, info && info.version);
    if (displayVer) document.getElementById("appVersionBadge").textContent = `v${displayVer}`;
  } catch (_) {
    document.getElementById("appVersionBadge").textContent = `v${RENDERER_VERSION}`;
  }

  const loaded = await window.wowHub.loadState();
  if (loaded && Object.keys(loaded).length > 0) {
    state = {
      ...defaultState(),
      ...loaded,
      bossKills: loaded.bossKills || {},
      bossNotes: loaded.bossNotes || {},
      transmutes: {
        ...defaultState().transmutes,
        ...(loaded.transmutes || {}),
        greaterReadyAt: sanitizeReadyAtMs(loaded.transmutes && loaded.transmutes.greaterReadyAt, 50),
        lesserReadyAt: sanitizeReadyAtMs(loaded.transmutes && loaded.transmutes.lesserReadyAt, 3)
      },
      weeklyQuests: { ...defaultState().weeklyQuests, ...(loaded.weeklyQuests || {}) },
      watchersRep: {
        ...defaultState().watchersRep,
        ...(loaded.watchersRep || {}),
        shards: { ...((loaded.watchersRep && loaded.watchersRep.shards) || {}) }
      },
      herbCalc: { ...defaultState().herbCalc, ...(loaded.herbCalc || {}) },
      professions: {
        known: { ...((loaded.professions && loaded.professions.known) || {}) },
        wishlist: { ...((loaded.professions && loaded.professions.wishlist) || {}) },
        recipeIds: { ...((loaded.professions && loaded.professions.recipeIds) || {}) }
      },
      upgradeRoutes: {
        ...defaultState().upgradeRoutes,
        ...(loaded.upgradeRoutes || {}),
        holy: { ...defaultState().upgradeRoutes.holy, ...((loaded.upgradeRoutes && loaded.upgradeRoutes.holy) || {}) },
        shadow: { ...defaultState().upgradeRoutes.shadow, ...((loaded.upgradeRoutes && loaded.upgradeRoutes.shadow) || {}) }
      },
      character: {
        ...defaultState().character,
        ...(loaded.character || {}),
        loadouts: { ...defaultState().character.loadouts, ...((loaded.character && loaded.character.loadouts) || {}) }
      }
    };
    if (!loaded.v12SitesAdded) {
      state.v12SitesAdded = true;
      const hasFc = (state.pinnedSites || []).some(s => /foreverchanges\.pro/i.test(s.url));
      if (!hasFc) {
        state.pinnedSites.splice(1, 0, { id: "site_fc", icon: "🔄", label: "ForeverChanges", url: "https://foreverchanges.pro/" });
      }
      const hasMt = (state.pinnedSites || []).some(s => /method\.gg\/wow-forever/i.test(s.url));
      if (!hasMt) {
        state.pinnedSites.splice(2, 0, { id: "site_mt", icon: "⚔️", label: "Method Raid Guides", url: "https://www.method.gg/wow-forever/raids" });
      }
      scheduleSave();
    }
  } else {
    scheduleSave();
  }

  window.wowHub.onWebUpdated(info => {
    if (!info) return;
    currentWebUrl = info.url || currentWebUrl;
    if (document.activeElement !== document.getElementById("omniInput")) {
      document.getElementById("omniInput").value = currentWebUrl;
    }
    document.getElementById("btnBack").disabled = !info.canGoBack;
    document.getElementById("btnFwd").disabled = !info.canGoForward;
  });

  window.wowHub.onTabsChanged(payload => {
    if (!payload) return;
    openTabs = payload.tabs || [];
    activeTabId = payload.activeTabId || null;
    const pinned = (state.pinnedSites || []).find(s => s.id === activeTabId);
    if (pinned) state.activeSiteId = pinned.id;
    renderBrowserTabs();
    renderPinnedSites();
  });

  window.wowHub.onAdblockStats(count => {
    blockedAds = count;
    updateAdblockBtn();
  });

  window.wowHub.onShortcut(action => {
    if (action === "toggle-gemini") toggleGemini();
    else if (action === "focus-omnibar") { const el = document.getElementById("omniInput"); el.focus(); el.select(); }
    else if (action === "clip-page") triggerClipCurrentPage();
    else if (action === "focus-web") switchMode("web");
  });

  document.addEventListener("click", () => closeRouteMoreMenu());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const anyOpen = document.querySelector(".modal-backdrop.open");
      if (anyOpen) closeAllModals();
    }
  });

  await window.wowHub.setAdblockEnabled(state.adblockEnabled !== false);
  updateAdblockBtn();
  updatePinGeminiButton();
  ensureMultiCharMigration();
  renderCharSwitcher();
  renderPinnedSites();
  renderBrowserTabs();
  renderCharacter();
  renderRosterTab();
  syncUpgradeRouteWithOwnedGear(false);
  renderUpgradeRoute();
  renderWatchlist();
  renderRaidBosses();
  renderRaidPrepSubtab();
  renderMacrosTab();
  updateResetTimers();
  setInterval(updateResetTimers, 30000);

  setupResizeSync();

  if (state.geminiOpen) toggleGemini(true);

  // Initialize first persistent tab
  const initialSite = (state.pinnedSites || []).find(s => s.id === state.activeSiteId) || (state.pinnedSites || [])[0];
  const startUrl = state.lastUrl || (initialSite && initialSite.url) || "https://www.wowhead.com/forever";
  const startTabId = (initialSite && initialSite.id) || "site_wh";
  currentWebUrl = startUrl;
  document.getElementById("omniInput").value = startUrl;
  await window.wowHub.selectTab({
    tabId: startTabId,
    url: startUrl,
    label: (initialSite && initialSite.label) || "Wowhead Forever",
    isSubTab: false,
    forceNavigate: false
  });

  switchRaidTab(state.activeRaidTab || "barrow");
  switchMode(state.activeMode || "web");
  setTimeout(pushLayoutBounds, 120);

  window.wowHub.onWowSyncData(payload => {
    if (payload && payload.ok && payload.data) {
      applyWowHubSyncPayload(payload.data, true);
    }
  });
  window.wowHub.startWowWatcher(state.wowForeverDir || "").then(res => {
    if (res && res.ok && res.wowDir && !state.wowForeverDir) {
      state.wowForeverDir = res.wowDir;
      scheduleSave();
    }
    updateWowSyncBanner();
  });
}

init();
